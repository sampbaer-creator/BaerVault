"use client";
import Link from "next/link";
import { WorkspaceLink } from "@/components/ui/WorkspaceLink";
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
import {
  usePreferences,
  useCurrencyFormatter,
} from "@/components/preferences/PreferencesProvider";
import { History } from "./History";
import { WeekCalendar, RoutineWeek } from "./Week";
import { DayMoney } from "./DayMoney";
import { useDemoSchedule } from "./Schedule";
import type { Commitment } from "./schedule-model";
import { calendarCash } from "./cash";
import type { UpcomingPayment } from "@/lib/helpers/recurring";
import type { MonthSelection } from "@/lib/helpers/monthSelection";
import { getDemoItems, storeDemoItems } from "./demoSession";
import { changePlanner, readPlanner, addBatch } from "./actions";
import { Focus, Horizon } from "./Focus";
import { useOfflinePlanner } from "./OfflineProvider";
import { applyPending, type PendingEdit } from "./offline-model";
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
  recordReading,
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
const weekStart = (day: string, sunday: boolean) =>
  shift(day, -((dateOf(day).getDay() + (sunday ? 0 : 6)) % 7));
function scheduled(i: Entry) {
  return !["Note", "Grocery", "Vision"].includes(i.kind);
}
export function Planner({
  workspace,
  initial,
  budget,
  upcoming,
  period,
  commitments = null,
}: {
  workspace: string;
  initial: Entry[] | null;
  budget: BudgetMonth | null;
  upcoming: UpcomingPayment[] | null;
  period: MonthSelection;
  commitments?: Commitment[] | null;
}) {
  const demo = workspace === "demo";
  const demoSchedule = useDemoSchedule();
  const params = useSearchParams();
  const { preferences } = usePreferences();
  const requested = params.get("view") || preferences.defaultDay;
  const view =
    areas.some((a) => a.views.includes(requested)) || requested === "Search"
      ? requested
      : "Today";
  const offline = useOfflinePlanner();
  const [baseItems, setItems] = useState<Entry[]>(() =>
    demo ? getDemoItems() : (initial ?? []),
  );
  const allItems = offline.queue.length
    ? applyPending(baseItems, offline.queue)
    : baseItems;
  const items = allItems.filter((i) => !i.metadata?.archived);
  const archived = allItems.filter((i) => i.metadata?.archived);
  const [today, setToday] = useState(demo ? demoDay : "");
  const [calendarMode, setCalendarMode] = useState("Week");
  const [selected, select] = useState("");
  const day = selected || today || "2000-01-01";
  const [draft, edit] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const [error, fail] = useState("");
  const [search, find] = useState("");
  const [noteQuery, setNoteQuery] = useState("");
  const [noteLabel, setNoteLabel] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [filter, setFilter] = useState("All");
  const [notice, tell] = useState("");
  const [showArchive, setShowArchive] = useState(false);
  const [taskScope, setTaskScope] = useState("Today");
  const [reading, setReading] = useState<{
    item: Entry;
    value: string;
    day: string;
  } | null>(null);
  const [copyConfirm, setCopyConfirm] = useState(false);
  const [undoItem, setUndoItem] = useState<Entry | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => {
      tell("");
      setUndoItem(null);
    }, 6000);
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
  const week = Array.from({ length: 7 }, (_, i) =>
    shift(weekStart(day, preferences.weekStart === "sunday"), i),
  );
  const dayItems = items
    .filter((i) => scheduled(i) && occurs(i, day))
    .sort((a, b) => (a.clock || "99").localeCompare(b.clock || "99"));
  const overdue = items.filter(
    (i) =>
      ["Task", "Work"].includes(i.kind) &&
      i.cadence === "Once" &&
      i.day < day &&
      !i.checks.includes(i.day),
  );
  const taskRows = items.filter((i) => ["Task", "Work"].includes(i.kind));
  const habits = dayItems.filter((i) => i.kind === "Habit");
  const cash = budget
    ? calendarCash(
        budget,
        upcoming,
        today,
        (demo ? demoSchedule : commitments) ?? [],
      )
    : [];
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
    i.checks.includes(
      i.kind === "Grocery" || i.cadence === "Once" ? i.day : day,
    );
  const finished = dayItems.filter(done).length;
  const noteItems = items.filter((i) => i.kind === kind).reverse();
  const noteRank = (item: Entry) =>
    item.metadata?.boardOrder ??
    noteItems.findIndex((i) => i.id === item.id) * 1024;
  const orderedNotes = [...noteItems].sort(
    (a, b) =>
      Number(!!b.metadata?.pinned) - Number(!!a.metadata?.pinned) ||
      noteRank(a) - noteRank(b) ||
      a.id.localeCompare(b.id),
  );
  const displayedNotes = orderedNotes.filter(
    (i) =>
      (!noteLabel || i.metadata?.label === noteLabel) &&
      [i.title, i.detail, i.metadata?.label]
        .join(" ")
        .toLowerCase()
        .includes(noteQuery.trim().toLowerCase()),
  );
  const list =
    showArchive && isSearch
      ? archived
      : isSearch
        ? items.filter((i) =>
            [i.title, i.detail, i.kind]
              .join(" ")
              .toLowerCase()
              .includes(search.trim().toLowerCase()),
          )
        : shopping
          ? groceries
          : notes
            ? displayedNotes
            : isDay
              ? dayItems.filter((i) => i.kind !== "Habit")
              : view === "Calendar"
                ? dayItems
                : view === "Tasks"
                  ? taskScope === "All"
                    ? taskRows
                    : taskScope === "Upcoming"
                      ? taskRows.filter((i) => i.day > day)
                      : taskScope === "Overdue"
                        ? overdue
                        : [
                            ...overdue,
                            ...dayItems.filter(
                              (i) => i.kind === "Task" || i.kind === "Work",
                            ),
                          ]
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
    if (
      draft ||
      busy ||
      (!demo && !initial) ||
      offline.queue.length ||
      !offline.online
    )
      return;
    let current = true;
    const refresh = async () => {
      const version = revision.current;
      try {
        const rows = demo ? getDemoItems() : await readPlanner(workspace);
        if (current && version === revision.current) setItems(rows);
      } catch {
        if (current) fail("Refresh failed. Reload to see the latest changes.");
      }
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    const heartbeat = window.setInterval(() => {
      if (!demo && document.visibilityState === "visible" && navigator.onLine)
        void refresh();
    }, 30000);
    window.addEventListener("baervault:assistant-saved", refresh);
    return () => {
      current = false;
      window.clearInterval(heartbeat);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("baervault:assistant-saved", refresh);
    };
  }, [
    demo,
    initial,
    busy,
    draft,
    workspace,
    offline.queue.length,
    offline.online,
  ]);

  useEffect(() => {
    const synced = (event: Event) =>
      setItems((items) =>
        applyPending(items, [(event as CustomEvent<PendingEdit>).detail]),
      );
    const discarded = () => {
      revision.current++;
      setItems(demo ? getDemoItems() : (initial ?? []));
      if (!demo && navigator.onLine)
        void readPlanner(workspace)
          .then(setItems)
          .catch(() => fail("Reload to refresh your planner."));
    };
    window.addEventListener("baervault:planner-synced", synced);
    window.addEventListener("baervault:planner-discarded", discarded);
    return () => {
      window.removeEventListener("baervault:planner-synced", synced);
      window.removeEventListener("baervault:planner-discarded", discarded);
    };
  }, [demo, initial, workspace]);
  const notified = useRef(new Set<string>());
  useEffect(() => {
    if (demo) return;
    const check = () => {
      const now = new Date(),
        key = dateKey(now),
        clock = now.toTimeString().slice(0, 5);
      const due = allItems.filter(
        (i) =>
          i.metadata?.reminder &&
          i.clock &&
          occurs(i, key) &&
          !i.checks.includes(key) &&
          i.clock <= clock &&
          !notified.current.has(i.id + key),
      );
      if (due.length) {
        due.forEach((i) => notified.current.add(i.id + key));
        tell(
          "Reminder: " +
            due
              .map((i) => i.title)
              .slice(0, 4)
              .join(", "),
        );
      }
    };
    const timer = setInterval(check, 30000),
      first = setTimeout(check, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [allItems, demo]);
  function exportPlanner() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            version: 1,
            exportedAt: new Date().toISOString(),
            entries: allItems,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "baervault-planner.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function open(item: Entry) {
    fail("");
    tell("");
    edit(item);
  }
  async function save(item: Entry, remove = false, undoGrocery?: Entry) {
    if (busy) return false;
    setUndoItem(null);
    if (!navigator.onLine || offline.queue.length) {
      if (!offline.enqueue([{ entry: item, remove }])) {
        fail("Offline queue is full. Reconnect to sync.");
        return false;
      }
      revision.current++;
      edit(null);
      tell("Queued " + item.title + " · not synced yet");
      return true;
    }
    const before = baseItems;
    const next = {
      ...item,
      version: item.version + 1,
      metadata: remove ? { ...item.metadata, archived: true } : item.metadata,
    };
    const updated = !item.version
      ? [...allItems, next]
      : allItems.map((i) => (i.id === item.id ? next : i));
    revision.current++;
    setBusy(true);
    fail("");
    tell("");
    setItems(updated);
    try {
      if (demo) storeDemoItems(updated);
      else if (!(await changePlanner(item, remove, workspace))) throw Error();
      edit(null);
      if (remove) {
        setUndoItem(next);
        tell("Archived " + item.title);
      } else if (undoGrocery) {
        setUndoItem({ ...undoGrocery, version: next.version });
        tell("Picked up " + next.title);
      } else if (draft) tell("Saved " + item.title);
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
  function moveNote(item: Entry, delta: number) {
    const group = orderedNotes.filter(
      (i) => !!i.metadata?.pinned === !!item.metadata?.pinned,
    );
    const n = group.findIndex((i) => i.id === item.id),
      target = group[n + delta];
    if (!target) return;
    const other = group[n + 2 * delta];
    const order = other
      ? (noteRank(target) + noteRank(other)) / 2
      : noteRank(target) + delta * 1024;
    void save({ ...item, metadata: { ...item.metadata, boardOrder: order } });
  }
  async function ingredient(name: string) {
    const i = blank("Grocery", day);
    if (
      (await save({ ...i, title: name })) &&
      navigator.onLine &&
      !offline.queue.length
    )
      tell(name + " added to groceries");
  }
  async function addWeekGroceries() {
    const existing = new Set(
      groceries
        .filter((i) => !done(i))
        .map((i) => i.title.trim().toLowerCase()),
    );
    const unique = new Map<string, string>();
    for (const meal of items.filter(
      (i) => i.kind === "Meal" && week.some((d) => occurs(i, d)),
    ))
      for (const raw of meal.detail.split(/[,\n]/)) {
        const name = raw.trim();
        const key = name.toLowerCase();
        if (
          name &&
          name.length <= 160 &&
          !existing.has(key) &&
          !unique.has(key)
        )
          unique.set(key, name);
      }
    const entries = [...unique.values()]
      .slice(0, 12)
      .map((title) => ({ ...blank("Grocery", day), title }));
    if (!entries.length) {
      tell("All ingredients are already on your list");
      return;
    }
    if (!navigator.onLine || offline.queue.length) {
      if (
        !offline.enqueue(entries.map((entry) => ({ entry, remove: false })))
      ) {
        fail("Offline queue is full. Reconnect to sync.");
        return;
      }
      tell(entries.length + " ingredients queued");
      return;
    }
    setBusy(true);
    try {
      if (!demo && !(await addBatch(entries, workspace))) throw Error();
      const next = [...allItems, ...entries.map((i) => ({ ...i, version: 1 }))];
      setItems(next);
      if (demo) storeDemoItems(next);
      tell(entries.length + " ingredients added");
    } catch {
      fail("Could not add the ingredients. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  async function copyMeals() {
    const targets: Entry[] = [];
    const mealItems = items.filter((i) => i.kind === "Meal");
    for (const d of week) {
      const next = shift(d, 7);
      for (const meal of mealItems.filter((i) => occurs(i, d))) {
        const same = (i: Entry) =>
          i.title.trim().toLowerCase() === meal.title.trim().toLowerCase() &&
          (i.metadata?.mealSlot ?? "Dinner") ===
            (meal.metadata?.mealSlot ?? "Dinner");
        if (
          mealItems.some((i) => occurs(i, next) && same(i)) ||
          targets.some((i) => i.day === next && same(i))
        )
          continue;
        targets.push({
          ...blank("Meal", next),
          title: meal.title,
          detail: meal.detail,
          clock: meal.clock,
          metadata: {
            mealSlot: meal.metadata?.mealSlot,
            quantity: meal.metadata?.quantity,
          },
        });
      }
    }
    setCopyConfirm(false);
    const entries = targets.slice(0, 12);
    if (!entries.length) {
      tell("Next week already has these meals.");
      return;
    }
    if (!navigator.onLine || offline.queue.length) {
      if (
        !offline.enqueue(entries.map((entry) => ({ entry, remove: false })))
      ) {
        fail("Offline queue is full.");
        return;
      }
      tell(
        entries.length +
          " meals queued" +
          (targets.length > 12 ? ". Copy again for the remaining meals." : ""),
      );
      return;
    }
    setBusy(true);
    revision.current++;
    try {
      if (!demo && !(await addBatch(entries, workspace))) throw Error();
      const next = [...allItems, ...entries.map((i) => ({ ...i, version: 1 }))];
      setItems(next);
      if (demo) storeDemoItems(next);
      tell(
        entries.length +
          " meals copied to next week" +
          (targets.length > 12 ? ". Copy again for the remaining meals." : ""),
      );
    } catch {
      fail("Could not copy meals. Refresh and retry.");
    } finally {
      setBusy(false);
    }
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
            onClick={() =>
              save(
                toggle(
                  i,
                  i.kind === "Grocery" || i.cadence === "Once" ? i.day : day,
                ),
                false,
                i.kind === "Grocery" && !complete ? i : undefined,
              )
            }
            disabled={busy}
          >
            <span>{complete && <IconCheck size={15} stroke={3} />}</span>
          </button>
        )}
        <button className="bv-entry" onClick={() => open(i)}>
          <span>{i.title}</span>
          {i.metadata?.priority === "High" && (
            <small className="bv-priority">High priority</small>
          )}
          {i.metadata?.quantity && <small>{i.metadata.quantity}</small>}
          {i.metadata?.target && <small>{i.metadata.target}</small>}
          {i.metadata?.checklist?.length ? (
            <small>
              {i.metadata.checklist.filter((t) => t.done).length}/
              {i.metadata.checklist.length} steps
            </small>
          ) : null}
          {i.cadence === "Once" &&
            i.day < day &&
            !complete &&
            ["Task", "Work"].includes(i.kind) && (
              <small className="bv-priority">Overdue · {i.day}</small>
            )}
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
        {i.metadata?.measure && occurs(i, day) && (
          <button
            className="bv-reading"
            disabled={busy}
            aria-label={"Log progress for " + i.title}
            onClick={() =>
              setReading({
                item: i,
                day,
                value: String(i.metadata?.readings?.[day] ?? 0),
              })
            }
          >
            {i.metadata.readings?.[day] ?? 0}/{i.metadata.measure.goal}{" "}
            {i.metadata.measure.unit}
          </button>
        )}
        {!compact && !shopping && <span className="bv-kind">{i.kind}</span>}
        {shopping && <IconChevronRight aria-hidden size={17} />}
        {i.metadata?.archived && (
          <button
            className="bv-add"
            disabled={busy}
            onClick={() =>
              void save({ ...i, metadata: { ...i.metadata, archived: false } })
            }
          >
            Restore
          </button>
        )}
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
        {isDay ? (
          <button
            className="bv-disclosure"
            aria-expanded={!collapsed}
            aria-controls="day-list"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? "Show" : "Hide"} · {list.length}
          </button>
        ) : view === "Tasks" || shopping ? (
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
      {view === "Tasks" && (
        <div className="bv-switch bv-task-scopes">
          {["Today", "Overdue", "Upcoming", "All"].map((scope) => (
            <button
              key={scope}
              aria-pressed={taskScope === scope}
              onClick={() => setTaskScope(scope)}
            >
              {scope}
            </button>
          ))}
        </div>
      )}
      {isSearch && (
        <div className="bv-flex bv-data-actions">
          <button className="bv-add" onClick={() => setShowArchive((v) => !v)}>
            {showArchive
              ? "Active entries"
              : "Archive (" + archived.length + ")"}
          </button>
          <button className="bv-add" onClick={exportPlanner}>
            Export planner
          </button>
        </div>
      )}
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
      {shopping && list.length > 0 && (
        <div className="bv-shopping-progress">
          <span>
            {list.filter(done).length} of {list.length} picked up
          </span>
          <progress
            aria-label="Shopping progress"
            value={list.filter(done).length}
            max={list.length}
          />
        </div>
      )}
      <div
        id={isDay ? "day-list" : undefined}
        hidden={isDay && collapsed}
        className="bv-reveal"
        key={view + day}
      >
        {list
          .filter(
            (i) =>
              !isSearch ||
              [i.title, i.detail, i.kind]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase()),
          )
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
                <details className="bv-meal">
                  <summary>Ingredients</summary>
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
                          g.title.toLowerCase() === name.toLowerCase() &&
                          !done(g),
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
                </details>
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
      </div>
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
        <WorkspaceLink href={route("Groceries")} className="bv-grocery-summary">
          Groceries · {currency.format(categoryRemaining(groceryBudget))} left{" "}
          <IconChevronRight size={15} />
        </WorkspaceLink>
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
      <WorkspaceLink className="bv-section" href={route("Habits")}>
        <h2>
          <IconLeaf /> Daily habits
        </h2>
        <span>
          {habits.filter(done).length} / {habits.length}{" "}
          <IconChevronRight size={16} />
        </span>
      </WorkspaceLink>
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
      {reading && (
        <section className="bv-card">
          <form
            className="bv-schedule-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const item = allItems.find((i) => i.id === reading.item.id);
              if (
                !item ||
                !item.metadata?.measure ||
                !occurs(item, reading.day)
              ) {
                fail("This routine is no longer scheduled on that day.");
                setReading(null);
                return;
              }
              const value = Number(reading.value);
              if (!Number.isFinite(value) || value < 0 || value > 100000)
                return;
              if (await save(recordReading(item, reading.day, value)))
                setReading(null);
            }}
          >
            <label>
              {reading.item.title} · {reading.item.metadata?.measure?.unit} ·{" "}
              {reading.day}
              <input
                autoFocus
                type="number"
                required
                min="0"
                max="100000"
                step="0.01"
                value={reading.value}
                onChange={(e) =>
                  setReading({ ...reading, value: e.target.value })
                }
              />
            </label>
            <button className="bv-btn" type="submit" disabled={busy}>
              Log progress
            </button>
            <button
              type="button"
              className="bv-add"
              onClick={() => setReading(null)}
            >
              Cancel
            </button>
          </form>
        </section>
      )}

      {notice && (
        <div className="bv-notice" role="status">
          {notice}
          {undoItem && (
            <button
              onClick={() => {
                void save({
                  ...undoItem,
                  metadata: { ...undoItem.metadata, archived: false },
                });
                setUndoItem(null);
              }}
            >
              {undoItem.metadata?.archived ? "Undo archive" : "Undo pickup"}
            </button>
          )}
          <button
            onClick={() => {
              tell("");
              setUndoItem(null);
            }}
          >
            Dismiss
          </button>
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
        <>
          <div className="bv-card bv-note-controls">
            <input
              className="bv-search"
              type="search"
              aria-label="Search notes"
              placeholder="Search this view"
              value={noteQuery}
              onChange={(e) => setNoteQuery(e.target.value)}
            />
            <select
              aria-label="Filter note label"
              value={noteLabel}
              onChange={(e) => setNoteLabel(e.target.value)}
            >
              <option value="">All labels</option>
              {[
                ...new Set(
                  noteItems.map((i) => i.metadata?.label).filter(Boolean),
                ),
              ]
                .sort()
                .map((t) => (
                  <option key={t}>{t}</option>
                ))}
            </select>
          </div>
          <div className="bv-paper">
            {list.map((i, index) => {
              const group = orderedNotes.filter(
                (n) => !!n.metadata?.pinned === !!i.metadata?.pinned,
              );
              const n = group.findIndex((x) => x.id === i.id);
              return (
                <article
                  className="bv-card bv-note-card"
                  key={i.id}
                  data-tone={i.metadata?.tone ?? "paper"}
                >
                  <button className="bv-note-open" onClick={() => open(i)}>
                    {kind === "Vision" && (
                      <div className={"bv-scene tone" + (index % 3)}>
                        <Horizon progress={(index % 3) * 0.35} />
                      </div>
                    )}
                    <h2>
                      {i.metadata?.pinned ? "📌 " : ""}
                      {i.title}
                    </h2>
                    {i.metadata?.label && <small>{i.metadata.label}</small>}
                    <p>{i.detail}</p>
                    {i.metadata?.checklist?.length ? (
                      <small>
                        {i.metadata.checklist.filter((s) => s.done).length}/
                        {i.metadata.checklist.length} steps complete
                      </small>
                    ) : null}
                  </button>
                  <div className="bv-note-actions">
                    <small>
                      {pretty(i.day, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </small>
                    <button
                      disabled={busy || n === 0}
                      aria-label={"Move " + i.title + " earlier"}
                      onClick={() => moveNote(i, -1)}
                    >
                      ←
                    </button>
                    <button
                      disabled={busy || n === group.length - 1}
                      aria-label={"Move " + i.title + " later"}
                      onClick={() => moveNote(i, 1)}
                    >
                      →
                    </button>
                  </div>
                </article>
              );
            })}
            <button
              className="bv-card bv-new"
              onClick={() => open(blank(kind, day))}
            >
              <IconPlus /> New {kind.toLowerCase()}
            </button>
          </div>
        </>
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
                    {["Week", "Month", "Agenda"].map((mode) => (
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
                ) : calendarMode === "Agenda" ? (
                  <div>
                    {week.map((d) => (
                      <div className="bv-meal-day" key={d}>
                        <strong>
                          {pretty(d, {
                            weekday: "long",
                            month: "short",
                            day: "numeric",
                          })}
                        </strong>
                        <div>
                          {items
                            .filter((i) => scheduled(i) && occurs(i, d))
                            .map((i) => (
                              <button
                                key={i.id}
                                onClick={() => {
                                  select(d);
                                  open(i);
                                }}
                              >
                                {timeLabel(i.clock)} · {i.title}
                              </button>
                            ))}
                          <button
                            className="bv-add"
                            onClick={() => open(blank("Event", d))}
                          >
                            + Event
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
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
                        shift(
                          weekStart(
                            day.slice(0, 8) + "01",
                            preferences.weekStart === "sunday",
                          ),
                          n,
                        ),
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
            {isDay && overdue.length > 0 && (
              <section className="bv-card">
                <div className="bv-section">
                  <h2>Overdue</h2>
                  <span>{overdue.length}</span>
                </div>
                {overdue.map((i) => row(i))}
              </section>
            )}
            {view === "Meals" && (
              <section className="bv-card">
                <div className="bv-section">
                  <h2>Weekly meal plan</h2>
                  <button
                    className="bv-add"
                    disabled={busy}
                    onClick={() => setCopyConfirm((v) => !v)}
                  >
                    Copy to next week
                  </button>
                  <button
                    className="bv-add"
                    disabled={busy}
                    onClick={() => void addWeekGroceries()}
                  >
                    Add ingredients to groceries
                  </button>
                </div>
                {copyConfirm && (
                  <div className="bv-schedule-confirm">
                    <p>
                      Copy this week’s meals to matching days next week?
                      Existing matching meals are skipped.
                    </p>
                    <div className="bv-flex">
                      <button
                        className="bv-btn"
                        disabled={busy}
                        onClick={() => void copyMeals()}
                      >
                        Confirm copy
                      </button>
                      <button
                        className="bv-add"
                        onClick={() => setCopyConfirm(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {week.map((d) => (
                  <div className="bv-meal-day" key={d}>
                    <strong>{pretty(d, { weekday: "long" })}</strong>
                    <div>
                      {items
                        .filter((i) => i.kind === "Meal" && occurs(i, d))
                        .map((i) => (
                          <button key={i.id} onClick={() => open(i)}>
                            {i.metadata?.mealSlot || "Meal"} · {i.title}
                          </button>
                        ))}
                      <button
                        className="bv-add"
                        onClick={() => open(blank("Meal", d))}
                      >
                        + Meal
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            )}
            {isDay && preferences.showMoneyToday && dailyMoney}
            {isDay && (
              <WorkspaceLink
                className="bv-card bv-section"
                href={route("Groceries")}
              >
                <h2>
                  <IconShoppingBag /> Groceries
                </h2>
                <span>
                  {groceries.filter((i) => !done(i)).length} left{" "}
                  <IconChevronRight size={18} />
                </span>
              </WorkspaceLink>
            )}
          </div>
          <div className="bv-stack">
            {view === "Calendar" ? (
              <>
                {(!isDay || preferences.showMoneyToday) && dailyMoney}
                {schedule}
              </>
            ) : shared ? (
              <>
                {money}
                <WorkspaceLink
                  href={route(shopping ? "Meals" : "Groceries")}
                  className="bv-card bv-section"
                >
                  <h2>{shopping ? "Plan a meal" : "Shopping list"}</h2>
                  <IconArrowUpRight />
                </WorkspaceLink>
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
                    <History
                      today={today}
                      selected={day}
                      rows={items.filter((i) => i.kind === kind)}
                      select={select}
                    />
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
                    {(!isDay || preferences.showMoneyToday) && money}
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
      {draft && (
        <Editor
          occurrence={day}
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
