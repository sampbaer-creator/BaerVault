"use client";
import Link from "next/link";
import { IconArrowUpRight, IconWallet } from "@tabler/icons-react";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import { dateOf } from "./model";
import type { CashRow } from "./cash";

export function DayMoney({
  rows,
  day,
  today,
  base,
  unavailable,
  calendar,
}: {
  rows: CashRow[];
  day: string;
  today: string;
  base: string;
  unavailable: boolean;
  calendar: boolean;
}) {
  const currency = useCurrencyFormatter();
  const queries = (d: string) =>
    "?year=" + d.slice(0, 4) + "&month=" + Number(d.slice(5, 7));
  const title = (d: string) =>
    dateOf(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const daily = rows.filter((r) => r.date === day);
  const future = calendar
    ? []
    : rows.filter((r) => r.date > day && r.date >= today).slice(0, 3);
  const entries = calendar ? daily : [...daily.slice(0, 3), ...future];
  return (
    <section className="bv-card" aria-label="Household money">
      <Link className="bv-section" href={base + "/money" + queries(day)}>
        <h2>
          <IconWallet />
          {calendar ? "Money · " + title(day) : "Household money"}
        </h2>
        <IconArrowUpRight size={18} />
      </Link>
      {unavailable && (
        <p className="bv-caption">Some financial details are unavailable.</p>
      )}
      {entries.map((r) => (
        <Link
          key={r.id}
          className="bv-money-row"
          href={
            base +
            (r.id.startsWith("schedule:") ? "/money" : "/transactions") +
            queries(r.date) +
            (r.type === "estimate" && !r.id.startsWith("schedule:")
              ? "&tab=recurring"
              : "")
          }
        >
          <span>
            {r.name}
            <small>
              {title(r.date)} · {r.label}
            </small>
          </span>
          <strong data-flow={r.type}>
            {r.type === "income" || r.type === "expected" ? "+" : ""}
            {currency.format(r.amount)}
          </strong>
        </Link>
      ))}
      {!entries.length && !unavailable && (
        <p className="bv-caption">
          {calendar
            ? "No payments or income on this date."
            : "No payments or income left this month."}
        </p>
      )}
      <Link className="bv-add" href={base + "/transactions" + queries(day)}>
        View transactions <IconArrowUpRight size={16} />
      </Link>
    </section>
  );
}
