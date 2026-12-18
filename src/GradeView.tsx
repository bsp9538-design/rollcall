import { useState } from "react";
import { Plus, Trash2, GraduationCap, BookOpen, Layers } from "lucide-react";
import {
  gradeFor,
  sgpa,
  unit,
  letters,
  points,
  defaults,
  validCuts,
  type Planner,
  type Unit,
  type Term,
} from "./grades";
import type { Course } from "./data";
import { Orbit } from "./Orbit";
import { totals } from "./marks";
export function GradeHero({ plan }: { plan: Planner }) {
  const term = plan.terms[plan.active];
  const { score, count, credits, estimated } = sgpa(term, plan.cuts);
  return (
    <section className="hero grade-hero">
      <Orbit />
      <div className="relative">
        <h1>{estimated ? "Estimated SGPA" : "Semester GPA"}</h1>
        <div className="percent">
          {score === null ? "—" : score.toFixed(2)}
          <span>/10</span>
        </div>
        <span className="goal w-fit">
          {count === term.units.length && count
            ? "All courses included"
            : count + " of " + term.units.length + " included"}
        </span>
      </div>
      <div className="metrics">
        <div>
          <span>
            <Layers />
            {Number(credits.toFixed(2))}
          </span>
          Credits
        </div>
        <div>
          <span>
            <BookOpen />
            {count}
          </span>
          Graded
        </div>
        <div>
          <span>
            <GraduationCap />
            {plan.terms.length}
          </span>
          Plans
        </div>
      </div>
    </section>
  );
}
export default function GradeView({
  plan,
  courses,
  change,
}: {
  plan: Planner;
  courses: Course[];
  change: (plan: Planner) => void;
}) {
  const { active, terms, cuts } = plan;
  const term = terms[active];
  const [confirm, setConfirm] = useState(false);
  function edit(update: Partial<Term>) {
    change({
      ...plan,
      terms: terms.map((t, i) => (i === active ? { ...t, ...update } : t)),
    });
  }
  function patch(i: number, values: Partial<Unit>) {
    edit({
      units: term.units.map((u, j) => (i === j ? { ...u, ...values } : u)),
    });
  }
  const additions = courses.filter(
    (c) => !term.units.some((u) => u.name === c.name),
  );
  function loadCourses() {
    const keep = term.units.filter(
      (u) => u.name || u.grade || u.credits || u.percent,
    );
    edit({
      units: [
        ...keep,
        ...additions.map((c) => {
          const p = totals(c.marks ?? []).percent;
          return {
            ...unit(c.name),
            percent: p !== null && p <= 100 ? String(Number(p.toFixed(4))) : "",
          };
        }),
      ],
    });
  }
  return (
    <section className="grade-view">
      <div className="flex items-center gap-2 mb-3">
        <select
          aria-label="Switch plan"
          value={active}
          onChange={(e) => {
            setConfirm(false);
            change({ ...plan, active: Number(e.target.value) });
          }}
        >
          {terms.map((t, i) => (
            <option key={i} value={i}>
              {t.name || "Plan " + (i + 1)}
            </option>
          ))}
        </select>
        <button
          className="small shrink-0 flex items-center gap-1"
          onClick={() => {
            setConfirm(false);
            change({
              ...plan,
              active: terms.length,
              terms: [
                ...terms,
                { name: "Plan " + (terms.length + 1), units: [unit()] },
              ],
            });
          }}
        >
          <Plus size={15} />
          Plan
        </button>
      </div>
      <label>
        Plan name
        <input
          value={term.name}
          onChange={(e) => edit({ name: e.target.value })}
        />
      </label>
      <p className="muted text-xs mb-3">
        Enter credits and a letter grade, or enter a percentage for an estimate.
        Only complete rows count. Failed courses count as zero points.
      </p>
      <details className="panel mb-3 text-sm">
        <summary className="cursor-pointer">
          Grade points &amp; estimated cutoffs
        </summary>
        <p className="text-xs muted my-3">
          Example cutoffs apply to all plans in this semester. Use official
          letters for relative grading. SGPA is the sum of credits × grade
          points divided by included credits.
        </p>
        {letters.map((g, i) => (
          <div key={g} className="grade-scale">
            <b>{g}</b>
            <span>{points[i]} pts</span>
            <label className="flex items-center gap-2">
              Min %
              <input
                type="number"
                min="0"
                max="100"
                aria-label={g + " minimum percentage"}
                disabled={i === letters.length - 1}
                value={cuts[i]}
                onChange={(e) =>
                  change({
                    ...plan,
                    cuts: cuts.map((v, j) => (i === j ? e.target.value : v)),
                  })
                }
              />
            </label>
          </div>
        ))}
        <button
          className="small mt-2"
          onClick={() => change({ ...plan, cuts: [...defaults] })}
        >
          Reset cutoffs
        </button>
      </details>
      {!validCuts(cuts) && (
        <p role="alert" className="notice">
          Use decreasing cutoffs from 100 to 0. Estimates are paused.
        </p>
      )}
      {additions.length > 0 && (
        <button className="small w-full mb-4" onClick={loadCourses}>
          Add current subjects &amp; raw percentages
        </button>
      )}
      {term.units.map((u, i) => {
        const grade = gradeFor(u, cuts);
        return (
          <article className="panel mb-3" key={i}>
            <div className="flex items-center gap-2">
              <input
                aria-label={"Subject " + (i + 1)}
                value={u.name}
                placeholder={"Subject " + (i + 1)}
                onChange={(e) => patch(i, { name: e.target.value })}
              />
              <button
                className="square"
                aria-label={"Remove subject " + (i + 1)}
                onClick={() =>
                  edit({ units: term.units.filter((_, j) => i !== j) })
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
            <div className="grade-fields">
              <label>
                Credits
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="100"
                  step="any"
                  placeholder="Credits"
                  value={u.credits}
                  onChange={(e) => patch(i, { credits: e.target.value })}
                />
              </label>
              <label>
                Grade
                <select
                  value={u.grade}
                  onChange={(e) => patch(i, { grade: e.target.value })}
                >
                  <option value="">Use %</option>
                  {letters.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>
              <label>
                Marks %
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  inputMode="decimal"
                  placeholder="0–100"
                  value={u.percent}
                  disabled={!!u.grade}
                  onChange={(e) => patch(i, { percent: e.target.value })}
                />
              </label>
            </div>
            <p className="text-xs text-[#cabfff] mt-2">
              {grade
                ? (u.grade ? "Entered" : "Estimated") +
                  " · " +
                  grade +
                  " · " +
                  points[letters.indexOf(grade)] +
                  " pts"
                : u.percent
                  ? "Check marks and cutoffs"
                  : "Awaiting grade"}
              {!(Number(u.credits) > 0 && Number(u.credits) <= 100)
                ? " · Enter credits to include"
                : ""}
            </p>
          </article>
        );
      })}
      <button
        className="primary"
        onClick={() => edit({ units: [...term.units, unit()] })}
      >
        + Add subject
      </button>
      {confirm ? (
        <div className="notice mt-4 flex justify-between">
          <button onClick={() => setConfirm(false)}>Cancel</button>
          <button
            onClick={() => {
              const left = terms.filter((_, i) => i !== active);
              change({
                ...plan,
                active: 0,
                terms: left.length
                  ? left
                  : [{ name: "Plan 1", units: [unit()] }],
              });
              setConfirm(false);
            }}
          >
            Confirm removal
          </button>
        </div>
      ) : (
        <button className="manage" onClick={() => setConfirm(true)}>
          Remove plan
        </button>
      )}
    </section>
  );
}
