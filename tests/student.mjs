import { test } from "node:test";
import assert from "node:assert/strict";
import { studentAttendance } from "../api/_student.ts";
import handler from "../api/attendance.ts";
import { AUB_FALL } from "../src/sync.ts";

test("one login returns only course data and does not follow redirects", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls++;
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    if (calls === 1) {
      assert.equal(url.pathname, "/api/student-auth/login");
      assert.equal(options.method, "POST");
      assert.deepEqual(JSON.parse(options.body), {
        username: "example@blr.amity.edu",
        password: "mock password",
      });
      return Response.json({ token: "temporary", user: { role: "student" } });
    }
    if (url.pathname === "/api/course-registration/my-timetable") {
      assert.equal(url.searchParams.get("slot_year"), "2026-27");
      assert.equal(options.headers["x-access-token"], "temporary");
      return Response.json({
        student: { name: "private" },
        registrations: [
          {
            course_code: "A1",
            course_name: "Algorithms",
            slot_name: "A + B",
            slot_day: "MON",
            slot_time: "9.00-9.50",
            venue: "B204",
          },
        ],
      });
    }
    if (url.pathname === "/api/marks/student/my-marks") {
      assert.equal(url.searchParams.get("slot_name"), "A + B");
      assert.equal(url.searchParams.get("course_code"), "A1");
      assert.equal(options.headers["x-access-token"], "temporary");
      return Response.json({
        courses: [
          {
            course_code: "A1",
            slot_name: "other",
            marks: [{ component: "CA1", marks_obtained: 19, max_marks: 20 }],
          },
          {
            course_code: "A1",
            slot_name: "A + B",
            marks: [
              {
                component: "CA1",
                marks_obtained: "15.5",
                max_marks: 20,
                uid: "ignored",
              },
            ],
          },
        ],
      });
    }
    if (url.pathname?.includes("report")) {
      assert.equal(
        url.pathname,
        "/api/attendance/student/report/A1/2026-27/FALL",
      );
      assert.equal(url.searchParams.get("slot_name"), "A + B");
      assert.equal(options.headers["x-access-token"], "temporary");
      return Response.json({
        attendance_records: [
          {
            attendance_date: "2026-09-05T18:30:00.000Z",
            slot_name: "A + B",
            slot_time: "10:00",
            status: "Present",
            is_od: 1,
            faculty_name: "ignored",
          },
        ],
      });
    }
    assert.equal(url, AUB_FALL);
    assert.equal(options.headers["x-access-token"], "temporary");
    return Response.json([
      {
        course_code: "A1",
        course_name: "Algorithms",
        present_classes: 8,
        total_classes: 10,
        uid: "ignored",
        slot_name: "A + B",
      },
    ]);
  });
  const { account, ...results } = await studentAttendance(
    "example@blr.amity.edu",
    "mock password",
  );
  assert.match(account, /^[a-f0-9]{64}$/);
  assert.deepEqual(results, {
    status: 200,
    schedule: [
      {
        code: "A1",
        name: "Algorithms",
        day: 0,
        slot: "A + B",
        time: "9:00 – 9:50",
        room: "B204",
      },
    ],
    courses: [
      {
        code: "A1",
        slot: "A + B",
        marks: [{ component: "CA1", score: 15.5, max: 20, published: true }],
        name: "Algorithms",
        a: 8,
        h: 10,
        history: [
          {
            date: "2026-09-06",
            slot: "A + B",
            time: "10:00",
            status: "present",
            od: true,
          },
        ],
      },
    ],
  });
  assert.equal(calls, 5);
});

test("failed login and mandatory password reset stop before attendance", async (t) => {
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 401 }),
  );
  assert.equal((await studentAttendance("example", "mock")).status, 401);
  mock.mock.mockImplementation(async () =>
    Response.json({
      user: { role: "student" },
      token: "test",
      mustResetPassword: true,
    }),
  );
  assert.equal((await studentAttendance("example", "mock")).status, 403);
  assert.equal(mock.mock.callCount(), 2);
});

test("slot reports are independent and failed history preserves counts", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === AUB_FALL)
      return Response.json(
        ["T", "L"].map((slot_name) => ({
          course_code: "CS",
          course_name: "Code",
          present_classes: 1,
          total_classes: 2,
          slot_name,
        })),
      );
    if (url.pathname.includes("login"))
      return Response.json({ token: "mock", user: { role: "student" } });
    if (url.searchParams.get("slot_name") === "L")
      return new Response(null, { status: 503 });
    return Response.json({
      attendance_records: [
        { attendance_date: "2026-05-01", status: null },
        { attendance_date: "2026-05-02", status: "absent" },
      ],
    });
  });
  const { courses } = await studentAttendance("example", "mock");
  assert.deepEqual(
    courses[0].history.map((r) => r.status),
    ["absent", "not marked"],
  );
  assert.equal(courses[1].history, null);
  assert.equal(courses[1].h, 2);
});

test("attendance API student-view requires HTTP consent and forwards studentAttendance", async (t) => {
  async function post(body) {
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
        headers: {
          origin: "http://localhost:5173",
          host: "localhost:5173",
          "content-type": "application/json",
          "x-rollcall": "1",
        },
      },
      res,
    );
    return res;
  }
  assert.equal(
    (
      await post({
        action: "student-view",
        username: "student",
        password: "pw",
        semester: "FALL",
      })
    ).statusCode,
    400,
  );
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.pathname === "/api/auth/login")
      return Response.json({ token: "tok", user: { role: "student" } });
    if (url === AUB_FALL)
      return Response.json([{ code: "CS1", name: "Systems", a: 3, h: 4 }]);
    return new Response(null, { status: 404 });
  });
  const ok = await post({
    action: "student-view",
    username: "student",
    password: "pw",
    semester: "FALL",
    allowHttp: true,
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.data.courses[0].code, "CS1");
});
