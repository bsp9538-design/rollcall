import { localRelay } from "./Install";
import { useState } from "react";
import { CalendarDays } from "lucide-react";
import type { Course } from "./data";

const day = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export default function Timeline({ courses }: { courses: Course[] }) {
  const [status, setStatus] = useState("all");
  const entries = courses
    .flatMap((c) =>
      (c.history ?? []).map((record) => ({
        ...record,
        name: c.name,
        code: c.code,
      })),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const rows = entries.filter((r) => status === "all" || r.status === status);
  return (
    <section>
      <div className="tabs mb-4">
        {["all", "present", "absent"].map((s) => (
          <button
            key={s}
            className="capitalize"
            aria-pressed={status === s}
            onClick={() => setStatus(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {courses.some((c) => c.history === null) && (
        <p className="notice">
          Some subjects have no history in the current data.
        </p>
      )}
      {!rows.length && (
        <div className="panel text-center text-sm py-8">
          <CalendarDays className="mx-auto mb-3" size={26} />
          {entries.length
            ? "No matching classes."
            : localRelay
              ? "Refresh from AUB to load your daily class history."
              : "Import your class history from a backup."}
        </div>
      )}
      {rows.map((r, i) => (
        <div key={i}>
          {r.date !== rows[i - 1]?.date && (
            <h3 className="day">
              {day.format(new Date(r.date + "T00:00:00Z"))}
            </h3>
          )}
          <div className="record">
            <div className="min-w-0">
              <p className="code">{r.code}</p>
              <h4 className="font-bold break-words">{r.name}</h4>
              <div className="muted text-xs">
                {[r.slot, r.time].filter(Boolean).join(" · ")}
              </div>
            </div>
            <span
              className={
                "badge capitalize " +
                (r.status === "absent"
                  ? "low"
                  : r.status === "present"
                    ? ""
                    : "neutral")
              }
            >
              {r.status}
              {r.od ? " · OD" : ""}
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}
