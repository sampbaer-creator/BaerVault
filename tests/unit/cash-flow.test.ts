import assert from "node:assert/strict";
import test from "node:test";
import { dailyCashFlow } from "../../lib/helpers/cashFlow";

test("cash flow orders daily activity and includes all purchases and income", () => {
  const entries = Array.from({ length: 12 }, (_, i) => ({
    id: String(i), amount: 10.01, description: "Purchase", date: `2026-08-${String(i + 1).padStart(2, "0")}`,
  }));
  const result = dailyCashFlow({
    month: "August 2026",
    incomeEntries: [{ id: "i", amount: 200, source: "Pay", owner: "", date: "2026-08-02" }],
    categories: [{ id: "c", name: "Food", plannedAmount: 200, purchases: entries.reverse() }],
  });
  assert.equal(result.length, 12);
  assert.deepEqual(result[0], { label: "2026-08-01", amount: -10.01, balance: -10.01 });
  assert.equal(result[1].amount, 189.99);
  assert.equal(result.at(-1)?.balance, 79.88);
});
