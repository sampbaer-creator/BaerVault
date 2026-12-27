import { readSchedule } from "@/features/planner/schedule-actions";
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
  const start = year + "-" + String(month).padStart(2, "0") + "-01";
  const commitments = await readSchedule(
    workspace,
    start,
    start.slice(0, -2) + String(new Date(year, month, 0).getDate()),
  ).catch(() => null);
  return (
    <Planner
      key={workspace}
      workspace={workspace}
      commitments={commitments}
      initial={items}
      budget={budget}
      upcoming={upcoming}
      period={{ year, month }}
    />
  );
}
