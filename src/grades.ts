export const letters = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "F"];
export const points = [10, 9, 8, 7, 6, 5, 4, 3, 0];
export const defaults = ["90", "80", "75", "70", "65", "60", "55", "50", "0"];
export type Unit = {
  name: string;
  credits: string;
  grade: string;
  percent: string;
};
export type Term = { name: string; units: Unit[] };
export type Planner = { terms: Term[]; active: number; cuts: string[] };
export function unit(name = ""): Unit {
  return { name, credits: "", grade: "", percent: "" };
}
export function newPlanner(): Planner {
  return {
    active: 0,
    cuts: [...defaults],
    terms: [{ name: "Semester 1", units: [unit()] }],
  };
}
export function cleanPlan(input: Planner): Planner {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  if (
    !Array.isArray(input?.terms) ||
    !input.terms.length ||
    !Array.isArray(input.cuts) ||
    input.cuts.length !== letters.length
  )
    throw Error("Invalid grade plan");
  const terms = input.terms.map((t) => ({
    name: str(t.name),
    units: t.units.map((u) => ({
      name: str(u.name),
      credits: str(u.credits),
      grade: letters.includes(u.grade) ? u.grade : "",
      percent: str(u.percent),
    })),
  }));
  return {
    terms,
    active:
      Number.isInteger(input.active) && terms[input.active] ? input.active : 0,
    cuts: input.cuts.map(str),
  };
}
export function validCuts(cuts: string[]) {
  return (
    cuts.length === letters.length &&
    cuts.every(
      (v, i) =>
        v.trim() !== "" &&
        Number(v) >= 0 &&
        Number(v) <= 100 &&
        (i === 0 || Number(v) < Number(cuts[i - 1])),
    ) &&
    Number(cuts.at(-1)) === 0
  );
}
export function gradeFor(u: Unit, cuts: string[]) {
  if (u.grade) return letters.includes(u.grade) ? u.grade : "";
  const p = Number(u.percent);
  if (!validCuts(cuts) || !u.percent.trim() || !(p >= 0 && p <= 100)) return "";
  return letters[cuts.findIndex((v) => p >= Number(v))];
}
export function sgpa(term: Term, cuts: string[]) {
  let credits = 0,
    weighted = 0,
    count = 0,
    estimated = 0;
  for (const u of term.units) {
    const value = Number(u.credits);
    const grade = gradeFor(u, cuts);
    if (!grade || !Number.isFinite(value) || value <= 0 || value > 100)
      continue;
    weighted += value * points[letters.indexOf(grade)];
    credits += value;
    count++;
    if (!u.grade) estimated++;
  }
  return {
    credits,
    count,
    estimated,
    score: credits ? weighted / credits : null,
  };
}
