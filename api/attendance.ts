import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { studentAttendance } from "./_student.ts";
import { parseCourses } from "../src/data.ts";
import { parseSchedule, timetable } from "../src/schedule.ts";
import { aubEndpoint, attendanceURL, semesters } from "../src/semesters.ts";

function cleanHeaderValue(raw: unknown, prefix?: RegExp) {
  if (typeof raw !== "string") return "";
  const trimmed = (prefix ? raw.trim().replace(prefix, "") : raw).trim();
  if (!trimmed || trimmed.length > 8192 || /[\r\n]/.test(trimmed)) return "";
  return trimmed;
}

function allowedTarget(raw: unknown) {
  if (typeof raw !== "string") return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.username || url.password || url.hash) return null;
  if (aubEndpoint(url.href) || url.protocol === "https:") return url;
  return null;
}

function sameOrigin(req: IncomingMessage) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host;
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function readBody(
  req: IncomingMessage & { body?: unknown },
): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === "object")
    return req.body as Record<string, unknown>;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += buf.length;
    if (size > 65536) throw Error("Body too large");
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  const parsed = raw ? JSON.parse(raw) : {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw Error("Invalid JSON body");
  return parsed as Record<string, unknown>;
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
  res.setHeader("X-Content-Type-Options", "nosniff");
  function send(status: number, data: unknown) {
    res.statusCode = status;
    res.end(JSON.stringify(data));
  }
  const contentType = req.headers["content-type"]?.split(";")[0]?.trim();
  if (
    req.method !== "POST" ||
    req.headers["x-rollcall"] !== "1" ||
    contentType !== "application/json" ||
    !sameOrigin(req)
  )
    return send(403, { error: "request" });

  let body: Record<string, unknown>;
  try {
    body = await readBody(req);
  } catch {
    return send(400, { error: "invalid_body" });
  }

  if (body.disconnect) return send(200, { ok: true });

  if (body.action === "student-view") {
    if (body.allowHttp !== true) return send(400, { error: "http_consent" });
    try {
      const result = await studentAttendance(
        body.username as string,
        body.password as string,
        body.semester,
      );
      return send(result.status, result.status === 200 ? result : {});
    } catch {
      return send(502, { error: "sync_failed" });
    }
  }

  const options = {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  } as const;

  if (body.action === "aub") {
    const accessToken = cleanHeaderValue(
      body.accessToken,
      /^x-access-token:\s*/i,
    );
    if (!accessToken) return send(400, { error: "missing_token" });
    let unauthorized = false;
    const reports = await Promise.allSettled(
      semesters.map(async (term) => {
        const response = await fetch(attendanceURL(term), {
          ...options,
          headers: {
            "x-access-token": accessToken,
            Accept: "application/json",
          },
        });
        if (response.status === 401 || response.status === 403) {
          unauthorized = true;
          throw Error("unauthorized");
        }
        if (!response.ok) throw Error("upstream_error");
        const data = await response.json();
        const courses = parseCourses(data);
        const schedule =
          parseSchedule(data?.schedule ?? data?.timetable) ?? timetable(data);
        const uid = data?.student_id;
        const account =
          (typeof uid === "string" || typeof uid === "number") &&
          String(uid).trim()
            ? createHash("sha256")
                .update(JSON.stringify(["aub", String(uid).trim()]))
                .digest("hex")
            : undefined;
        return { term, courses, schedule, account };
      }),
    );
    const snapshots = reports.flatMap((r) =>
      r.status === "fulfilled" ? [r.value] : [],
    );
    if (!snapshots.length)
      return send(unauthorized ? 401 : 502, {
        error: unauthorized ? "unauthorized" : "sync_failed",
      });
    return send(200, { snapshots });
  }

  const target = allowedTarget(body.endpoint);
  if (!target) return send(400, { error: "invalid_endpoint" });

  const accessToken = cleanHeaderValue(
    body.accessToken,
    /^x-access-token:\s*/i,
  );
  const bearer = cleanHeaderValue(body.token, /^Bearer\s+/i);
  const cookie = cleanHeaderValue(body.cookie, /^cookie:\s*/i);
  const headers: Record<string, string> = { Accept: "application/json" };

  if (aubEndpoint(target.href)) {
    if (!accessToken) return send(400, { error: "missing_token" });
    headers["x-access-token"] = accessToken;
  } else if (accessToken) {
    headers["x-access-token"] = accessToken;
  } else if (bearer) {
    headers.Authorization = "Bearer " + bearer;
  } else if (cookie) {
    headers.Cookie = cookie;
  } else {
    return send(400, { error: "missing_credential" });
  }

  try {
    const upstream = await fetch(target, { ...options, headers });
    if (upstream.status === 401 || upstream.status === 403)
      return send(401, { error: "unauthorized" });
    if (!upstream.ok) return send(502, { error: "upstream_failed" });
    return send(200, await upstream.json());
  } catch {
    return send(502, { error: "upstream_failed" });
  }
}
