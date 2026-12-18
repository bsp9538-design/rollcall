import { semester, type Semester } from "./semesters.ts";
import { parseCourses } from "./data.ts";
import type { Model } from "./storage.ts";
export type SnapshotMessage = {
  term: Semester;
  checked: number;
  rows: unknown;
};
export function applyAuto(model: Model, snapshot: SnapshotMessage): Model {
  if (
    snapshot.term !== semester(model.semester) ||
    !Number.isFinite(snapshot.checked) ||
    snapshot.checked <= (model.checked ?? 0)
  )
    return model;
  const incoming = parseCourses(snapshot.rows);
  const courses = incoming.map((course) => {
    const matches = model.courses.filter(
      (old) => old.code === course.code && old.name === course.name,
    );
    if (matches.length !== 1) return course;
    const old = matches[0];
    return {
      ...old,
      ...course,
      marksChecked: old.marksChecked ?? (old.marks ? model.checked : undefined),
    };
  });
  return {
    ...model,
    source: "AUB auto",
    checked: snapshot.checked,
    courses,
    endpoint: "",
    account: undefined,
  };
}
