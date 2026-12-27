import { auth } from "@clerk/nextjs/server";
import { readSchedule } from "@/features/planner/schedule-actions";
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
  const { orgId, userId } = await auth.protect();
  const workspace = orgId + ":" + userId;
  const start =
    String(period.year) + "-" + String(period.month).padStart(2, "0") + "-01";
  const end =
    start.slice(0, -2) +
    String(new Date(period.year, period.month, 0).getDate());
  const [budget, upcoming, commitments] = await Promise.all([
    getBudgetMonth(period.year, period.month),
    getUpcomingPayments(period.year, period.month).catch(() => null),
    readSchedule(workspace, start, end).catch(() => null),
  ]);
  return (
    <Money
      key={budget.id}
      period={period}
      workspace={workspace}
      commitments={commitments}
      budget={budget}
      upcoming={upcoming}
      today={new Date().toISOString().slice(0, 10)}
    />
  );
}
