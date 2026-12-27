import type { BudgetMonth } from "@/lib/demo/finance";
import type { UpcomingPayment } from "@/lib/helpers/recurring";

export type CashRow = {
  id: string;
  name: string;
  date: string;
  amount: number;
  label: string;
  type: "expense" | "estimate" | "income";
};

// Scheduled purchases already live in the ledger. Only inferred bills can
// contribute an additional expense to the projection.
export function calendarCash(
  budget: BudgetMonth,
  upcoming: UpcomingPayment[] | null,
  today: string,
): CashRow[] {
  const expenses = budget.categories.flatMap((category) =>
    category.purchases.map((p) => ({
      id: "expense:" + p.id,
      type: "expense" as const,
      date: p.date,
      name: p.description,
      amount: p.amount,
      label: p.date > today ? "Scheduled" : category.name,
    })),
  );
  const estimates = (upcoming ?? [])
    .filter((p) => p.estimated && p.date >= today)
    .map((p) => ({
      id: "estimate:" + p.id,
      type: "estimate" as const,
      date: p.date,
      name: p.name,
      amount: p.amount,
      label: "Estimate",
    }));
  const income = budget.incomeEntries.map((p) => ({
    id: "income:" + p.id,
    type: "income" as const,
    date: p.date,
    name: p.source,
    amount: p.amount,
    label: p.date > today ? "Expected income" : "Income",
  }));
  return [...expenses, ...income, ...estimates].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

export function cashPeriod(
  rows: CashRow[],
  from: string,
  through: string,
  today: string,
) {
  const inside = rows.filter((r) => r.date >= from && r.date <= through);
  const spending = inside
    .filter((r) => r.type === "expense" && r.date <= today)
    .reverse();
  const bills = inside.filter(
    (r) => r.type === "estimate" || (r.type === "expense" && r.date > today),
  );
  const income = inside.filter((r) => r.type === "income").reverse();
  const cents = (list: CashRow[]) =>
    list.reduce((sum, r) => sum + Math.round(r.amount * 100), 0);
  const spent = cents(spending),
    due = cents(bills),
    received = cents(income);
  return {
    spending,
    bills,
    income,
    spent: spent / 100,
    due: due / 100,
    received: received / 100,
    left: (received - spent - due) / 100,
  };
}
