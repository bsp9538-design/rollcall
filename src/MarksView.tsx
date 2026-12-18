import { localRelay } from "./Install";
import { fetchedAt } from "./schedule";
import { useState } from "react";
import { CheckCircle2, BookOpen, Clock3, ClipboardList } from "lucide-react";
import type { Course } from "./data";
import { display, totals } from "./marks";
import { Orbit } from "./Orbit";

export function MarksHero({ courses }: { courses: Course[] }) {
  const { earned, possible, percent, graded, pending } = totals(
    courses.flatMap((c) => c.marks ?? []),
  );
  return (
    <section className="hero marks-hero">
      <Orbit />
      <div className="relative">
        <h1>Raw marks</h1>
        <div className="percent">
          {percent === null ? "—" : display(Math.round(percent * 10) / 10)}
          <span>%</span>
        </div>
        <span className="goal w-fit">
          {possible
            ? display(earned) + " / " + display(possible) + " points"
            : "No scores yet"}
        </span>
      </div>
      {courses.length > 0 && (
        <div className="metrics">
          <div>
            <span>
              <BookOpen />
              {courses.filter((c) => c.marks?.length).length}
              <small>/{courses.length}</small>
            </span>
            Subjects
          </div>
          <div>
            <span>
              <CheckCircle2 />
              {graded}
            </span>
            Graded
          </div>
          <div>
            <span>
              <Clock3 />
              {pending}
            </span>
            Pending
          </div>
        </div>
      )}
    </section>
  );
}
export function Marks({
  courses,
  refresh,
  checked,
}: {
  courses: Course[];
  refresh: () => void;
  checked?: number;
}) {
  const [view, setView] = useState("All");
  const list = courses.filter((c) => {
    const t = totals(c.marks ?? []);
    return view === "All" || (view === "Graded" ? t.graded > 0 : t.pending > 0);
  });
  if (courses.every((c) => c.marks === undefined))
    return (
      <section className="panel text-center">
        <ClipboardList className="mx-auto mb-3" color="var(--lilac)" />
        <h2 className="font-bold">Load your marks</h2>
        <p className="muted text-sm mt-1">
          {localRelay
            ? "Refresh from AUB to see your assessment scores."
            : "Restore your Rollcall backup to see assessment scores."}
        </p>
        <button className="primary" onClick={refresh}>
          {localRelay ? "Refresh from AUB" : "Open settings"}
        </button>
      </section>
    );
  return (
    <section>
      {courses.some((c) => c.marksChecked && c.marksChecked !== checked) && (
        <p className="notice">
          Some scores are from an earlier update. Saved scores are labeled with
          their original fetch time.
        </p>
      )}
      <div className="tabs mb-3">
        {["All", "Graded", "Pending"].map((v) => (
          <button key={v} aria-pressed={v === view} onClick={() => setView(v)}>
            {v}
          </button>
        ))}
      </div>
      <p className="text-xs muted mb-4">
        Raw percentages use graded points with a known maximum. AUB’s final
        grade may use different weights.
      </p>
      {!list.length && (
        <p className="notice">No {view.toLowerCase()} assessments.</p>
      )}
      {list.map(({ name, code, slot, marks, marksChecked }, i) => {
        const { percent } = totals(marks ?? []);
        return (
          <article className="panel subject mb-3" key={i}>
            <div className="flex gap-3 items-center">
              <div className="min-w-0 break-words">
                <p className="code">
                  {code}
                  {slot ? " · " + slot : ""}
                </p>
                <h2>{name}</h2>
              </div>
              {percent !== null && (
                <strong className="ml-auto" style={{ color: "var(--lilac)" }}>
                  {display(Math.round(percent * 10) / 10)}%
                </strong>
              )}
            </div>
            {marksChecked && (
              <p
                className={
                  "mt-2 text-xs " +
                  (marksChecked === checked ? "muted" : "text-amber-200")
                }
              >
                {marksChecked === checked ? "Fetched " : "Saved · "}
                {fetchedAt(marksChecked)}
              </p>
            )}
            {percent !== null && (
              <div className="bar">
                <div
                  style={{
                    width: Math.min(100, percent) + "%",
                    background: "var(--lilac)",
                  }}
                />
              </div>
            )}
            {!marks?.length ? (
              <p className="mt-3 muted text-xs">
                {marks === null
                  ? "Report unavailable in the current data."
                  : "No marks published yet."}
              </p>
            ) : (
              <ul className="divide-y divide-white/10 mt-3">
                {marks
                  .filter(
                    (m) =>
                      view === "All" ||
                      (view === "Graded") === (m.score !== null),
                  )
                  .map((m, j) => (
                    <li
                      className="flex items-center justify-between gap-3 text-sm py-2.5"
                      key={j}
                    >
                      <span className="break-words min-w-0">{m.component}</span>
                      {m.score === null ? (
                        <span className="badge neutral">
                          {m.published ? "Pending" : "Unpublished"}
                        </span>
                      ) : (
                        <span className="shrink-0 font-bold">
                          {display(m.score)}
                          {m.max !== null && (
                            <span className="muted"> / {display(m.max)}</span>
                          )}
                        </span>
                      )}
                    </li>
                  ))}
              </ul>
            )}
          </article>
        );
      })}
    </section>
  );
}
