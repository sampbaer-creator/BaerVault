"use client";
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import { updateDemo } from "@/components/demo/demoLedger";
import type { BudgetMonth } from "@/lib/demo/finance";
import {
  createSchedule,
  settleSchedule,
  linkSchedule,
  editSchedule,
} from "./schedule-actions";
import {
  scheduleDates,
  scheduleInput,
  type Commitment,
} from "./schedule-model";

let demoItems: Commitment[] = [];
const listeners = new Set<() => void>();
const empty: Commitment[] = [];
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function setDemo(items: Commitment[]) {
  demoItems = items;
  listeners.forEach((fn) => fn());
}
export function useDemoSchedule() {
  return useSyncExternalStore(
    subscribe,
    () => demoItems,
    () => empty,
  );
}

export function Schedule({
  items,
  budget,
  workspace,
  today,
  start,
  end,
  onChange,
  demo = false,
}: {
  items: Commitment[] | null;
  budget: BudgetMonth;
  workspace: string;
  today: string;
  start: string;
  end: string;
  onChange: () => void;
  demo?: boolean;
}) {
  const router = useRouter(),
    money = useCurrencyFormatter();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const [direction, setDirection] = useState<"expense" | "income">("expense");
  const [title, setTitle] = useState(""),
    [amount, setAmount] = useState(""),
    [category, setCategory] = useState("Bills"),
    [date, setDate] = useState(today >= start && today <= end ? today : start),
    [monthly, setMonthly] = useState(false);
  const [confirm, setConfirm] = useState<{
      item: Commitment;
      skip: boolean;
    } | null>(null),
    [posted, setPosted] = useState(today);
  const [id, setId] = useState("");
  const [editing, setEditing] = useState<Commitment | null>(null);
  const [ledgerId, setLedgerId] = useState("");
  const candidates = confirm
    ? (confirm.item.direction === "income"
        ? budget.incomeEntries.map((i) => ({ ...i, title: i.source }))
        : budget.categories.flatMap((c) =>
            c.purchases.map((i) => ({ ...i, title: i.description })),
          )
      ).filter(
        (i) =>
          Math.round(i.amount * 100) === Math.round(confirm.item.amount * 100),
      )
    : [];
  function beginEdit(i: Commitment) {
    setEditing(i);
    setId(i.id);
    setTitle(i.title);
    setAmount(String(i.amount));
    setDirection(i.direction);
    setCategory(i.category);
    setDate(i.due_date);
    setMonthly(false);
    setOpen(true);
    setConfirm(null);
  }
  function resetForm() {
    setEditing(null);
    setId("");
    setTitle("");
    setAmount("");
    setMonthly(false);
    setOpen(false);
  }

  async function add() {
    const batch = id || crypto.randomUUID();
    setId(batch);
    const parsed = scheduleInput.safeParse({
      id: batch,
      title,
      amount: Number(amount),
      direction,
      category: direction === "income" ? "" : category,
      due_date: date,
      monthly,
    });
    if (!parsed.success) {
      setStatus("Enter a title, valid amount, date and category.");
      return;
    }
    const { monthly: repeat, ...item } = parsed.data;
    setBusy(true);
    try {
      if (editing) {
        if (demo)
          setDemo(
            demoItems.map((i) => (i.id === editing.id ? { ...i, ...item } : i)),
          );
        else if (
          !(await editSchedule(
            workspace,
            { ...editing, monthly: false },
            parsed.data,
          ))
        )
          throw Error();
      } else if (demo) {
        setDemo([
          ...demoItems,
          ...scheduleDates(date, repeat).map((due_date, i) => ({
            ...item,
            due_date,
            id: i ? crypto.randomUUID() : batch,
            status: "pending" as const,
          })),
        ]);
      } else if (!(await createSchedule(workspace, parsed.data))) throw Error();
      resetForm();
      setStatus(editing ? "Occurrence updated." : "Added to your schedule.");
      onChange();
      if (!demo) router.refresh();
    } catch {
      setStatus("Could not save. Your draft is still here.");
    } finally {
      setBusy(false);
    }
  }
  async function settle() {
    if (!confirm) return;
    const { item, skip } = confirm;
    setBusy(true);
    try {
      if (demo) {
        if (
          ledgerId &&
          demoItems.some((c) => c.id !== item.id && c.ledger_id === ledgerId)
        )
          throw Error();
        if (!skip && !ledgerId) {
          const key =
            Number(posted.slice(0, 4)) + "-" + Number(posted.slice(5, 7));
          updateDemo((m) => {
            if (item.direction === "income")
              return {
                ...m,
                incomeEntries: [
                  ...m.incomeEntries,
                  {
                    id: item.id,
                    source: item.title,
                    amount: item.amount,
                    date: posted,
                    owner: "Household",
                  },
                ],
              };
            const existing = m.categories.find(
              (c) => c.name.toLowerCase() === item.category.toLowerCase(),
            );
            const entry = {
              id: item.id,
              description: item.title,
              amount: item.amount,
              date: posted,
            };
            return {
              ...m,
              categories: existing
                ? m.categories.map((c) =>
                    c.id === existing.id
                      ? { ...c, purchases: [...c.purchases, entry] }
                      : c,
                  )
                : [
                    ...m.categories,
                    {
                      id: crypto.randomUUID(),
                      name: item.category,
                      plannedAmount: 0,
                      purchases: [entry],
                    },
                  ],
            };
          }, key);
        }
        setDemo(
          demoItems.map((c) =>
            c.id === item.id
              ? {
                  ...c,
                  status: skip ? "skipped" : "settled",
                  settled_date: skip
                    ? null
                    : ledgerId
                      ? candidates.find((c) => c.id === ledgerId)?.date
                      : posted,
                  ledger_id: skip ? undefined : ledgerId || item.id,
                }
              : c,
          ),
        );
      } else if (ledgerId && !skip) {
        if (!(await linkSchedule(workspace, item.id, ledgerId))) throw Error();
      } else if (!(await settleSchedule(workspace, item.id, posted, skip)))
        throw Error();
      setConfirm(null);
      setLedgerId("");
      setStatus(
        skip
          ? "Skipped occurrence."
          : ledgerId
            ? "Linked to existing ledger entry."
            : "Recorded in your ledger.",
      );
      onChange();
      if (!demo) router.refresh();
    } catch {
      setStatus("Not confirmed. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }
  const visible = (items ?? []).filter(
    (i) =>
      (i.due_date >= start && i.due_date <= end) ||
      (i.status === "pending" && i.due_date < start),
  );
  return (
    <section className="bv-card bv-schedule" id="schedule">
      <div className="bv-section">
        <h2>Bills & paydays</h2>
        <button
          className="bv-add"
          onClick={() => (open ? resetForm() : setOpen(true))}
          disabled={items === null || busy}
        >
          {open ? "Close" : "＋ Schedule"}
        </button>
      </div>
      <p className="bv-caption">
        Plan ahead without changing your actual spending. Confirm only payments
        not already in your ledger.
      </p>
      {items === null && (
        <p role="status">Schedule unavailable. Try refreshing.</p>
      )}
      {open && (
        <form
          className="bv-schedule-form"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <label>
            Type
            <select
              value={direction}
              disabled={!!editing}
              onChange={(e) => setDirection(e.target.value as typeof direction)}
            >
              <option value="expense">Bill</option>
              <option value="income">Payday / income</option>
            </select>
          </label>
          <label>
            Name
            <input
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Rent, paycheck…"
            />
          </label>
          <label>
            Amount
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Due date
            <input
              required
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          {direction === "expense" && (
            <label>
              Budget category
              <input
                required
                maxLength={80}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
          )}
          {!editing && (
            <label className="bv-check">
              <input
                type="checkbox"
                checked={monthly}
                onChange={(e) => setMonthly(e.target.checked)}
              />
              Repeat monthly for 12 occurrences
            </label>
          )}
          <button className="bv-btn" disabled={busy} type="submit">
            {busy ? "Saving…" : editing ? "Save occurrence" : "Save schedule"}
          </button>
        </form>
      )}
      {visible.map((i) => (
        <div className="bv-money-row" key={i.id}>
          <span>
            {i.title}
            <small>
              {i.due_date} ·{" "}
              {i.status === "pending"
                ? i.due_date < today
                  ? "Overdue"
                  : i.direction === "income"
                    ? "Expected income"
                    : "Scheduled bill"
                : i.status === "settled"
                  ? "Recorded"
                  : "Skipped"}
            </small>
          </span>
          <strong>{money.format(i.amount)}</strong>
          {i.status === "pending" && (
            <div className="bv-flex">
              <button
                className="bv-add"
                disabled={busy}
                onClick={() => beginEdit(i)}
              >
                Edit
              </button>
              <button
                className="bv-add"
                disabled={busy}
                onClick={() => {
                  setLedgerId("");
                  setConfirm({ item: i, skip: false });
                  setPosted(today);
                }}
              >
                {i.direction === "income" ? "Receive" : "Pay"}
              </button>
              <button
                className="bv-add"
                disabled={busy}
                onClick={() => {
                  setLedgerId("");
                  setConfirm({ item: i, skip: true });
                  setPosted(today);
                }}
              >
                Skip
              </button>
            </div>
          )}
        </div>
      ))}
      {!visible.length && items !== null && (
        <p className="bv-empty">No scheduled bills or paydays.</p>
      )}
      {confirm && (
        <div className="bv-schedule-confirm">
          <strong>
            {confirm.skip ? "Skip" : "Record"} {confirm.item.title}?
          </strong>
          <p>
            {confirm.skip
              ? "This occurrence won't affect your ledger."
              : "Confirm the actual date. Do not record this twice if already entered."}
          </p>
          {!confirm.skip && candidates.length > 0 && (
            <label>
              Already recorded? Link matching entry
              <select
                value={ledgerId}
                onChange={(e) => setLedgerId(e.target.value)}
              >
                <option value="">Record a new payment</option>
                {candidates.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title} · {i.date} · {money.format(i.amount)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!confirm.skip && !ledgerId && (
            <label>
              Actual date
              <input
                type="date"
                value={posted}
                onChange={(e) => setPosted(e.target.value)}
              />
            </label>
          )}
          <div className="bv-flex">
            <button
              className="bv-btn"
              disabled={busy || !posted}
              onClick={() => void settle()}
            >
              Confirm
            </button>
            <button
              className="bv-add"
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
