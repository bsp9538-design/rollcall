import { localRelay } from "./Install";
import { CalendarDays, MapPin, Clock3 } from "lucide-react";
import { days, today, type Lesson } from "./schedule";
import { Orbit } from "./Orbit";
type Props = { day: number; schedule?: Lesson[] | null };
export function ScheduleHero({ day, schedule }: Props) {
  const list = schedule?.filter((l) => l.day === day) ?? [];
  return (
    <section className="hero timetable-hero">
      <Orbit />
      <div className="relative">
        <p className="text-sm font-bold">
          {day === today() ? "Today · IST" : "Weekly timetable"}
        </p>
        <h1>{days[day]}</h1>
        <span className="goal w-fit">
          <CalendarDays size={14} />
          {schedule
            ? list.length + (list.length === 1 ? " class" : " classes")
            : "No timetable"}
        </span>
      </div>
    </section>
  );
}
export function Timetable({
  day,
  schedule,
  select,
  refresh,
  stale,
}: Props & {
  select: (d: number) => void;
  refresh: () => void;
  stale: boolean;
}) {
  const list = schedule?.filter((l) => l.day === day) ?? [];
  return (
    <section aria-label="Weekly timetable">
      <div className="week">
        {days.map((name, i) => (
          <button
            key={name}
            aria-label={name}
            aria-pressed={day === i}
            aria-current={today() === i ? "date" : undefined}
            onClick={() => select(i)}
          >
            {name.slice(0, 3)}
          </button>
        ))}
      </div>
      {stale && (
        <p className="notice">
          Timetable refresh failed. Showing your last saved schedule.
        </p>
      )}
      {!schedule ? (
        <div className="panel text-sm">
          <p>
            {schedule === null
              ? "AUB didn’t return your timetable."
              : localRelay
                ? "Refresh from AUB to load your class times and rooms."
                : "Restore a backup to see your class times and rooms."}
          </p>
          <button onClick={refresh} className="primary">
            {localRelay ? "Refresh from AUB" : "Open settings"}
          </button>
        </div>
      ) : !list.length ? (
        <p className="notice">No classes scheduled for {days[day]}.</p>
      ) : (
        list.map((lesson, i) => (
          <article key={i} className="panel lesson mb-3">
            <div className="flex gap-2 items-center text-sm font-bold text-[#a5e5d7]">
              <Clock3 size={16} />
              {lesson.time || "Time pending"}
            </div>
            <h2 className="text-lg font-bold mt-2 break-words">
              {lesson.name}
            </h2>
            <p className="code mt-1">
              {[lesson.code, lesson.slot].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-3 flex gap-1.5 items-center text-sm">
              <MapPin size={16} />
              {lesson.room
                ? /^room\b/i.test(lesson.room)
                  ? lesson.room
                  : "Room " + lesson.room
                : "Room unassigned"}
            </p>
          </article>
        ))
      )}
    </section>
  );
}
