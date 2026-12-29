"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  IconArrowUpRight,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
} from "@tabler/icons-react";
import { useState } from "react";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import {
  totalPlanned,
  totalSpending,
  type BudgetMonth,
} from "@/lib/demo/finance";
import {
  monthQuery,
  offsetMonth,
  type MonthSelection,
} from "@/lib/helpers/monthSelection";
import type { UpcomingPayment } from "@/lib/helpers/recurring";
import { calendarCash, cashPeriod } from "./cash";
import { Schedule, useDemoSchedule } from "./Schedule";
import type { Commitment } from "./schedule-model";
import { dateOf, shift } from "./model";

const Flow = dynamic(() => import("./Flow"), {
  ssr: false,
  loading: () => (
    <div className="bv-card" role="status">
      Loading chart…
    </div>
  ),
});

type Line = {
  id: string;
  name: string;
  date: string;
  amount: number;
  label: string;
};
function total(rows: Line[]) {
  return rows.reduce((sum, r) => sum + Math.round(r.amount * 100), 0) / 100;
}

export function Money({
  budget,
  period,
  upcoming,
  base = "",
  today,
  commitments = null,
  workspace = "",
}: {
  budget: BudgetMonth;
  period: MonthSelection;
  upcoming: UpcomingPayment[] | null;
  base?: string;
  today: string;
  commitments?: Commitment[] | null;
  workspace?: string;
}) {
  const money = useCurrencyFormatter();
  const demoItems = useDemoSchedule();
  const scheduled = base ? demoItems : commitments;
  const [weekly, week] = useState(false);
  const start =
    String(period.year) + "-" + String(period.month).padStart(2, "0") + "-01";
  const end = shift(
    start,
    new Date(period.year, period.month, 0).getDate() - 1,
  );
  const [cursor, move] = useState(
    today >= start && today <= end ? today : start,
  );
  const monday = shift(cursor, -((dateOf(cursor).getDay() + 6) % 7));
  const from = weekly && monday > start ? monday : start;
  const until = weekly && shift(monday, 6) < end ? shift(monday, 6) : end;

  const short = (d: string) =>
    dateOf(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const query = monthQuery(period);
  const tx = base + "/transactions?" + query;
  const plan = base + "/budget?" + query;
  const cash = cashPeriod(
    calendarCash(budget, upcoming, today, scheduled ?? []),
    from,
    until,
    today,
  );
  const {
    spending: expenses,
    bills,
    income,
    spent,
    due,
    received,
    left,
    receivedActual,
    expectedIncome,
    nextPayday,
    billsBeforePayday,
  } = cash;
  const earlierBills =
    today >= from && today <= until
      ? (scheduled ?? [])
          .filter(
            (c) =>
              c.direction === "expense" &&
              c.status === "pending" &&
              c.due_date < from,
          )
          .reduce((sum, c) => sum + Math.round(c.amount * 100), 0) / 100
      : 0;
  const denom = Math.max(received, spent + due + earlierBills, 1);
  function column(title: string, rows: Line[], url: string, add?: string) {
    return (
      <section className="bv-card">
        <div className="bv-section">
          <h2>{title}</h2>
          <Link
            aria-label={"Open " + title}
            className="bv-icon"
            href={add || url}
          >
            {add ? <IconPlus size={19} /> : <IconArrowUpRight size={19} />}
          </Link>
        </div>
        <div className="bv-stat">
          {title === "Upcoming" && !upcoming && !rows.length
            ? "Unavailable"
            : money.format(total(rows))}
        </div>
        <p className="bv-caption">
          {title === "Upcoming"
            ? upcoming
              ? "Scheduled payments and estimates"
              : "Scheduled only · Estimates unavailable"
            : rows.length + " entries"}
        </p>
        {rows.slice(0, 5).map((r) => (
          <Link
            className="bv-money-row"
            key={r.id}
            href={r.id.startsWith("schedule:") ? "#schedule" : url}
          >
            <span>
              {r.name}
              <small>
                {short(r.date)} · {r.label}
              </small>
            </span>
            <strong>{money.format(r.amount)}</strong>
          </Link>
        ))}
        {!rows.length && (
          <p className="bv-empty">
            {title === "Upcoming"
              ? "Estimates use three months of similar payments."
              : "No entries for this period."}
          </p>
        )}
        <Link href={url} className="bv-add">
          View {title.toLowerCase()} <IconArrowUpRight size={15} />
        </Link>
      </section>
    );
  }
  return (
    <div className="bv-plan">
      <header className="workspace-heading">
        <div>
          <h1>Money</h1>
          <p>Income, spending and upcoming bills.</p>
        </div>
      </header>
      <section className="bv-card">
        <div className="bv-period">
          <div className="bv-flex">
            <h2>
              {weekly ? short(from) + " – " + short(until) : budget.month}
            </h2>
            {[-1, 1].map((n) => {
              const arrow =
                n === -1 ? (
                  <IconChevronLeft size={17} />
                ) : (
                  <IconChevronRight size={17} />
                );
              return weekly ? (
                <button
                  aria-label={n === 1 ? "Next week" : "Previous week"}
                  className="bv-icon"
                  key={n}
                  disabled={n === 1 ? until === end : from === start}
                  onClick={() => move(shift(monday, n * 7))}
                >
                  {arrow}
                </button>
              ) : (
                <Link
                  className="bv-icon"
                  key={n}
                  aria-label={n === 1 ? "Next month" : "Previous month"}
                  href={base + "/money?" + monthQuery(offsetMonth(period, n))}
                >
                  {arrow}
                </Link>
              );
            })}
          </div>
          <div className="bv-switch">
            <button aria-pressed={!weekly} onClick={() => week(false)}>
              Month
            </button>
            <button aria-pressed={weekly} onClick={() => week(true)}>
              Week
            </button>
          </div>
        </div>
        <div className="bv-money-grid">
          <div>
            <p className="bv-caption">
              {upcoming
                ? "Projected after upcoming bills"
                : "Income less expenses"}
            </p>
            <p className="bv-money-amount">
              {money.format(left - earlierBills)}
            </p>
            <div className="bv-track">
              <i style={{ width: (spent / denom) * 100 + "%" }} />
              <i
                style={{ width: ((due + earlierBills) / denom) * 100 + "%" }}
              />
            </div>
            <div className="bv-caption">
              Spent {money.format(spent)} · Upcoming {money.format(due)} ·
              Income {money.format(received)}
              {earlierBills > 0 && (
                <span> · Earlier unpaid {money.format(earlierBills)}</span>
              )}
            </div>
          </div>
          <div>
            <Link className="bv-section" href={plan}>
              Monthly plan remaining <IconArrowUpRight size={18} />
            </Link>
            <div className="bv-stat">
              {money.format(totalPlanned(budget) - totalSpending(budget))}
            </div>
            <p className="bv-caption">
              Includes all categories for {budget.month}. The projection
              includes dated income and expenses.
            </p>
          </div>
        </div>
      </section>
      <Flow
        period={cash}
        budget={budget}
        from={from}
        until={until}
        earlier={earlierBills}
      />
      <section className="bv-card">
        <div className="bv-section">
          <h2>Payday</h2>
        </div>
        <div className="bv-money-grid">
          <div>
            <p className="bv-caption">Recorded income to date</p>
            <div className="bv-stat">{money.format(receivedActual)}</div>
            <p className="bv-caption">
              Expected income: {money.format(expectedIncome)}
            </p>
          </div>
          <div>
            <p className="bv-caption">Next payday in this schedule</p>
            <div className="bv-stat">
              {nextPayday ? short(nextPayday.date) : "Not scheduled"}
            </div>
            <p className="bv-caption">
              {billsBeforePayday === null
                ? "Schedule income for a forecast."
                : money.format(billsBeforePayday + earlierBills) +
                  " in upcoming bills before payday"}
            </p>
          </div>
        </div>
        <p className="bv-caption">
          Forecast from your ledger and schedule, not an actual bank balance.
        </p>
      </section>
      <Schedule
        items={scheduled}
        budget={budget}
        workspace={workspace}
        today={today}
        start={start}
        end={end}
        demo={!!base}
        onChange={() => {}}
      />
      <div className="bv-columns">
        {column("Spending", expenses, tx, plan + "&add=purchase")}
        {column("Upcoming", bills, tx + "&tab=recurring")}
        {column("Income", income, tx, tx + "&add=income")}
      </div>
    </div>
  );
}
