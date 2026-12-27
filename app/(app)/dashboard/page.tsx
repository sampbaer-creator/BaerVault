import { auth } from "@clerk/nextjs/server";
import { readPlanner } from "@/features/planner/actions";
import { Planner } from "@/features/planner/Planner";
import { getBudgetMonth } from "@/lib/data/budgets";
import { currentMonth } from "@/lib/helpers/monthSelection";

export default async function DashboardPage() {
  const { year, month } = currentMonth();
  const [{ userId, orgId }, items, budget] = await Promise.all([
    auth.protect(),
    readPlanner().catch(() => null),
    getBudgetMonth(year, month).catch(() => null),
  ]);
  const workspace = orgId + ":" + userId;
  return (
    <Planner
      key={workspace}
      workspace={workspace}
      initial={items}
      budget={budget}
    />
  );
}
