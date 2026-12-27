"use client";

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
import { dateOf, shift } from "./model";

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
}: {
  budget: BudgetMonth;
  period: MonthSelection;
  upcoming: UpcomingPayment[] | null;
  base?: string;
  today: string;
}) {
  const money = useCurrencyFormatter();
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
  const inside = (r: { date: string }) => r.date >= from && r.date <= until;
  const short = (d: string) =>
    dateOf(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const query = monthQuery(period);
  const tx = base + "/transactions?" + query;
  const plan = base + "/budget?" + query;
  const expenses = budget.categories
    .flatMap((c) =>
      c.purchases.map((p) => ({ ...p, name: p.description, label: c.name })),
    )
    .filter(inside)
    .sort((a, b) => b.date.localeCompare(a.date));
  const bills = (upcoming ?? [])
    .filter((p) => p.estimated && inside(p) && p.date >= today)
    .map((p) => ({ ...p, label: "Estimate" }));
  const income = budget.incomeEntries
    .filter(inside)
    .map((i) => ({
      ...i,
      name: i.source,
      label: i.date > today ? "Expected" : i.owner,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const spent = total(expenses),
    due = total(bills),
    received = total(income),
    left = received - spent - due;
  const denom = Math.max(received, spent + due, 1);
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
          {title === "Upcoming" && !upcoming
            ? "Unavailable"
            : money.format(total(rows))}
        </div>
        <p className="bv-caption">
          {title === "Upcoming"
            ? "Estimated recurring payments"
            : rows.length + " entries"}
        </p>
        {rows.slice(0, 5).map((r) => (
          <Link className="bv-money-row" key={r.id} href={url}>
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
                ? "Projected after estimated bills"
                : "Income less expenses"}
            </p>
            <h1>{money.format(left)}</h1>
            <div className="bv-track">
              <i style={{ width: (spent / denom) * 100 + "%" }} />
              <i style={{ width: (due / denom) * 100 + "%" }} />
            </div>
            <div className="bv-caption">
              Spent {money.format(spent)} · Estimated bills{" "}
              {upcoming ? money.format(due) : "unavailable"} · Income{" "}
              {money.format(received)}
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
      <div className="bv-columns">
        {column("Spending", expenses, tx, plan + "&add=purchase")}
        {column("Upcoming", bills, tx + "&tab=recurring")}
        {column("Income", income, tx, tx + "&add=income")}
      </div>
    </div>
  );
}
