import type { BudgetMonth } from "@/lib/demo/finance";
import type { Commitment } from "./schedule-model";
import type { UpcomingPayment } from "@/lib/helpers/recurring";

export type CashRow = {
  id: string;
  name: string;
  date: string;
  amount: number;
  label: string;
  type: "expense" | "estimate" | "income" | "expected";
};

// Scheduled purchases already live in the ledger. Only inferred bills can
// contribute an additional expense to the projection.
export function calendarCash(
  budget: BudgetMonth,
  upcoming: UpcomingPayment[] | null,
  today: string,
  commitments: Commitment[] = [],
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
    .filter(
      (p) =>
        p.estimated &&
        p.date >= today &&
        !commitments.some(
          (c) =>
            c.direction === "expense" &&
            c.status === "pending" &&
            c.title.trim().toLowerCase() === p.name.trim().toLowerCase() &&
            Math.abs(Date.parse(c.due_date) - Date.parse(p.date)) <=
              4 * 86400000,
        ),
    )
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
  const scheduled: CashRow[] = commitments
    .filter((c) => c.status === "pending")
    .map((c) => ({
      id: "schedule:" + c.id,
      name: c.title,
      date: c.due_date,
      amount: c.amount,
      type: c.direction === "income" ? "expected" : "estimate",
      label: c.direction === "income" ? "Expected income" : "Scheduled bill",
    }));
  return [...expenses, ...income, ...estimates, ...scheduled].sort((a, b) =>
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
  const income = inside
    .filter((r) => r.type === "income" || r.type === "expected")
    .reverse();
  const cents = (list: CashRow[]) =>
    list.reduce((sum, r) => sum + Math.round(r.amount * 100), 0);
  const spent = cents(spending),
    due = cents(bills),
    received = cents(income);
  const receivedActual = cents(
    income.filter((r) => r.type === "income" && r.date <= today),
  );
  const nextPayday = rows.find(
    (r) => (r.type === "expected" || r.type === "income") && r.date > today,
  );
  const billsBeforePayday = nextPayday
    ? cents(
        rows.filter(
          (r) =>
            r.date >= today &&
            r.date < nextPayday.date &&
            (r.type === "estimate" || (r.type === "expense" && r.date > today)),
        ),
      )
    : null;
  return {
    receivedActual: receivedActual / 100,
    expectedIncome: (received - receivedActual) / 100,
    nextPayday,
    billsBeforePayday:
      billsBeforePayday === null ? null : billsBeforePayday / 100,
    spending,
    bills,
    income,
    spent: spent / 100,
    due: due / 100,
    received: received / 100,
    left: (received - spent - due) / 100,
  };
}
