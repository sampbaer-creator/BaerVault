import { TransactionsWorkspace } from "@/features/transactions/TransactionsWorkspace";
import { getBudgetMonth } from "@/lib/data/budgets";
import {
  parseExplicitMonthSelection,
  parseMonthSelection,
} from "@/lib/helpers/monthSelection";
import { getUpcomingPayments } from "@/lib/data/recurring";
import { RecurringWorkspace } from "@/features/recurring/RecurringWorkspace";
import { SectionTabs } from "@/components/ui/SectionTabs";
import {
  selectedTab,
  transactionTabs,
  type SectionQuery,
} from "@/lib/helpers/sectionNavigation";
import { getTransactionsToReview } from "@/lib/data/bankTransactions";
import {
  getHouseholdMembers,
  type HouseholdMember,
} from "@/lib/data/households";
import type { ReviewQueueItem } from "@/lib/helpers/reviewQueue";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<SectionQuery>;
}) {
  const query = await searchParams;
  const selected = parseMonthSelection(query.year, query.month);
  const tab = selectedTab(
    query.tab,
    transactionTabs.map(({ value }) => value),
    "transactions",
  );
  const tabs = (
    <SectionTabs
      basePath="/transactions"
      active={tab}
      tabs={transactionTabs}
      year={selected.year}
      month={selected.month}
    />
  );
  const explicitSelection = parseExplicitMonthSelection(
    query.year,
    query.month,
  );
  const monthPromise = getBudgetMonth(selected.year, selected.month);
  if (tab === "recurring") {
    const [month, upcoming] = await Promise.all([
      monthPromise,
      getUpcomingPayments(selected.year, selected.month),
    ]);
    return (
      <>
        {tabs}
        <RecurringWorkspace month={month} upcoming={upcoming} />
      </>
    );
  }
  // Optional enrichment runs concurrently with the primary ledger read.
  const [month, reviewTransactions, members] = await Promise.all([
    monthPromise,
    getTransactionsToReview(selected.year, selected.month).catch(
      (): ReviewQueueItem[] => [],
    ),
    getHouseholdMembers().catch((): HouseholdMember[] => []),
  ]);
  return (
    <>
      {tabs}
      <TransactionsWorkspace
        initialMonth={month}
        selectedMonth={explicitSelection}
        reviewTransactions={reviewTransactions}
        period={selected}
        members={members}
      />
    </>
  );
}
