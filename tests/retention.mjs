import test from "node:test";
import assert from "node:assert/strict";
import {
  collegeRefresh,
  initial,
  readSaved,
  storeSaved,
  switchSemester,
} from "../src/storage.ts";
const account = "1".repeat(64);
const row = { code: "X", name: "Y", a: 1, h: 2 };
const report = {
  account,
  term: "FALL",
  courses: [
    {
      ...row,
      marks: [{ score: 7, max: 10 }],
      history: [{ date: "2026-11-01", status: "present" }],
    },
  ],
  schedule: [{ day: 2, code: "X", room: "B" }],
};
test("reopen after a year, refresh incomplete records and preserve other semesters", () => {
  let saved;
  const storage = { setItem: (_, s) => (saved = s), getItem: () => saved };
  storeSaved(
    storage,
    collegeRefresh(initial, [report, { ...report, term: "SUMMER" }], 1).next,
  );
  const { next, missing, replacing } = collegeRefresh(
    readSaved(storage),
    [{ account, term: "FALL", courses: [{ ...row, a: 2 }] }],
    31536000000,
  );
  assert.equal(replacing, false);
  assert.deepEqual(missing, ["WINTER", "SUMMER"]);
  storeSaved(storage, next);
  const restored = readSaved(storage);
  assert.equal(restored.courses[0].a, 2);
  assert.equal(restored.courses[0].marks[0].score, 7);
  assert.equal(restored.courses[0].marksChecked, 1);
  assert.equal(restored.courses[0].history[0].date, "2026-11-01");
  assert.equal(restored.schedule[0].room, "B");
  assert.equal(restored.scheduleChecked, 1);
  assert.equal(switchSemester(restored, "SUMMER").courses[0].a, 1);
});
test("unverified and different accounts never inherit private course details", () => {
  for (const id of [undefined, "2".repeat(64)]) {
    const { next, replacing } = collegeRefresh(
      collegeRefresh(initial, [report]).next,
      [{ term: "FALL", courses: [row], account: id }],
    );
    assert.equal(replacing, true);
    assert.equal(next.courses[0].marks, undefined);
    assert.equal(next.courses[0].history, undefined);
    assert.equal(next.schedule, null);
  }
});
