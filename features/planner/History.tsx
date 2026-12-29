import { routineHistory } from "./insights";
import { dateOf, type Entry } from "./model";

export function History({
  rows,
  today,
  select,
  selected,
}: {
  rows: Entry[];
  today: string;
  select: (date: string) => void;
  selected: string;
}) {
  const { days, streak } = routineHistory(rows, today);
  const total = days.reduce((s, d) => s + d.total, 0);
  const done = days.reduce((s, d) => s + d.done, 0);
  const label = (date: string) =>
    dateOf(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  return (
    <div className="bv-history">
      <h2>Last 30 days</h2>
      {total ? (
        <>
          <div className="bv-flex">
            <svg width="56" height="56" viewBox="0 0 40 40" aria-hidden="true">
              <circle
                cx="20"
                cy="20"
                r="16"
                stroke="var(--app-border)"
                strokeWidth="4"
                fill="none"
              />
              <circle
                cx="20"
                cy="20"
                r="16"
                stroke="var(--app-accent)"
                strokeWidth="4"
                fill="none"
                pathLength="100"
                strokeDasharray={(100 * done) / total + " 100"}
                transform="rotate(-90 20 20)"
              />
            </svg>
            <div>
              <strong>{Math.round((100 * done) / total)}% complete</strong>
              <p className="bv-caption">
                {done} of {total} routines · {streak} scheduled{" "}
                {streak === 1 ? "day" : "days"} in a row
              </p>
            </div>
          </div>
          <div className="bv-heat">
            {days.map((d) => {
              const title =
                label(d.date) +
                " · " +
                (d.total
                  ? d.done + " of " + d.total + " complete"
                  : "No routines");
              return (
                <button
                  key={d.date}
                  aria-label={title}
                  title={title}
                  aria-pressed={selected === d.date}
                  onClick={() => select(d.date)}
                  data-level={
                    !d.total
                      ? "none"
                      : d.done === d.total
                        ? "full"
                        : d.done
                          ? "partial"
                          : "empty"
                  }
                >
                  {dateOf(d.date).getDate()}
                </button>
              );
            })}
          </div>
          <p className="bv-caption">
            {label(days[0].date)} – {label(today)} · Darker days have more
            routines complete. Select a day to review.
          </p>
        </>
      ) : (
        <p className="bv-caption">
          Schedule a routine to start tracking progress.
        </p>
      )}
    </div>
  );
}
