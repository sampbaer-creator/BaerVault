"use client";
import { Fragment, useEffect, useRef } from "react";
import type { CashRow } from "./cash";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import { IconCheck } from "@tabler/icons-react";
import { blank, dateOf, occurs, timeLabel, toggle, type Entry } from "./model";

type WeekProps = {
  week: string[];
  day: string;
  entries: Entry[];
  select: (date: string) => void;
  open: (item: Entry) => void;
};
const weekday = (d: string) =>
  dateOf(d).toLocaleDateString("en-US", { weekday: "short" });
const full = (d: string) =>
  dateOf(d).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

export function WeekCalendar({
  week,
  day,
  entries,
  select,
  open,
  cash,
}: WeekProps & { cash: CashRow[] }) {
  const currency = useCurrencyFormatter();
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = viewport.current;
    const selected = grid?.querySelector<HTMLElement>(
      '.bv-hours > button[aria-pressed="true"]',
    );
    if (!grid || !selected) return;
    const align = () => {
      const x =
        selected.getBoundingClientRect().left -
        grid.getBoundingClientRect().left;
      grid.scrollLeft +=
        x + selected.clientWidth / 2 - (grid.clientWidth + 54) / 2;
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [day]);
  const columns = week.map((date) =>
    entries
      .filter((item) => occurs(item, date))
      .sort((a, b) => a.clock.localeCompare(b.clock)),
  );
  const times = new Set([
    "",
    ...Array.from({ length: 14 }, (_, i) => String(i + 7).padStart(2, "0")),
  ]);
  for (const column of columns)
    for (const entry of column) times.add(entry.clock.slice(0, 2));
  return (
    <div
      ref={viewport}
      className="bv-timetable"
      role="region"
      aria-label="Weekly calendar"
      tabIndex={0}
    >
      <div className="bv-hours">
        <span />
        {week.map((d) => (
          <button key={d} aria-pressed={d === day} onClick={() => select(d)}>
            {weekday(d)} {dateOf(d).getDate()}
          </button>
        ))}
        {cash.some((r) => week.includes(r.date)) && (
          <>
            <small>Money</small>
            {week.map((d) => (
              <div key={d} data-selected={day === d}>
                {cash
                  .filter((r) => r.date === d)
                  .map((r) => (
                    <button
                      key={r.id}
                      className="bv-calendar-money"
                      onClick={() => select(d)}
                      aria-label={r.name + ", " + r.label + ", " + full(d)}
                    >
                      <small>
                        {r.type === "income" ? "+" : ""}
                        {currency.format(r.amount)}
                      </small>
                      {r.name}
                    </button>
                  ))}
              </div>
            ))}
          </>
        )}
        {Array.from(times)
          .sort()
          .map((hour) => {
            const clock = hour ? hour + ":00" : "";
            return (
              <Fragment key={hour}>
                <small>
                  {hour ? timeLabel(clock).replace(":00", "") : "Anytime"}
                </small>
                {columns.map((col, n) => {
                  const d = week[n];
                  const rows = col.filter(
                    (item) => item.clock.slice(0, 2) === hour,
                  );
                  return (
                    <div key={d} data-selected={day === d}>
                      {rows.length ? (
                        rows.map((item) => (
                          <button
                            key={item.id}
                            data-kind={item.kind}
                            data-complete={item.checks.includes(d)}
                            onClick={() => {
                              select(d);
                              open(item);
                            }}
                          >
                            {item.clock && (
                              <small>{timeLabel(item.clock)}</small>
                            )}
                            {item.title}
                          </button>
                        ))
                      ) : (
                        <button
                          className="bv-slot"
                          aria-label={"Schedule " + d + " " + timeLabel(clock)}
                          onClick={() => {
                            select(d);
                            open({ ...blank("Event", d), clock });
                          }}
                        >
                          +
                        </button>
                      )}
                    </div>
                  );
                })}
              </Fragment>
            );
          })}
      </div>
    </div>
  );
}
export function RoutineWeek({
  week,
  day,
  entries,
  select,
  open,
  busy,
  save,
}: WeekProps & { busy: boolean; save: (item: Entry) => void }) {
  const visible = entries.filter((item) => week.some((d) => occurs(item, d)));
  if (!visible.length) return null;
  return (
    <section className="bv-card">
      <h2>Weekly progress</h2>
      <div className="bv-checks">
        <div aria-hidden="true" />
        {week.map((d) => (
          <button
            key={d}
            onClick={() => select(d)}
            aria-pressed={day === d}
            aria-label={full(d)}
          >
            {weekday(d).slice(0, 1)}
          </button>
        ))}
        {visible.map((item) => (
          <Fragment key={item.id}>
            <button className="bv-routine" onClick={() => open(item)}>
              {item.title}
            </button>
            {week.map((d) => {
              const done = item.checks.includes(d),
                due = occurs(item, d);
              return (
                <button
                  key={d}
                  className="bv-dot"
                  disabled={!due || busy}
                  aria-pressed={done}
                  data-due={due}
                  aria-label={
                    item.title + ", " + full(d) + (due ? "" : ", unscheduled")
                  }
                  onClick={() => save(toggle(item, d))}
                >
                  <span>{done && <IconCheck size={15} stroke={3} />}</span>
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
    </section>
  );
}
