export type Mark = {
  component: string;
  score: number | null;
  max: number | null;
  published: boolean;
};

function numberValue(raw: unknown) {
  if (typeof raw !== "number" && (typeof raw !== "string" || !raw.trim()))
    return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function parseMarks(input: unknown): Mark[] | null {
  if (!Array.isArray(input)) return null;
  return input.map((row, i) => {
    const published = ![false, 0, "0", "false"].includes(row?.published);
    const component =
      typeof row?.component === "string" && row.component.trim()
        ? row.component.trim()
        : "Assessment " + (i + 1);
    const score =
      published && row?.entered !== false
        ? numberValue(row?.marks_obtained ?? row?.score)
        : null;
    return {
      component,
      score,
      max: numberValue(row?.max_marks ?? row?.max),
      published,
    };
  });
}
export function totals(marks: Mark[]) {
  let earned = 0,
    possible = 0,
    graded = 0;
  for (const m of marks) {
    if (!m.published || m.score === null) continue;
    graded++;
    if (!m.max) continue;
    earned += m.score;
    possible += m.max;
  }
  return {
    earned,
    possible,
    graded,
    pending: marks.length - graded,
    percent: possible ? (100 * earned) / possible : null,
  };
}
export function display(n: number) {
  return String(Number(n.toFixed(2)));
}
