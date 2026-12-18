export const semesters = ["FALL", "WINTER", "SUMMER"] as const;
export type Semester = (typeof semesters)[number];
export function semester(value: unknown = "FALL"): Semester {
  const selected = semesters.find((term) => term === value);
  if (!selected) throw Error("Invalid semester");
  return selected;
}
export function termLabel(term: Semester) {
  return term[0] + term.slice(1).toLowerCase();
}
export function attendanceURL(term: Semester) {
  return (
    "http://35.200.229.112/api/attendance/student/courses?slot_year=2026-27&semester_type=" +
    semester(term)
  );
}
export const aubEndpoint = (url: string) =>
  semesters.some((term) => attendanceURL(term) === url);
