import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import handler from "../api/college.ts";
const origin = "https://planner.example";
const env = {
  ROLLCALL_ORIGIN: origin,
  COLLEGE_CLIENT_ID: "client",
  COLLEGE_CLIENT_SECRET: "test-only",
  COLLEGE_AUTHORIZE_URL: "https://auth.example/start",
  COLLEGE_TOKEN_URL: "https://auth.example/token",
  COLLEGE_ATTENDANCE_URL: "https://campus.example/courses",
};
async function post(body, cookie = "", from = origin) {
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    end(v) {
      this.data = JSON.parse(v);
    },
  };
  await handler(
    {
      method: "POST",
      body,
      headers: { origin: from, cookie, "content-type": "application/json" },
    },
    res,
  );
  assert.match(res.headers["Cache-Control"], /no-store/);
  return res;
}
const start = { action: "start", term: "WINTER" };
test("Missing or non-HTTP(S) provider is disabled", async () => {
  Object.assign(process.env, env, { COLLEGE_CLIENT_ID: "" });
  assert.equal((await post(start)).statusCode, 503);
  Object.assign(process.env, env, {
    COLLEGE_TOKEN_URL: "ftp://auth.example/token",
  });
  assert.equal((await post(start)).statusCode, 503);
});
test("Reject other origins, a wrong state and expired sign-in before network access", async (t) => {
  Object.assign(process.env, env);
  const network = t.mock.method(globalThis, "fetch", () => {
    throw Error();
  });
  assert.equal(
    (await post(start, "", "https://other.example")).statusCode,
    403,
  );
  const response = await post(start);
  const cookie = response.headers["Set-Cookie"].split(";")[0];
  const state = new URL(response.data.url).searchParams.get("state");
  const body = { action: "finish", code: "once", state };
  assert.equal(
    (await post({ ...body, state: "wrong" }, cookie)).statusCode,
    400,
  );
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 601000);
  assert.equal((await post(body, cookie)).statusCode, 400);
  assert.equal(network.mock.callCount(), 0);
});
test("PKCE login returns normalized attendance without credentials", async (t) => {
  Object.assign(process.env, env);
  const response = await post(start);
  const cookie = response.headers["Set-Cookie"];
  assert.match(cookie, /HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=600/);
  Object.assign(process.env, {
    COLLEGE_MARKS_URL: "https://campus.example/marks",
    COLLEGE_HISTORY_URL: "https://campus.example/classes",
    COLLEGE_TIMETABLE_URL: "https://campus.example/table",
  });
  const query = new URL(response.data.url).searchParams;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.redirect, "error");
    if (url.href === env.COLLEGE_TOKEN_URL) {
      assert.equal(
        createHash("sha256")
          .update(opts.body.get("code_verifier"))
          .digest("base64url"),
        query.get("code_challenge"),
      );
      return Response.json({ access_token: "private" });
    }
    if (url.pathname === "/marks")
      return Response.json([
        { code: "X", marks: [{ component: "Lab", score: 8, max: 10 }] },
      ]);
    if (url.pathname === "/classes")
      return Response.json([
        { code: "X", history: [{ date: "2026-09-25", status: "present" }] },
      ]);
    if (url.pathname === "/table")
      return Response.json([
        { code: "X", day: "Friday", time: "09:00", room: "A1" },
      ]);
    assert.equal(opts.headers.Authorization, "Bearer private");
    return Response.json([
      { code: "X", name: "Y", a: 1, h: 2, secret: "private" },
    ]);
  });
  const result = await post(
    { action: "finish", state: query.get("state"), code: "once" },
    cookie.split(";")[0],
  );
  assert.equal(result.statusCode, 200);
  assert.match(result.headers["Set-Cookie"], /Max-Age=0/);
  assert.deepEqual(
    result.data.snapshots.map((s) => s.term),
    ["FALL", "WINTER", "SUMMER"],
  );
  for (const snapshot of result.data.snapshots) {
    assert.equal(snapshot.courses[0].a, 1);
    assert.equal(snapshot.courses[0].marks[0].score, 8);
    assert.equal(snapshot.courses[0].history[0].status, "present");
    assert.equal(snapshot.schedule[0].room, "A1");
  }
  assert.doesNotMatch(JSON.stringify(result.data), /private/);
});
test("sign-in availability checks never create a login transaction or contact the college", async (t) => {
  const network = t.mock.method(globalThis, "fetch", () => {
    throw Error();
  });
  Object.assign(process.env, env, { COLLEGE_CLIENT_SECRET: "" });
  assert.equal((await post({ action: "status" })).statusCode, 503);
  Object.assign(process.env, env);
  const response = await post({ action: "status" });
  assert.deepEqual(response.data, { ready: true });
  assert.equal(response.headers["Set-Cookie"], undefined);
  assert.equal(network.mock.callCount(), 0);
});

import { hasRecords, signInUrl } from "../src/signIn.ts";
import { initial } from "../src/storage.ts";
test("first visit needs sign-in, saved semesters open home", () => {
  assert.equal(hasRecords(initial), false);
  const winter = { ...initial, courses: [{ code: "X", name: "Y", a: 1, h: 2 }] };
  assert.equal(hasRecords(winter), true);
  assert.equal(hasRecords({ ...initial, others: { WINTER: winter } }), true);
});
test("HTTP website and provider work with non-Secure cookie", async (t) => {
  const httpOrigin = "http://planner.example";
  const httpEnv = {
    ROLLCALL_ORIGIN: httpOrigin,
    COLLEGE_CLIENT_ID: "client",
    COLLEGE_CLIENT_SECRET: "test-only",
    COLLEGE_AUTHORIZE_URL: "http://auth.example/start",
    COLLEGE_TOKEN_URL: "http://auth.example/token",
    COLLEGE_ATTENDANCE_URL: "http://campus.example/courses",
  };
  Object.assign(process.env, httpEnv);
  const status = await post({ action: "status" }, "", httpOrigin);
  assert.equal(status.statusCode, 200);
  assert.deepEqual(status.data, { ready: true });
  const response = await post(start, "", httpOrigin);
  assert.equal(response.statusCode, 200);
  const cookie = response.headers["Set-Cookie"];
  assert.match(cookie, /^rollcall=/);
  assert.doesNotMatch(cookie, /; Secure/);
  const query = new URL(response.data.url).searchParams;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.href === httpEnv.COLLEGE_TOKEN_URL)
      return Response.json({ access_token: "private" });
    return Response.json([{ code: "X", name: "Y", a: 1, h: 2 }]);
  });
  const result = await post(
    { action: "finish", state: query.get("state"), code: "once" },
    cookie.split(";")[0],
    httpOrigin,
  );
  assert.equal(result.statusCode, 200);
  assert.match(result.headers["Set-Cookie"], /^rollcall=;.*Max-Age=0/);
  assert.equal(result.data.snapshots[0].courses[0].a, 1);
});
test("ID hints preserve OAuth state and allow HTTP and HTTPS redirects", () => {
  for (const base of [env.COLLEGE_AUTHORIZE_URL, "http://auth.example/start"]) {
    const url = new URL(signInUrl(base + "?state=nonce", " A&B "));
    assert.equal(url.searchParams.get("login_hint"), "A&B");
    assert.equal(url.searchParams.get("prompt"), "login");
    assert.equal(url.searchParams.get("state"), "nonce");
  }
  assert.throws(() => signInUrl("ftp://auth.example", "id"));
  assert.throws(() => signInUrl(env.COLLEGE_AUTHORIZE_URL, "  "));
});
