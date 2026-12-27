import { auth } from "@clerk/nextjs/server";
import { readPlanner } from "@/features/planner/actions";
import { Planner } from "@/features/planner/Planner";
import { getUpcomingPayments } from "@/lib/data/recurring";
import { getBudgetMonth } from "@/lib/data/budgets";
import { currentMonth } from "@/lib/helpers/monthSelection";

export default async function DashboardPage() {
  const { year, month } = currentMonth();
  const [{ userId, orgId }, items, budget, upcoming] = await Promise.all([
    auth.protect(),
    readPlanner().catch(() => null),
    getBudgetMonth(year, month).catch(() => null),
    getUpcomingPayments(year, month).catch(() => null),
  ]);
  const workspace = orgId + ":" + userId;
  return (
    <Planner
      key={workspace}
      workspace={workspace}
      initial={items}
      budget={budget}
      upcoming={upcoming}
      period={{ year, month }}
    />
  );
}
