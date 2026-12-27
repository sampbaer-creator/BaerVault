import { Money } from "@/features/planner/Money";
import { getBudgetMonth } from "@/lib/data/budgets";
import { getUpcomingPayments } from "@/lib/data/recurring";
import { parseMonthSelection } from "@/lib/helpers/monthSelection";

export default async function MoneyPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const q = await searchParams;
  const period = parseMonthSelection(q.year, q.month);
  const [budget, upcoming] = await Promise.all([
    getBudgetMonth(period.year, period.month),
    getUpcomingPayments(period.year, period.month).catch(() => null),
  ]);
  return (
    <Money
      key={budget.id}
      period={period}
      budget={budget}
      upcoming={upcoming}
      today={new Date().toISOString().slice(0, 10)}
    />
  );
}
