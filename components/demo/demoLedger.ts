"use client";

import { useSyncExternalStore } from "react";
import { augustBudget, withDemoSpendingAccounts } from "@/lib/demo/mockFinanceData";
import type { BudgetMonth } from "@/lib/demo/finance";

// Separate, in-memory ledger. Reloading the demo always restores the fixtures.
const seed = withDemoSpendingAccounts(augustBudget);
const empty = { ...seed, categories: [], incomeEntries: [] };
const months = new Map<string, BudgetMonth>();
const subscribers = new Set<() => void>();
const initial = (key: string) => key === "2026-8" ? seed : empty;

export const getDemoBudget=(key="2026-8")=>months.get(key)??initial(key);

export function updateDemo(change: (month: BudgetMonth) => BudgetMonth, key = "2026-8") {
  months.set(key, change(months.get(key) ?? initial(key)));
  subscribers.forEach(notify => notify());
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => { subscribers.delete(notify); };
}

export function useDemoLedger(key = "2026-8") {
  return useSyncExternalStore(subscribe, () => months.get(key) ?? initial(key), () => initial(key));
}
