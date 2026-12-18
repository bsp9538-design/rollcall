import { createHash, createHmac, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { parseCourses } from "../src/data.ts";
import { parseSchedule, timetable } from "../src/schedule.ts";
import { parseHistory } from "../src/data.ts";
import { parseMarks } from "../src/marks.ts";
import { semester, semesters } from "../src/semesters.ts";

function endpoint(raw?: string) {
  const url = new URL(raw || "");
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password ||
    url.hash
  )
    throw Error();
  return url;
}
function config() {
  const e = process.env;
  if (!e.COLLEGE_CLIENT_ID || !e.COLLEGE_CLIENT_SECRET) throw Error();
  return {
    origin: endpoint(e.ROLLCALL_ORIGIN).origin,
    authorize: endpoint(e.COLLEGE_AUTHORIZE_URL),
    token: endpoint(e.COLLEGE_TOKEN_URL),
    attendance: endpoint(e.COLLEGE_ATTENDANCE_URL),
    id: e.COLLEGE_CLIENT_ID,
    secret: e.COLLEGE_CLIENT_SECRET,
  };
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
  let c;
  try {
    c = config();
  } catch {
    return send(503, { error: "unconfigured" });
  }
  if (
    req.method !== "POST" ||
    req.headers.origin !== c.origin ||
    req.headers["content-type"] !== "application/json"
  )
    return send(403, { error: "request" });
  const isHttps = c.origin.startsWith("https:");
  const cookie = isHttps ? "__Host-rollcall" : "rollcall";
  const attrs = `; HttpOnly${isHttps ? "; Secure" : ""}; SameSite=Lax; Path=/; Max-Age=`;
  const body = req.body as Record<string, unknown>;
  const redirect_uri = c.origin + "/";
  const digest = (s: string) =>
    createHmac("sha256", c.secret).update(s).digest("base64url");
  try {
    if (body.action === "status") return send(200, { ready: true });
    if (body.action === "start") {
      const term = semester(body.term);
      const nonce = randomBytes(32).toString("base64url");
      const transaction = [nonce, term, Date.now()].join(".");
      const state = digest("state:" + transaction);
      const challenge = createHash("sha256")
        .update(digest("pkce:" + transaction))
        .digest("base64url");
      const params = {
        client_id: c.id,
        redirect_uri,
        response_type: "code",
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
        scope: process.env.COLLEGE_SCOPE || "attendance.read",
      };
      for (const [k, v] of Object.entries(params))
        c.authorize.searchParams.set(k, v);
      res.setHeader("Set-Cookie", cookie + "=" + transaction + attrs + "600");
      return send(200, { url: c.authorize.href });
    }
    const transaction =
      req.headers.cookie
        ?.split(/; */)
        .find((v) => v.startsWith(cookie + "="))
        ?.slice(cookie.length + 1) || "";
    res.setHeader("Set-Cookie", cookie + "=" + attrs + "0");
    const [, selected, time] = transaction.split(".");
    const age = Date.now() - Number(time);
    if (
      body.action !== "finish" ||
      !transaction ||
      !(age >= 0 && age < 600000) ||
      body.state !== digest("state:" + transaction) ||
      typeof body.code !== "string" ||
      !body.code ||
      body.code.length > 4096
    )
      return send(400, { error: "invalid_session" });
    const term = semester(selected);
    const options = {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    } as const;
    const token = await fetch(c.token, {
      ...options,
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: body.code,
        client_id: c.id,
        client_secret: c.secret,
        redirect_uri,
        code_verifier: digest("pkce:" + transaction),
      }),
    });
    if (!token.ok) throw Error();
    const { access_token, sub } = await token.json();
    if (typeof access_token !== "string" || !access_token) throw Error();
    const provider = c;
    async function report(url: URL, selected: string) {
      const path = new URL(url);
      path.searchParams.set("semester_type", selected);
      path.searchParams.set("slot_year", "2026-27");
      const result = await fetch(path, {
        ...options,
        headers: {
          Authorization: "Bearer " + access_token,
          Accept: "application/json",
        },
      });
      if (!result.ok) throw Error();
      return result.json();
    }
    async function optional(raw: string | undefined, selected: string) {
      if (!raw) return null;
      try {
        return await report(endpoint(raw), selected);
      } catch {
        return null;
      }
    }
    const reports = await Promise.allSettled(
      semesters.map(async (selected) => {
        const [data, marks, history, table] = await Promise.all([
          report(provider.attendance, selected),
          optional(process.env.COLLEGE_MARKS_URL, selected),
          optional(process.env.COLLEGE_HISTORY_URL, selected),
          optional(process.env.COLLEGE_TIMETABLE_URL, selected),
        ]);
        const courses = parseCourses(data);
        for (const course of courses) {
          const rows = (value: any) => {
            const list = value?.courses ?? value?.data ?? value;
            if (!Array.isArray(list)) return;
            return list.find(
              (r) =>
                String(r?.course_code ?? r?.code) === course.code &&
                String(r?.slot_name ?? r?.slot ?? "") === (course.slot ?? ""),
            );
          };
          const scores = parseMarks(rows(marks)?.marks);
          const record = rows(history);
          const classes = parseHistory(
            record?.history ?? record?.attendance_records,
          );
          if (scores?.length) course.marks = scores;
          if (classes?.length) course.history = classes;
        }
        function schedule(v: any) {
          return (
            parseSchedule(v?.schedule ?? v?.timetable ?? v) ?? timetable(v)
          );
        }
        const lessons = schedule(table);
        const scheduleData = lessons?.length
          ? lessons
          : (schedule(data?.schedule ?? data?.timetable) ?? timetable(data));
        const uid = sub ?? data.student_id;
        const account =
          (typeof uid === "string" || typeof uid === "number") &&
          String(uid).trim()
            ? createHmac("sha256", provider.secret)
                .update(JSON.stringify([provider.token.origin, uid]))
                .digest("hex")
            : undefined;
        return { term: selected, courses, schedule: scheduleData, account };
      }),
    );
    const snapshots = reports.flatMap((r) =>
      r.status === "fulfilled" ? [r.value] : [],
    );
    if (!snapshots.length) throw Error();
    return send(200, { term, snapshots });
  } catch {
    return send(502, { error: "sync_failed" });
  }
}
