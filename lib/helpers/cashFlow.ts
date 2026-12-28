import type { BudgetMonth } from "@/lib/demo/finance";

/** Daily net activity in date order, including every income and spending entry. */
export function dailyCashFlow(month: BudgetMonth) {
  const days = new Map<string, number>();
  function add(date: string, amount: number) {
    const key = date.slice(0, 10);
    days.set(key, (days.get(key) ?? 0) + Math.round(amount * 100));
  }
  for (const income of month.incomeEntries) add(income.date, income.amount);
  for (const category of month.categories) {
    for (const purchase of category.purchases) add(purchase.date, -purchase.amount);
  }
  let balance = 0;
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([label, cents]) => {
    balance += cents;
    return { label, amount: cents / 100, balance: balance / 100 };
  });
}
