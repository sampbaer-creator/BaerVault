"use client";
import { getDemoBudget, updateDemo } from "@/components/demo/demoLedger";
import { getDemoItems, storeDemoItems } from "@/features/planner/demoSession";
import {
  confirmationSchema,
  summarize,
  monthKey,
  toPlanner,
  type Draft,
} from "./model";
import type { BudgetMonth } from "@/lib/demo/finance";

const committed = new Map<string, string>();
export function saveDemoAssistant(batch: string, rows: Draft[]) {
  const validated = confirmationSchema.parse({ batch, rows }),
    fingerprint = JSON.stringify(validated.rows);
  if (committed.has(batch)) return committed.get(batch) === fingerprint;
  const staged = new Map<string, BudgetMonth>();
  const plans = [...getDemoItems()];
  for (const row of validated.rows) {
    const key = monthKey(row.day);
    if (row.operation) {
      const index = plans.findIndex(
        (i) => i.id === row.targetId && i.version === row.targetVersion,
      );
      if (index < 0) return false;
      const i = plans[index];
      plans[index] = {
        ...i,
        version: i.version + 1,
        day: row.operation === "move" ? row.day : i.day,
        checks:
          row.operation === "complete"
            ? [...new Set([...i.checks, row.day])]
            : i.checks,
        metadata:
          row.operation === "archive" || row.operation === "restore"
            ? { ...i.metadata, archived: row.operation === "archive" }
            : i.metadata,
      };
      continue;
    }
    const entry = toPlanner(row, crypto.randomUUID());
    if (entry) {
      plans.push(entry);
      continue;
    }
    const month = staged.get(key) ?? structuredClone(getDemoBudget(key));
    if (row.kind === "Income")
      month.incomeEntries.push({
        id: crypto.randomUUID(),
        source: row.title,
        date: row.day,
        amount: row.amount,
        owner: "Household",
      });
    else {
      let category = month.categories.find(
        (c) => c.name.toLowerCase() === row.category.toLowerCase(),
      );
      if (!category) {
        category = {
          id: crypto.randomUUID(),
          name: row.category,
          plannedAmount: 0,
          purchases: [],
        };
        month.categories.push(category);
      }
      if (row.kind === "Budget") category.plannedAmount = row.amount;
      else if (row.kind === "Expense")
        category.purchases.push({
          id: crypto.randomUUID(),
          description: row.title,
          amount: row.amount,
          date: row.day,
          accountId: null,
        });
    }
    staged.set(key, month);
  }
  committed.set(batch, fingerprint);
  for (const [key, month] of staged) updateDemo(() => month, key);
  storeDemoItems(plans);
  return true;
}

export function demoSummary(day: string) {
  const b = getDemoBudget(monthKey(day));
  return summarize({
    ...b,
    month: new Date(day + "T12:00:00").toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    }),
  });
}
