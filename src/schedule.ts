export const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export type Lesson = {
  day: number;
  time: string;
  code: string;
  name: string;
  slot: string;
  room: string;
};
const text = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
export function dayIndex(value: unknown) {
  const prefix = text(value).slice(0, 3).toLowerCase();
  return days.findIndex(
    (day) => day.toLowerCase().startsWith(prefix) && prefix.length === 3,
  );
}
export function startMinutes(time: string) {
  const match = time.match(/(\d{1,2})[.:]([0-5]\d)\s*(am|pm)?/i);
  if (!match) return 1440;
  let h = Number(match[1]);
  const period = match[3]?.toLowerCase();
  if (period) h = (h % 12) + (period === "pm" ? 12 : 0);
  else if (h > 0 && h < 8) h += 12;
  return h * 60 + Number(match[2]);
}
export function parseSchedule(rows: unknown): Lesson[] | null {
  if (!Array.isArray(rows)) return null;
  const table = new Map<string, Lesson>();
  for (const row of rows) {
    if (!row) continue;
    const day =
      typeof row.day === "number" ? row.day : dayIndex(row.slot_day ?? row.day);
    const code = text(row.course_code ?? row.code);
    const name = text(row.course_name ?? row.name) || code;
    if (!Number.isInteger(day) || day < 0 || day >= 7 || !name) continue;
    const time = text(row.slot_time ?? row.time)
      .replace(/(\d)\.(\d\d)/g, "$1:$2")
      .replace(/\s*[-–—]\s*/g, " – ");
    const room = text(row.venue ?? row.room);
    const slot = text(row.slot_name ?? row.slot);
    const item = { day, code, name, time, room, slot };
    table.set(JSON.stringify(item), item);
  }
  if (rows.length && !table.size) return null;
  return [...table.values()].sort(
    (a, b) => a.day - b.day || startMinutes(a.time) - startMinutes(b.time),
  );
}
export function timetable(data: any) {
  const regular =
    Array.isArray(data?.registrations) && data.registrations.length
      ? data.registrations
      : (data?.allRegistrations ?? data?.registrations);
  if (!Array.isArray(regular)) return null;
  const projects = Array.isArray(data.projectRegistrations)
    ? data.projectRegistrations.filter((r: any) => r?.slot_day)
    : [];
  return parseSchedule([...regular, ...projects]);
}
export function today() {
  return dayIndex(
    new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date()),
  );
}
export function fetchedAt(time: number) {
  return new Date(time).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
