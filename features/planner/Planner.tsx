"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import {
  IconArrowUpRight,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconLock,
  IconUsers,
  IconShoppingBag,
  IconLeaf,
  IconCalendarEvent,
  IconWallet,
} from "@tabler/icons-react";
import {
  type BudgetMonth,
  totalPlanned,
  totalSpending,
  categoryRemaining,
} from "@/lib/demo/finance";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import { WeekCalendar, RoutineWeek } from "./Week";
import { DayMoney } from "./DayMoney";
import { calendarCash } from "./cash";
import type { UpcomingPayment } from "@/lib/helpers/recurring";
import type { MonthSelection } from "@/lib/helpers/monthSelection";
import { Capture } from "./Capture";
import { changePlanner, readPlanner, addBatch } from "./actions";
import { Focus, Horizon } from "./Focus";
import { Editor } from "./Editor";
import { areas, plannerHref } from "./Frame";
import {
  type Entry,
  type Kind,
  blank,
  occurs,
  dateKey,
  dateOf,
  demoDay,
  shift,
  toggle,
  timeLabel,
  routines,
  sampleItems,
} from "./model";

const mapping: Record<string, Kind> = {
  Today: "Task",
  Tasks: "Task",
  Work: "Work",
  Calendar: "Event",
  Habits: "Habit",
  "Self-care": "Care",
  Supplements: "Supplement",
  Fitness: "Workout",
  Groceries: "Grocery",
  Meals: "Meal",
  Notebook: "Note",
  "Vision board": "Vision",
};
const pretty = (d: string, options: Intl.DateTimeFormatOptions) =>
  dateOf(d).toLocaleDateString("en-US", options);
const weekStart = (day: string) =>
  shift(day, -((dateOf(day).getDay() + 6) % 7));
function scheduled(i: Entry) {
  return !["Note", "Grocery", "Vision"].includes(i.kind);
}
let demoSession: Entry[] | undefined;
function storeDemo(rows: Entry[]) {
  demoSession = rows;
}

export function Planner({
  workspace,
  initial,
  budget,
  upcoming,
  period,
}: {
  workspace: string;
  initial: Entry[] | null;
  budget: BudgetMonth | null;
  upcoming: UpcomingPayment[] | null;
  period: MonthSelection;
}) {
  const demo = workspace === "demo";
  const params = useSearchParams();
  const requested = params.get("view") || "Today";
  const view =
    areas.some((a) => a.views.includes(requested)) || requested === "Search"
      ? requested
      : "Today";
  const [items, setItems] = useState<Entry[]>(() =>
    demo ? (demoSession ?? sampleItems()) : (initial ?? []),
  );
  const [today, setToday] = useState(demo ? demoDay : "");
  const [calendarMode, setCalendarMode] = useState("Week");
  const [selected, select] = useState("");
  const day = selected || today || "2000-01-01";
  const [draft, edit] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const [error, fail] = useState("");
  const [search, find] = useState("");
  const [filter, setFilter] = useState("All");
  const [notice, tell] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => tell(""), 3000);
    return () => clearTimeout(timeout);
  }, [notice]);
  const currency = useCurrencyFormatter();
  const prefix = demo ? "/demo" : "";
  const route = (name: string) => plannerHref(demo, name);
  const kind = mapping[view] ?? "Task";
  const notes = kind === "Note" || kind === "Vision";
  const shopping = kind === "Grocery";
  const shared = shopping || kind === "Meal";
  const health = routines.some((k) => k === kind);
  const isDay = view === "Today";
  const isSearch = view === "Search";
  const mode = notes || shopping || isSearch || view === "Focus";
  const dateTitle = pretty(day, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const week = Array.from({ length: 7 }, (_, i) => shift(weekStart(day), i));
  const dayItems = items
    .filter((i) => scheduled(i) && occurs(i, day))
    .sort((a, b) => (a.clock || "99").localeCompare(b.clock || "99"));
  const habits = dayItems.filter((i) => i.kind === "Habit");
  const cash = budget ? calendarCash(budget, upcoming, today) : [];
  const moneyDates = new Set(cash.map((r) => r.date));
  const cashMonth = period.year + "-" + String(period.month).padStart(2, "0");
  const dailyMoney =
    day.slice(0, 7) === cashMonth ? (
      <DayMoney
        rows={cash}
        day={day}
        today={today}
        base={prefix}
        unavailable={!budget || !upcoming}
        calendar={view === "Calendar"}
      />
    ) : (
      <Link
        prefetch={false}
        className="bv-card bv-section"
        href={
          prefix +
          "/money?year=" +
          day.slice(0, 4) +
          "&month=" +
          Number(day.slice(5, 7))
        }
      >
        <h2>
          <IconWallet />
          Money for {pretty(day, { month: "long", year: "numeric" })}
        </h2>
        <IconArrowUpRight size={18} />
      </Link>
    );
  const groceries = items.filter((i) => i.kind === "Grocery");
  const groceryBudget = budget?.categories.find((c) => /grocer/i.test(c.name));
  const planned = budget ? totalPlanned(budget) : 0;
  const spent = budget ? totalSpending(budget) : 0;
  const done = (i: Entry) =>
    i.checks.includes(i.kind === "Grocery" ? i.day : day);
  const finished = dayItems.filter(done).length;
  const list = isSearch
    ? items.filter((i) =>
        [i.title, i.detail, i.kind]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      )
    : shopping
      ? groceries
      : notes
        ? items.filter((i) => i.kind === kind).reverse()
        : isDay
          ? dayItems.filter((i) => i.kind !== "Habit")
          : view === "Calendar"
            ? dayItems
            : view === "Tasks"
              ? dayItems.filter((i) => i.kind === "Task" || i.kind === "Work")
              : dayItems.filter((i) => i.kind === kind);
  useEffect(() => {
    if (demo) return;
    const update = () => setToday(dateKey(new Date()));
    const timer = setTimeout(update, 0);
    const interval = setInterval(update, 30000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [demo]);
  useEffect(() => {
    if (demo || draft || busy || !initial) return;
    let current = true;
    const refresh = async () => {
      const version = revision.current;
      try {
        const rows = await readPlanner(workspace);
        if (current && version === revision.current) setItems(rows);
      } catch {
        if (current) fail("Refresh failed. Reload to see the latest changes.");
      }
    };
    window.addEventListener("focus", refresh);
    return () => {
      current = false;
      window.removeEventListener("focus", refresh);
    };
  }, [demo, initial, busy, draft, workspace]);

  function open(item: Entry) {
    fail("");
    tell("");
    edit(item);
  }
  async function save(item: Entry, remove = false) {
    if (busy) return false;
    const before = items;
    const next = { ...item, version: item.version + 1 };
    const updated = remove
      ? items.filter((i) => i.id !== item.id)
      : !item.version
        ? [...items, next]
        : items.map((i) => (i.id === item.id ? next : i));
    revision.current++;
    setBusy(true);
    fail("");
    tell("");
    setItems(updated);
    try {
      if (demo) storeDemo(updated);
      else if (!(await changePlanner(item, remove, workspace))) throw Error();
      edit(null);
      if (remove) tell("Removed " + item.title);
      else if (draft) tell("Saved " + item.title);
      return true;
    } catch {
      setItems(before);
      fail(
        "Could not save. Check your connection or reload to see other edits.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function batch(rows: Entry[]) {
    if (busy) return false;
    setBusy(true);
    fail("");
    revision.current++;
    try {
      if (!demo && !(await addBatch(rows, workspace))) throw Error();
      const updated = [
        ...items,
        ...rows.map((r) => ({ ...r, title: r.title.trim(), version: 1 })),
      ];
      if (demo) storeDemo(updated);
      setItems(updated);
      tell("Added " + rows.length + " to your planner");
      return true;
    } catch {
      fail("Could not confirm the save. Reload before trying again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function ingredient(name: string) {
    const i = blank("Grocery", day);
    if (await save({ ...i, title: name })) tell(name + " added to groceries");
  }
  if (!today)
    return (
      <div className="bv-card" role="status">
        Opening your day…
      </div>
    );
  if (!demo && !initial)
    return (
      <div className="bv-card" role="alert">
        Your planner is unavailable.{" "}
        <button onClick={() => location.reload()}>Retry</button> or{" "}
        <Link href="/budget">open Budget</Link>.
      </div>
    );
  function row(i: Entry, compact = false) {
    const complete = done(i);
    return (
      <div
        key={i.id}
        className="bv-item"
        data-kind={i.kind}
        data-done={complete}
      >
        {!isSearch && (
          <button
            className="bv-check"
            aria-label={(complete ? "Reopen " : "Complete ") + i.title}
            aria-pressed={complete}
            onClick={() => save(toggle(i, i.kind === "Grocery" ? i.day : day))}
            disabled={busy}
          >
            <span>{complete && <IconCheck size={15} stroke={3} />}</span>
          </button>
        )}
        <button className="bv-entry" onClick={() => open(i)}>
          <span>{i.title}</span>
          {isSearch ? (
            <small>
              {i.kind} · {i.day}
            </small>
          ) : !compact && !shopping ? (
            <small>
              {timeLabel(i.clock)}
              {i.cadence !== "Once" ? " · " + i.cadence : ""}
            </small>
          ) : i.detail && !compact ? (
            <small>{i.detail}</small>
          ) : null}
        </button>
        {!compact && !shopping && <span className="bv-kind">{i.kind}</span>}
        {shopping && <IconChevronRight aria-hidden size={17} />}
      </div>
    );
  }
  function add(k: Kind) {
    return (
      <button
        disabled={busy}
        className="bv-add"
        onClick={() => open(blank(k, day))}
      >
        <IconPlus size={18} />
        Add {k.toLowerCase()}
      </button>
    );
  }
  const focus = <Focus storage={"bv:focus:" + workspace} />;
  const schedule = (
    <section className="bv-card">
      <div className="bv-section">
        <h2>
          {isDay
            ? "Schedule"
            : isSearch
              ? "Search planner"
              : shopping
                ? "Shopping list"
                : view === "Meals"
                  ? "Meal plan"
                  : view === "Calendar"
                    ? dateTitle
                    : view}
        </h2>
        {view === "Tasks" || shopping ? (
          <select
            aria-label="Filter list"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {["All", "Open", "Done"].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        ) : (
          <span>
            {list.length} {list.length === 1 ? "item" : "items"}
          </span>
        )}
      </div>
      {isSearch && (
        <input
          className="bv-search"
          type="search"
          aria-label="Search planner"
          placeholder="Search by title, type or details"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
      )}
      {list
        .filter(
          (i) =>
            !(view === "Tasks" || shopping) ||
            filter === "All" ||
            done(i) === (filter === "Done"),
        )
        .map((i) => (
          <div key={i.id}>
            {row(i)}
            {view === "Meals" && i.detail && (
              <div className="bv-ingredients">
                {Array.from(
                  new Set(
                    i.detail
                      .split(/[,\n]/)
                      .map((t) => t.trim())
                      .filter(Boolean),
                  ),
                ).map((name) => {
                  const exists = groceries.some(
                    (g) =>
                      g.title.toLowerCase() === name.toLowerCase() && !done(g),
                  );
                  return (
                    <button
                      key={name}
                      disabled={busy || exists || name.length > 160}
                      onClick={() => ingredient(name)}
                    >
                      {exists ? "✓ " : "+ "}
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      {!list.length && (
        <p className="bv-empty">
          {isSearch
            ? "No matching items."
            : shopping
              ? "Your list is empty. Add an item or choose ingredients from Meals."
              : "Nothing here yet. Add a " +
                kind.toLowerCase() +
                " to get started."}
        </p>
      )}
      {!isSearch && add(kind)}
    </section>
  );
  const money = (
    <section className="bv-card">
      <Link className="bv-section" href={prefix + "/budget"}>
        <h2>
          <IconWallet /> {shared ? "Grocery budget" : "Monthly budget"}
        </h2>
        <IconArrowUpRight size={19} />
      </Link>
      {!shared && groceryBudget && (
        <Link href={route("Groceries")} className="bv-grocery-summary">
          Groceries · {currency.format(categoryRemaining(groceryBudget))} left{" "}
          <IconChevronRight size={15} />
        </Link>
      )}
      {budget && (!shared || groceryBudget) ? (
        <>
          <div className="bv-stat">
            {currency.format(
              shared && groceryBudget
                ? categoryRemaining(groceryBudget)
                : planned - spent,
            )}{" "}
            <small>remaining</small>
          </div>
          <progress
            aria-label="Plan spent"
            value={Math.min(
              Math.max(
                shared && groceryBudget
                  ? groceryBudget.plannedAmount -
                      categoryRemaining(groceryBudget)
                  : spent,
                0,
              ),
              shared && groceryBudget ? groceryBudget.plannedAmount : planned,
            )}
            max={
              (shared && groceryBudget
                ? groceryBudget.plannedAmount
                : planned) || 1
            }
          />
          <div className="bv-caption">
            {budget.month} ·{" "}
            {currency.format(
              shared && groceryBudget ? groceryBudget.plannedAmount : planned,
            )}{" "}
            planned
          </div>
        </>
      ) : (
        <p className="bv-empty">
          {budget
            ? "Set up a Groceries category in Budget."
            : "Open Budget to check your balance."}
        </p>
      )}
      <Link
        className="bv-add"
        href={
          prefix +
          "/budget?" +
          ((budget && !budget.categories.length) || (shared && !groceryBudget)
            ? "add=category"
            : "add=purchase" + (shared ? "&from=groceries" : ""))
        }
      >
        <IconPlus size={18} />
        {(budget && !budget.categories.length) || (shared && !groceryBudget)
          ? "Add category"
          : "Record purchase"}
      </Link>
    </section>
  );
  const habitsCard = (
    <section className="bv-card">
      <Link className="bv-section" href={route("Habits")}>
        <h2>
          <IconLeaf /> Daily habits
        </h2>
        <span>
          {habits.filter(done).length} / {habits.length}{" "}
          <IconChevronRight size={16} />
        </span>
      </Link>
      {habits.map((i) => row(i, true))}
      {!habits.length && add("Habit")}
    </section>
  );
  return (
    <div className="bv-plan">
      <div className="bv-heading">
        <div>
          <h1>
            {isDay
              ? day === today
                ? "Today"
                : pretty(day, { weekday: "long" })
              : view}
          </h1>
          <p>
            {mode
              ? shared
                ? "Shared with your household"
                : isSearch
                  ? "Across your planner"
                  : "Your private space"
              : dateTitle}
          </p>
        </div>
        {isDay && (
          <div className="bv-progress">
            <div
              style={{
                background:
                  "conic-gradient(var(--app-accent) " +
                  (finished / (dayItems.length || 1)) * 360 +
                  "deg,var(--app-border) 0)",
              }}
            >
              <IconCheck size={19} />
            </div>
            {finished} of {dayItems.length} done
          </div>
        )}
        {!isSearch && view !== "Focus" && (
          <button className="bv-btn" onClick={() => open(blank(kind, day))}>
            <IconPlus size={18} />
            {isDay ? "Add item" : "Add " + kind.toLowerCase()}
          </button>
        )}
      </div>
      {error && !draft && <p role="alert">{error}</p>}
      {notice && (
        <div className="bv-notice" role="status">
          {notice}
          <button onClick={() => tell("")}>Dismiss</button>
        </div>
      )}
      {!mode && (
        <div className="bv-week">
          <button
            aria-label="Previous week"
            onClick={() => select(shift(day, -7))}
          >
            <IconChevronLeft />
          </button>
          {week.map((d) => (
            <button
              aria-pressed={d === day}
              key={d}
              data-today={d === today}
              onClick={() => select(d)}
            >
              <small>{pretty(d, { weekday: "short" })}</small>
              {dateOf(d).getDate()}
              <i>
                {moneyDates.has(d) ||
                items.some((i) => scheduled(i) && occurs(i, d))
                  ? "•"
                  : ""}
              </i>
            </button>
          ))}
          <button aria-label="Next week" onClick={() => select(shift(day, 7))}>
            <IconChevronRight />
          </button>
        </div>
      )}
      {!mode && day !== today && (
        <button className="bv-return" onClick={() => select("")}>
          Back to today
        </button>
      )}
      {notes ? (
        <div className="bv-paper">
          {list.map((i, index) => (
            <button className="bv-card" key={i.id} onClick={() => open(i)}>
              {kind === "Vision" && (
                <div className={"bv-scene tone" + (index % 3)}>
                  <Horizon progress={(index % 3) * 0.35} />
                </div>
              )}
              <h2>{i.title}</h2>
              <p>{i.detail}</p>
              <small>
                {pretty(i.day, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </small>
            </button>
          ))}
          <button
            className="bv-card bv-new"
            onClick={() => open(blank(kind, day))}
          >
            <IconPlus /> New {kind.toLowerCase()}
          </button>
        </div>
      ) : (
        <div className="bv-grid">
          <div className="bv-stack">
            {health && (
              <RoutineWeek
                week={week}
                day={day}
                entries={items.filter((i) => i.kind === kind)}
                select={select}
                open={open}
                save={save}
                busy={busy}
              />
            )}
            {view === "Calendar" ? (
              <div className="bv-card">
                <div className="bv-period">
                  <h2>{pretty(day, { month: "long", year: "numeric" })}</h2>
                  <div className="bv-switch">
                    {["Week", "Month"].map((mode) => (
                      <button
                        key={mode}
                        aria-pressed={calendarMode === mode}
                        onClick={() => setCalendarMode(mode)}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
                {calendarMode === "Week" ? (
                  <WeekCalendar
                    week={week}
                    day={day}
                    entries={items.filter(scheduled)}
                    cash={cash}
                    select={select}
                    open={open}
                  />
                ) : (
                  <div className="bv-calendar">
                    <div className="bv-section">
                      <button
                        aria-label="Previous month"
                        onClick={() =>
                          select(shift(day, 0 - dateOf(day).getDate()))
                        }
                      >
                        <IconChevronLeft />
                      </button>
                      <button onClick={() => select("")}>Today</button>
                      <button
                        aria-label="Next month"
                        onClick={() =>
                          select(
                            shift(day.slice(0, 8) + "01", 32).slice(0, 8) +
                              "01",
                          )
                        }
                      >
                        <IconChevronRight />
                      </button>
                    </div>
                    <div>
                      {week.map((d) => (
                        <small key={d}>{pretty(d, { weekday: "short" })}</small>
                      ))}
                      {Array.from({ length: 42 }, (_, n) =>
                        shift(weekStart(day.slice(0, 8) + "01"), n),
                      ).map((d) => (
                        <button
                          key={d}
                          aria-pressed={d === day}
                          data-muted={d.slice(0, 7) !== day.slice(0, 7)}
                          onClick={() => select(d)}
                        >
                          {dateOf(d).getDate()}
                          {(moneyDates.has(d) ||
                            items.some(
                              (i) => scheduled(i) && occurs(i, d),
                            )) && <i />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : view === "Focus" ? (
              focus
            ) : (
              schedule
            )}
            {isDay && dailyMoney}
            {isDay && (
              <Link className="bv-card bv-section" href={route("Groceries")}>
                <h2>
                  <IconShoppingBag /> Groceries
                </h2>
                <span>
                  {groceries.filter((i) => !done(i)).length} left{" "}
                  <IconChevronRight size={18} />
                </span>
              </Link>
            )}
          </div>
          <div className="bv-stack">
            {view === "Calendar" ? (
              <>
                {dailyMoney}
                {schedule}
              </>
            ) : shared ? (
              <>
                {money}
                <Link
                  href={route(shopping ? "Meals" : "Groceries")}
                  className="bv-card bv-section"
                >
                  <h2>{shopping ? "Plan a meal" : "Shopping list"}</h2>
                  <IconArrowUpRight />
                </Link>
              </>
            ) : isSearch || view === "Focus" ? (
              <div className="bv-card">
                <h2>
                  <IconCalendarEvent /> {dateTitle}
                </h2>
                {dayItems.map((i) => row(i, true))}
              </div>
            ) : (
              <>
                {focus}
                {health ? (
                  <div className="bv-card">
                    <h2>This week</h2>
                    {week.map((d) => {
                      const rows = items.filter(
                        (i) => i.kind === kind && occurs(i, d),
                      );
                      return (
                        <button
                          key={d}
                          className="bv-section bv-day"
                          onClick={() => select(d)}
                        >
                          {pretty(d, { weekday: "long" })}
                          <span>
                            {rows.filter((i) => i.checks.includes(d)).length} /{" "}
                            {rows.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    {habitsCard}
                    {money}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
      <footer className="bv-caption">
        {shared ? (
          <>
            <IconUsers size={15} /> Shared meals and groceries
          </>
        ) : (
          <>
            <IconLock size={15} /> Personal entries stay private. Meals and
            groceries are shared.
          </>
        )}
        {demo && " · Sample data resets on reload"}
      </footer>
      <Capture today={today} commit={batch} busy={busy} error={error} />
      {draft && (
        <Editor
          entry={draft}
          busy={busy}
          close={() => !busy && edit(null)}
          save={save}
          error={error}
        />
      )}
    </div>
  );
}
