import type { BudgetMonth } from "./finance";
import type { UpcomingPayment } from "@/lib/helpers/recurring";
import { demoDay } from "@/features/planner/model";

const estimates: UpcomingPayment[] = [
  {
    id: "power",
    name: "Electric bill",
    amount: 128,
    date: "2026-08-24",
    estimated: true,
  },
  {
    id: "internet",
    name: "Internet",
    amount: 79,
    date: "2026-08-27",
    estimated: true,
  },
];

export function demoPayments(ledger: BudgetMonth, key = "2026-8") {
  const purchases = ledger.categories.flatMap((c) => c.purchases);
  const scheduled = purchases
    .filter((p) => p.date > demoDay)
    .map((p) => ({
      id: p.id,
      name: p.description,
      amount: p.amount,
      date: p.date,
      estimated: false,
    }));
  const pending =
    key === "2026-8"
      ? estimates.filter(
          (bill) =>
            !purchases.some(
              (p) =>
                p.description.trim().toLowerCase() === bill.name.toLowerCase(),
            ),
        )
      : [];
  return [...scheduled, ...pending].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}
