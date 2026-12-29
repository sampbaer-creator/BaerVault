"use client";
import { useId, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import type { BudgetMonth } from "@/lib/demo/finance";
import { dateOf } from "./model";
import { dailyFlow } from "./insights";

type Props = {
  period: Parameters<typeof dailyFlow>[0];
  from: string;
  until: string;
  earlier: number;
  budget: BudgetMonth;
};
const short = (date: string) =>
  dateOf(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export default function Flow({ period, from, until, earlier, budget }: Props) {
  const [view, change] = useState("Projection");
  const money = useCurrencyFormatter();
  const id = useId();
  const days = dailyFlow(period, from, until, earlier);
  const projection = view === "Projection";
  const accent = "var(--app-accent)";
  const categories = (view === "Categories" ? budget.categories : [])
    .map((c) => {
      const purchases = c.purchases.filter(
        (p) => p.date >= from && p.date <= until,
      );
      const sum = (rows: typeof purchases) =>
        rows.reduce((v, p) => v + Math.round(p.amount * 100), 0) / 100;
      return {
        ...c,
        purchases,
        amount: sum(purchases),
        monthly: sum(c.purchases),
      };
    })
    .sort((a, b) => b.amount - a.amount);
  return (
    <section className="bv-card bv-flow">
      <div className="bv-section">
        <h2>Cash flow</h2>
        <div className="bv-switch">
          {["Projection", "Daily", "Categories"].map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => change(v)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="bv-reveal" key={from + until + view}>
        {view === "Categories" ? (
          <>
            <p className="bv-caption">
              Dated purchases for {short(from)} – {short(until)}, including
              future entries. Bars show the full month against plan.
            </p>
            {categories.length === 0 && <p>No categories yet.</p>}
            {categories.map((c) => (
              <details key={c.id} className="bv-breakdown">
                <summary>
                  <strong>{c.name}</strong> · {money.format(c.amount)}
                  <span className="bv-meter">
                    <i
                      style={{
                        width:
                          Math.min(
                            100,
                            c.plannedAmount > 0
                              ? (100 * c.monthly) / c.plannedAmount
                              : c.monthly
                                ? 100
                                : 0,
                          ) + "%",
                      }}
                    />
                  </span>
                  <small>
                    {money.format(c.monthly)} of {money.format(c.plannedAmount)}{" "}
                    monthly{c.monthly > c.plannedAmount ? " · Over plan" : ""}
                  </small>
                </summary>
                {c.purchases.map((p) => (
                  <p key={p.id}>
                    {short(p.date)} · {p.description} · {money.format(p.amount)}
                  </p>
                ))}
                {!c.purchases.length && <p>No purchases in this period.</p>}
              </details>
            ))}
          </>
        ) : !period.income.length &&
          !period.spending.length &&
          !period.bills.length &&
          !(projection && earlier) ? (
          <p className="bv-empty" role="status">
            No dated entries for {short(from)} – {short(until)}. Choose another
            period to see cash flow.
          </p>
        ) : (
          <>
            <p className="bv-caption">
              {projection
                ? "Running net for this period, including expected income and upcoming bills."
                : "Daily totals including scheduled entries."}
            </p>
            {!projection && (
              <div className="bv-key">
                <span>Income</span>
                <span>Spent</span>
                <span>Upcoming</span>
              </div>
            )}
            <div style={{ height: 216 }}>
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <ComposedChart
                  data={days}
                  margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={accent} stopOpacity={0.32} />
                      <stop
                        offset="100%"
                        stopColor={accent}
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--app-border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={short}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={24}
                    tick={{ fill: "currentColor" }}
                  />
                  <YAxis
                    width={54}
                    tickFormatter={(v) =>
                      Number(v).toLocaleString("en-US", { notation: "compact" })
                    }
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "currentColor" }}
                  />
                  <ReferenceLine
                    y={0}
                    stroke="currentColor"
                    strokeOpacity={0.35}
                  />
                  <Tooltip
                    labelFormatter={(v) => short(String(v))}
                    formatter={(v) => money.format(Number(v))}
                    contentStyle={{
                      background: "var(--app-surface)",
                      borderRadius: 12,
                    }}
                    itemStyle={{ color: "var(--app-text-strong)" }}
                  />
                  {projection ? (
                    <Area
                      dataKey="net"
                      name="Projected net"
                      type="stepAfter"
                      stroke={accent}
                      strokeWidth={2.5}
                      fill={"url(#" + id + ")"}
                      dot={days.length === 1}
                      isAnimationActive={false}
                    />
                  ) : (
                    [
                      ["income", "Income", accent],
                      ["spent", "Spent", "var(--bv-out)"],
                      ["due", "Upcoming", "var(--bv-due)"],
                    ].map(([key, name, color]) => (
                      <Bar
                        key={key}
                        dataKey={key}
                        name={name}
                        stackId={key === "income" ? "in" : "out"}
                        fill={color}
                        radius={[3, 3, 0, 0]}
                        maxBarSize={28}
                        isAnimationActive={false}
                      />
                    ))
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <details>
              <summary>Daily figures</summary>
              {days.map((d) => (
                <p key={d.date}>
                  <strong>{short(d.date)}</strong> · Income{" "}
                  {money.format(d.income)} · Spent {money.format(d.spent)} ·
                  Upcoming {money.format(d.due)} · Net to date{" "}
                  {money.format(d.net)}
                </p>
              ))}
            </details>
          </>
        )}
      </div>
    </section>
  );
}
