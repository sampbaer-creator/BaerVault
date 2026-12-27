import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarCash, cashPeriod } from "../../features/planner/cash";
import { demoPayments } from "../../lib/demo/payments";
import type { BudgetMonth } from "../../lib/demo/finance";

const month: BudgetMonth = {
  month: "August 2026",
  incomeEntries: [
    {
      id: "1",
      date: "2026-08-24",
      source: "Payroll",
      owner: "Household",
      amount: 500.01,
    },
  ],
  categories: [
    {
      id: "food",
      name: "Groceries",
      plannedAmount: 250,
      purchases: [
        { id: "1", description: "Market", amount: 42.01, date: "2026-08-20" },
        {
          id: "2",
          description: "Electric bill",
          amount: 129,
          date: "2026-08-24",
        },
      ],
    },
  ],
};
const today = "2026-08-20";
test("Today, Calendar and Money share purchases, payroll and pending estimates", () => {
  const rows = calendarCash(month, demoPayments(month), today);
  assert.equal(rows.length, 4);
  assert.equal(new Set(rows.map((r) => r.id)).size, 4);
  const totals = cashPeriod(rows, "2026-08-01", "2026-08-31", today);
  assert.equal(totals.due, 208);
  assert.equal(totals.spent, 42.01);
  assert.equal(totals.received, 500.01);
  assert.equal(totals.left, 250);
  assert.equal(
    totals.bills.filter((r) => r.name === "Electric bill").length,
    1,
  );
  assert.equal(
    cashPeriod(rows, "2026-08-17", "2026-08-23", today).left,
    -42.01,
  );
});
test("Missing estimates still allow scheduled purchases, and past estimates roll off", () => {
  const rows = calendarCash(month, null, today);
  assert.equal(cashPeriod(rows, today, "2026-08-31", today).due, 129);
  const later = calendarCash(month, demoPayments(month), "2026-08-28");
  assert.equal(
    cashPeriod(later, "2026-08-01", "2026-08-31", "2026-08-28").spent,
    171.01,
  );
  assert.equal(
    cashPeriod(later, "2026-08-01", "2026-08-31", "2026-08-28").due,
    0,
  );
});
