import { parseMarks, type Mark } from "./marks.ts";
export type ClassRecord = {
  date: string;
  time: string;
  slot: string;
  status: string;
  od: boolean;
};
const campusDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function parseHistory(records: unknown): ClassRecord[] | null {
  if (!Array.isArray(records)) return null;
  const history: ClassRecord[] = [];
  for (const row of records) {
    const raw = row?.attendance_date ?? row?.date;
    if (typeof raw !== "string") return null;
    const stamp = new Date(raw);
    if (!Number.isFinite(stamp.getTime())) return null;
    const date =
      /^\d{4}-\d{2}-\d{2}/.test(raw) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)
        ? raw.slice(0, 10)
        : campusDate.format(stamp);
    const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    history.push({
      date,
      time: text(row.slot_time ?? row.time),
      slot: text(row.slot_name ?? row.slot),
      status: text(row.status).toLowerCase() || "not marked",
      od: [true, 1, "1", "true"].includes(row.is_od ?? row.od),
    });
  }
  return history.sort((a, b) => b.date.localeCompare(a.date));
}
export type Course = {
  code: string;
  name: string;
  a: number;
  h: number;
  history?: ClassRecord[] | null;
  marks?: Mark[] | null;
  marksChecked?: number;
  slot?: string;
};
export function stats({ a, h }: Pick<Course, "a" | "h">, target: number) {
  const delta = 100 * a - target * h;
  return {
    pct: h ? (100 * a) / h : 0,
    risk: delta < 0,
    safe: Math.max(0, Math.floor(delta / target)),
    need: Math.max(0, Math.ceil(-delta / (100 - target))),
  };
}
export function parseCourses(input: unknown): Course[] {
  let rows = input;
  for (
    let i = 0;
    i < 6 && rows && typeof rows === "object" && !Array.isArray(rows);
    i++
  ) {
    const obj = rows as Record<string, unknown>;
    rows =
      obj.attendance ??
      obj.courses ??
      obj.subjects ??
      obj.data ??
      obj.result ??
      obj.records;
  }
  if (!Array.isArray(rows) || !rows.length)
    throw Error("Expected a non-empty array of courses.");
  return rows.map((row, i) => {
    const fields = Object.entries(row ?? {}).map(
      ([k, v]) => [k.toLowerCase().replace(/[^a-z]/g, ""), v] as const,
    );
    function get(...keys: string[]) {
      const val = fields.find(([key]) => keys.includes(key))?.[1];
      return typeof val === "string" || typeof val === "number"
        ? String(val).trim()
        : "";
    }
    const code = get("coursecode", "subjectcode", "code", "subcode");
    const name = get("coursename", "subjectname", "name", "subject", "subname");
    const attended = get(
      "a",
      "attended",
      "attendedclasses",
      "classesattended",
      "presentclasses",
      "present",
      "totalattended",
    );
    const total = get(
      "h",
      "held",
      "total",
      "totalclasses",
      "classesheld",
      "conducted",
      "totalheld",
    );
    const a = Number(attended),
      h = Number(total);
    if (
      !code ||
      !name ||
      !/^\d+$/.test(attended) ||
      !/^\d+$/.test(total) ||
      a > h ||
      h > 1e8
    )
      throw Error(
        "Check course " +
          (i + 1) +
          ". Include code, name and whole class counts with attended ≤ total.",
      );
    const label = get("componentlabel");
    const course: Course = {
      code,
      name: label ? name + " (" + label + ")" : name,
      a,
      h,
    };
    if (row.history !== undefined || row.attendance_records !== undefined)
      course.history = parseHistory(row.history ?? row.attendance_records);
    if (row.marks !== undefined) course.marks = parseMarks(row.marks);
    const slot = get("slotname", "slot");
    if (slot) course.slot = slot;
    if (Number.isFinite(row.marksChecked))
      course.marksChecked = row.marksChecked;
    return course;
  });
}
