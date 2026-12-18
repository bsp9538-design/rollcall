import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/attendance.ts";
import { attendanceURL } from "../src/semesters.ts";

const host = "planner.example";
const origin = "https://" + host;

async function post(
  body,
  headers = {
    origin,
    host,
    "content-type": "application/json",
    "x-rollcall": "1",
  },
) {
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    end(v) {
      this.data = JSON.parse(v);
    },
  };
  await handler({ method: "POST", body, headers }, res);
  assert.match(res.headers["Cache-Control"], /no-store/);
  return res;
}

test("Rejects missing X-Rollcall header, other origins, and disallowed URLs", async (t) => {
  const network = t.mock.method(globalThis, "fetch", () => {
    throw Error();
  });
  assert.equal(
    (await post({ action: "aub", accessToken: "t" }, { origin, host, "content-type": "application/json" })).statusCode,
    403,
  );
  assert.equal(
    (
      await post(
        { action: "aub", accessToken: "t" },
        {
          origin: "https://other.example",
          host,
          "content-type": "application/json",
          "x-rollcall": "1",
        },
      )
    ).statusCode,
    403,
  );
  assert.equal(
    (await post({ endpoint: "http://127.0.0.1/secret", accessToken: "t" }))
      .statusCode,
    400,
  );
  assert.equal(
    (await post({ action: "aub", accessToken: "bad\r\nheader" })).statusCode,
    400,
  );
  assert.equal(network.mock.callCount(), 0);
});

test("AUB token sign-in fetches semesters with x-access-token and normalizes snapshots", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.redirect, "error");
    assert.equal(opts.headers["x-access-token"], "secret-token");
    if (url.includes("semester_type=FALL")) {
      return Response.json({
        student_id: "S123",
        courses: [{ code: "CS101", name: "Intro", a: 9, h: 10 }],
      });
    }
    if (url.includes("semester_type=WINTER")) {
      return Response.json([
        { code: "MA102", name: "Calc", a: 4, h: 5 },
      ]);
    }
    return Response.json([]);
  });
  const res = await post({
    action: "aub",
    accessToken: "x-access-token: secret-token",
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    res.data.snapshots.map((s) => s.term),
    ["FALL", "WINTER"],
  );
  assert.equal(res.data.snapshots[0].courses[0].code, "CS101");
  assert.match(res.data.snapshots[0].account, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(res.data), /secret-token/);
});

test("AUB token sign-in returns 401 when upstream rejects the token", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    return new Response("Unauthorized", { status: 401 });
  });
  const res = await post({ action: "aub", accessToken: "expired" });
  assert.equal(res.statusCode, 401);
});

test("Direct AUB endpoint proxy forwards x-access-token and returns JSON", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url.href, attendanceURL("FALL"));
    assert.equal(opts.headers["x-access-token"], "tok");
    return Response.json([{ code: "CS101", name: "Intro", a: 5, h: 6 }]);
  });
  const res = await post({
    endpoint: attendanceURL("FALL"),
    accessToken: "tok",
    oneShot: true,
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.data[0].code, "CS101");
});
