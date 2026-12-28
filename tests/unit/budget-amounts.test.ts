import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBudgetAmount } from "../../lib/helpers/budgetAmounts";

test("budget amounts accept valid decimal values and reject invalid or oversized amounts", () => {
  assert.equal(parseBudgetAmount(" 12.50 "), 12.5);
  assert.equal(parseBudgetAmount(".5"), 0.5);
  assert.equal(parseBudgetAmount("0"), 0);
  assert.equal(parseBudgetAmount("0", false), null);
  for (const invalid of ["", "NaN", "Infinity", "-2", "12.345", "1e4", "1000000000000", "0xFF"])
    assert.equal(parseBudgetAmount(invalid), null);
});
