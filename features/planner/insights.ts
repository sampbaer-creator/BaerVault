import { occurs, shift, type Entry } from "./model";
import type { cashPeriod } from "./cash";

export function dailyFlow(
  period: ReturnType<typeof cashPeriod>,
  from: string,
  until: string,
  earlier: number,
) {
  const days = new Map<
    string,
    { income: number; spent: number; due: number }
  >();
  for (let date = from; date <= until; date = shift(date, 1)) {
    days.set(date, { income: 0, spent: 0, due: 0 });
  }
  for (const [key, rows] of [
    ["income", period.income],
    ["spent", period.spending],
    ["due", period.bills],
  ] as const) {
    for (const row of rows) {
      const day = days.get(row.date);
      if (day) day[key] += Math.round(row.amount * 100);
    }
  }
  let net = -Math.round(earlier * 100);
  return Array.from(days, ([date, { income, spent, due }]) => {
    net += income - spent - due;
    return {
      date,
      income: income / 100,
      spent: spent / 100,
      due: due / 100,
      net: net / 100,
    };
  });
}

export function routineHistory(rows: Entry[], today: string) {
  const days = Array.from({ length: 30 }, (_, i) => {
    const date = shift(today, i - 29);
    const due = rows.filter((row) => occurs(row, date));
    return {
      date,
      total: due.length,
      done: due.filter((row) => row.checks.includes(date)).length,
    };
  });
  let streak = 0;
  for (const day of days.slice().reverse()) {
    if (!day.total) continue;
    if (day.done !== day.total) {
      if (day.date === today) continue;
      break;
    }
    streak++;
  }
  return { days, streak };
}
