"use client";
import { demoPayments } from "@/lib/demo/payments";
import { parseMonthSelection } from "@/lib/helpers/monthSelection";
import { use } from "react";
import { TransactionsWorkspace } from "@/features/transactions/TransactionsWorkspace";
import { useDemoLedger } from "@/components/demo/demoLedger";
import { RecurringWorkspace } from "@/features/recurring/RecurringWorkspace";
import { SectionTabs } from "@/components/ui/SectionTabs";
import {
  selectedTab,
  transactionTabs,
  type SectionQuery,
} from "@/lib/helpers/sectionNavigation";

export default function DemoTransactionsPage({
  searchParams,
}: {
  searchParams: Promise<SectionQuery>;
}) {
  const query = use(searchParams);
  const tab = selectedTab(
    query.tab,
    transactionTabs.map(({ value }) => value),
    "transactions",
  );
  const tabs = (
    <SectionTabs
      basePath="/demo/transactions"
      active={tab}
      tabs={transactionTabs}
      year={typeof query.year === "string" ? query.year : undefined}
      month={typeof query.month === "string" ? query.month : undefined}
    />
  );
  const period = parseMonthSelection(query.year, query.month, {
    year: 2026,
    month: 8,
  });
  const key = period.year + "-" + period.month;
  const ledger = useDemoLedger(key);
  const month = {
    ...ledger,
    month: new Date(period.year, period.month - 1, 1).toLocaleDateString(
      "en-US",
      { month: "long", year: "numeric" },
    ),
  };

  if (tab === "recurring")
    return (
      <>
        {tabs}
        <RecurringWorkspace
          month={month}
          upcoming={demoPayments(ledger, key)}
          today="2026-08-20"
        />
      </>
    );
  return (
    <>
      {tabs}
      <TransactionsWorkspace
        initialMonth={month}
        period={period}
        selectedMonth={period}
        key={key}
        members={[
          { userId: "demo-sam", name: "Sam", imageUrl: "" },
          { userId: "demo-bailey", name: "Bailey", imageUrl: "" },
        ]}
      />
    </>
  );
}
