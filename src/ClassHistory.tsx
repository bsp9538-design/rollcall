import type { ClassRecord } from "./data";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useState } from "react";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export default function ClassHistory({
  records,
}: {
  records: ClassRecord[] | null;
}) {
  const [filter, setFilter] = useState("all");
  const rows = records?.filter((r) => filter === "all" || filter === r.status);
  return (
    <details className="group mt-4 border-t border-white/10 pt-3 text-xs">
      <summary className="flex gap-2 items-center cursor-pointer text-stone-300 list-none">
        <CalendarDays size={16} />
        Class history{" "}
        {records && <span className="text-stone-400">{records.length}</span>}
        <ChevronDown size={16} className="ml-auto group-open:rotate-180" />
      </summary>
      {!records ? (
        <p className="mt-3 text-stone-400">
          No report was available for this subject.
        </p>
      ) : !records.length ? (
        <p className="mt-3 text-stone-400">No classes recorded yet.</p>
      ) : (
        <>
          <div className="tabs my-3">
            {["all", "present", "absent"].map((f) => (
              <button
                className="capitalize"
                key={f}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
          <ul className="max-h-72 overflow-y-auto divide-y divide-white/10">
            {rows?.map((r, i) => (
              <li
                key={i}
                className="flex items-center justify-between py-3 gap-2"
              >
                <div>
                  <time dateTime={r.date}>
                    {dateLabel.format(new Date(r.date + "T00:00:00Z"))}
                  </time>
                  <div className="mt-1 text-stone-400">
                    {[r.slot, r.time].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <span
                  className={
                    "capitalize " +
                    (r.status === "present"
                      ? "text-emerald-300"
                      : r.status === "absent"
                        ? "text-orange-300"
                        : "text-stone-400")
                  }
                >
                  {r.status}
                  {r.od ? " · OD" : ""}
                </span>
              </li>
            ))}
          </ul>
          {!rows?.length && (
            <p className="text-stone-400">No matching classes.</p>
          )}
        </>
      )}
    </details>
  );
}
