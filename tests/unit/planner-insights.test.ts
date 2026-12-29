import test from "node:test";
import assert from "node:assert/strict";
import { dailyFlow, routineHistory } from "../../features/planner/insights";
import { cashPeriod, type CashRow } from "../../features/planner/cash";
import { blank } from "../../features/planner/model";

test("projection matches period totals with unpaid bills and expected income", () => {
  const from = "2026-08-01",
    until = "2026-08-03";
  const row = (type: CashRow["type"], date: string, amount: number) => ({
    type,
    date,
    amount,
    name: type,
    id: type,
    label: type,
  });
  const period = cashPeriod(
    [
      row("income", from, 100),
      row("expense", from, 0.1),
      row("expense", from, 0.2),
      row("expected", until, 22),
      row("expense", until, 40),
      row("estimate", until, 3),
      row("expense", "2026-08-04", 100),
    ],
    from,
    until,
    from,
  );
  const days = dailyFlow(period, from, until, 10);
  assert.deepEqual(
    days.map((d) => d.net),
    [89.7, 89.7, 68.7],
  );
  assert.equal(days.at(-1)?.net, period.left - 10);
  assert.equal(days[2].due, 43);
});
test("routine streak skips weekends, skips and an unfinished current day", () => {
  const habit = blank("Habit", "2026-08-05");
  habit.cadence = "Weekdays";
  habit.checks = ["2026-08-06", "2026-08-07"];
  const history = routineHistory([habit], "2026-08-10");
  assert.equal(history.days.length, 30);
  assert.equal(history.streak, 2);
  assert.equal(routineHistory([habit], "2026-08-11").streak, 0);
  habit.metadata = { skips: ["2026-08-10"] };
  assert.equal(routineHistory([habit], "2026-08-11").streak, 2);
});
