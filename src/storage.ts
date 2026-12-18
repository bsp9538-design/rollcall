import { totals } from "./marks.ts";
import { semester, semesters, type Semester } from "./semesters.ts";
import { cleanPlan, type Planner } from "./grades.ts";
import { parseSchedule, type Lesson } from "./schedule.ts";
import { parseCourses, type Course } from "./data.ts";

export type Model = Snapshot & {
  semester?: Semester;
  others?: Partial<Record<Semester, Snapshot>>;
};
type Snapshot = {
  planner?: Planner;
  courses: Course[];
  target: number;
  source: string;
  checked?: number;
  endpoint: string;
  account?: string;
  schedule?: Lesson[] | null;
  scheduleChecked?: number;
};
export const initial: Model = {
  courses: [],
  target: 75,
  source: "No data",
  endpoint: "",
};
export const key = "rollcall";
function cleanSnapshot(input: Snapshot): Snapshot {
  // Older builds persisted the demo when a user saved a preference or a plan.
  if (input.source === "Sample data") {
    const planner = input.planner ? cleanPlan(input.planner) : undefined;
    if (planner) {
      const generated = new Map(
        (input.courses ?? []).map((c) => {
          const percent = totals(c.marks ?? []).percent;
          return [
            c.name,
            percent === null ? "" : String(Number(percent.toFixed(4))),
          ];
        }),
      );
      for (const term of planner.terms) {
        term.units = term.units.filter(
          (u) => u.credits || u.grade || generated.get(u.name) !== u.percent,
        );
      }
    }
    input = {
      ...initial,
      target: input.target,
      endpoint: input.endpoint,
      planner,
    };
  }
  const { source, checked, target, endpoint } = input;
  return {
    ...(input.planner ? { planner: cleanPlan(input.planner) } : {}),
    ...(/^[a-f0-9]{64}$/.test(input.account ?? "") &&
    (source === "AUB" || source === "College")
      ? { account: input.account }
      : {}),
    ...(input.schedule !== undefined
      ? { schedule: parseSchedule(input.schedule) }
      : {}),
    ...(Number.isFinite(input.scheduleChecked)
      ? { scheduleChecked: input.scheduleChecked }
      : {}),
    source: typeof source === "string" ? source : "Saved",
    courses:
      source === "No data" &&
      Array.isArray(input.courses) &&
      !input.courses.length
        ? []
        : parseCourses(input.courses),
    checked: Number.isFinite(checked) ? checked : undefined,
    target:
      Number.isInteger(target) && target > 0 && target < 100 ? target : 75,
    endpoint: typeof endpoint === "string" && source !== "AUB" ? endpoint : "",
  };
}
export function normalize(input: Model): Model {
  const current = semester(input.semester);
  const model: Model = cleanSnapshot(input);
  if (input.semester) model.semester = current;
  for (const term of semesters) {
    const value = input.others?.[term];
    if (term !== current && value)
      (model.others ??= {})[term] = cleanSnapshot(value);
  }
  return model;
}
export function switchSemester(model: Model, term: Semester): Model {
  const current = semester(model.semester);
  if (current === term) return model;
  const others = { ...model.others, [current]: cleanSnapshot(model) };
  const selected = others[term] ?? {
    courses: [],
    endpoint: "",
    source: "No data",
    target: model.target,
  };
  delete others[term];
  return { ...selected, semester: term, others, target: model.target };
}
export function readSaved(
  storage: Pick<Storage, "getItem"> & Partial<Pick<Storage, "setItem">>,
): Model {
  const text = storage.getItem(key);
  if (!text) return initial;
  const raw: Model = JSON.parse(text);
  const clean = normalize(raw);
  if (
    [raw, ...Object.values(raw.others ?? {})].some(
      (s) => s?.source === "Sample data",
    )
  ) {
    try {
      storage.setItem?.(key, JSON.stringify(clean));
    } catch {
      /* Render the clean snapshot even if storage is read-only. */
    }
  }
  return clean;
}
export function storeSaved(storage: Pick<Storage, "setItem">, model: Model) {
  const next = normalize(model);
  storage.setItem(key, JSON.stringify(next));
  return next;
}

export type RefreshData = {
  courses: Course[];
  schedule: Lesson[] | null;
  account: string;
};
export function refreshed(
  previous: Model,
  result: RefreshData,
  now = Date.now(),
): Model {
  const same =
    previous.source === "AUB" &&
    !!result.account &&
    previous.account === result.account;
  const courses = result.courses.map((course) => {
    const old = same
      ? previous.courses.find(
          (c) =>
            c.code === course.code &&
            c.slot === course.slot &&
            c.name === course.name,
        )
      : undefined;
    if (!course.marks?.length && old?.marks?.length)
      return {
        ...course,
        marks: old.marks,
        marksChecked: old.marksChecked ?? previous.checked,
      };
    return { ...course, marksChecked: course.marks ? now : undefined };
  });
  const fallback = same && result.schedule === null;
  return {
    ...(previous.planner && (!previous.account || same)
      ? { planner: previous.planner }
      : {}),
    semester: semester(previous.semester),
    others: previous.others,
    source: "AUB",
    target: previous.target,
    endpoint: "",
    account: result.account,
    courses,
    checked: now,
    schedule: fallback ? (previous.schedule ?? null) : result.schedule,
    scheduleChecked: fallback
      ? previous.scheduleChecked
      : result.schedule
        ? now
        : undefined,
  };
}

export function backup(model: Model) {
  const clean = normalize(model);
  for (const data of [clean, ...Object.values(clean.others ?? {})]) {
    delete data.account;
    data.endpoint = "";
  }
  return JSON.stringify({ rollcall: 1, data: clean });
}
export function restore(raw: string) {
  const file = JSON.parse(raw);
  if (file?.rollcall !== 1 || !file.data) throw Error("Invalid backup");
  const clean = normalize(file.data);
  for (const data of [clean, ...Object.values(clean.others ?? {})]) {
    delete data.account;
    data.endpoint = "";
  }
  return clean;
}

export function keepPlans(incoming: Model, local: Model): Model {
  const next = normalize(incoming);
  for (const term of semesters) {
    const prior =
      semester(local.semester) === term ? local : local.others?.[term];
    if (!prior?.planner) continue;
    const dest =
      semester(next.semester) === term
        ? next
        : ((next.others ??= {})[term] ??= {
            source: "No data",
            courses: [],
            endpoint: "",
            target: local.target,
          });
    dest.planner = prior.planner;
  }
  return next;
}

export function collegeRefresh(
  previous: Model,
  reports: unknown,
  now = Date.now(),
) {
  if (!Array.isArray(reports) || !reports.length) throw Error();
  const current = semester(previous.semester);
  let next = previous;
  const received = new Set<Semester>();
  let replacing = false;
  for (const report of reports) {
    const term = semester(report.term);
    if (received.has(term)) throw Error();
    received.add(term);
    const old = switchSemester(next, term);
    const account = /^[a-f0-9]{64}$/.test(report.account ?? "")
      ? report.account
      : undefined;
    const same =
      !!account && old.source === "College" && account === old.account;
    if (!same && (old.courses.length || old.schedule?.length)) replacing = true;
    const courses = parseCourses(report.courses);
    const match = (a: Course, b: Course) =>
      a.code === b.code && a.slot === b.slot && a.name === b.name;
    for (const row of courses) {
      const prior = same ? old.courses.find((c) => match(c, row)) : undefined;
      if (!row.history?.length && prior?.history?.length)
        row.history = prior.history;
      if (row.marks?.length) row.marksChecked = now;
      else if (prior?.marks?.length) {
        row.marks = prior.marks;
        row.marksChecked = prior.marksChecked ?? old.checked;
      }
    }
    if (same)
      for (const prior of old.courses)
        if (!courses.some((c) => match(c, prior))) courses.push(prior);
    const schedule = parseSchedule(report.schedule);
    next = {
      semester: term,
      others: old.others,
      target: old.target,
      planner: old.planner,
      source: "College",
      account,
      checked: now,
      endpoint: "",
      courses,
      schedule: schedule?.length ? schedule : same ? old.schedule : null,
      scheduleChecked: schedule?.length
        ? now
        : same
          ? old.scheduleChecked
          : undefined,
    };
  }
  return {
    next: switchSemester(next, current),
    replacing,
    missing: semesters.filter((t) => !received.has(t)),
  };
}
