import { createHash } from "node:crypto";
import { timetable } from "../src/schedule.ts";
import { parseMarks } from "../src/marks.ts";
import { attendanceURL, semester } from "../src/semesters.ts";
import { parseCourses, parseHistory } from "../src/data.ts";

// Single-use student login. Only normalized course data may leave this function.
export async function studentAttendance(
  username: string,
  password: string,
  selected: unknown = "FALL",
) {
  const term = semester(selected);
  const endpoint = attendanceURL(term);
  if (
    typeof username !== "string" ||
    !username.trim() ||
    typeof password !== "string" ||
    !password
  )
    throw Error();
  const options = {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
  } as const;
  const studentEmail = username.trim().toLowerCase().endsWith("@blr.amity.edu");
  const login = await fetch(
    new URL(
      studentEmail ? "/api/student-auth/login" : "/api/auth/login",
      endpoint,
    ),
    {
      ...options,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.trim(), password }),
    },
  );
  if (!login.ok) return { status: login.status === 429 ? 429 : 401 };
  const auth = await login.json();
  if (
    auth.mustResetPassword ||
    auth.user?.must_reset_password ||
    auth.user?.role !== "student" ||
    typeof auth.token !== "string" ||
    !auth.token
  )
    return { status: 403 };
  const result = await fetch(endpoint, {
    ...options,
    headers: { "x-access-token": auth.token, Accept: "application/json" },
  });
  if (!result.ok) throw Error();
  const rows = await result.json();
  const courses = parseCourses(rows);
  const account = createHash("sha256")
    .update(
      "AUB/" +
        term +
        "/2026-27/" +
        String(auth.user.username || username)
          .trim()
          .toLowerCase(),
    )
    .digest("hex");
  async function loadSchedule() {
    try {
      const url = new URL(
        "/api/course-registration/my-timetable?slot_year=2026-27&semester_type=" +
          term,
        endpoint,
      );
      const response = await fetch(url, {
        ...options,
        headers: { "x-access-token": auth.token, Accept: "application/json" },
      });
      return response.ok ? timetable(await response.json()) : null;
    } catch {
      return null;
    }
  }
  const schedule = loadSchedule();
  // AUB splits theory and labs by slot. Keep their reports separate.
  let index = 0;
  async function loadReports() {
    while (index < courses.length) {
      const i = index++;
      const course = courses[i];
      if (course.history) continue;
      course.history = null;
      if (
        options.signal.aborted ||
        course.code === "." ||
        course.code === ".."
      )
        continue;
      try {
        const url = new URL(
          "/api/attendance/student/report/" +
            encodeURIComponent(course.code) +
            "/2026-27/" +
            term,
          endpoint,
        );
        const slot = rows[i]?.slot_name;
        if (typeof slot === "string" && slot)
          url.searchParams.set("slot_name", slot);
        const response = await fetch(url, {
          ...options,
          headers: { "x-access-token": auth.token, Accept: "application/json" },
        });
        if (!response.ok) continue;
        const report = await response.json();
        if (
          report.course_details?.course_code &&
          report.course_details.course_code !== course.code
        )
          continue;
        course.history = parseHistory(report.attendance_records);
      } catch {
        // A missing report must not discard the semester totals.
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(3, courses.length) }, loadReports),
  );
  // Fetch the student's component results per slot, after attendance has priority.
  let nextMark = 0;
  async function loadMarks() {
    while (nextMark < courses.length) {
      const course = courses[nextMark++];
      if (course.marks?.length) continue;
      course.marks = null;
      if (options.signal.aborted) continue;
      try {
        const url = new URL("/api/marks/student/my-marks", endpoint);
        url.search = new URLSearchParams({
          slot_year: "2026-27",
          semester_type: term,
          course_code: course.code,
          slot_name: course.slot ?? "",
        }).toString();
        const response = await fetch(url, {
          ...options,
          headers: { "x-access-token": auth.token, Accept: "application/json" },
        });
        if (!response.ok) continue;
        const report = await response.json();
        if (!Array.isArray(report?.courses)) continue;
        const matches = report.courses.filter(
          (r: { course_code: string; slot_name?: string }) =>
            r?.course_code === course.code &&
            (!course.slot || r.slot_name === course.slot),
        );
        if (matches.length === 1) course.marks = parseMarks(matches[0].marks);
        else if (report.courses.length === 0) course.marks = [];
      } catch {
        // An unavailable marks report does not invalidate attendance.
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(3, courses.length) }, loadMarks),
  );
  return { status: 200, courses, account, schedule: await schedule };
}
