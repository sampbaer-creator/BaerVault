"use client";
import { use } from "react";
import { TransactionsWorkspace } from "@/features/transactions/TransactionsWorkspace";
import { useDemoLedger } from "@/components/demo/demoLedger";
import { RecurringWorkspace } from "@/features/recurring/RecurringWorkspace";
import { SectionTabs } from "@/components/ui/SectionTabs";
import { selectedTab, transactionTabs, type SectionQuery } from "@/lib/helpers/sectionNavigation";

export default function DemoTransactionsPage({ searchParams }: { searchParams: Promise<SectionQuery> }) {
  const query = use(searchParams);
  const tab = selectedTab(query.tab, transactionTabs.map(({ value }) => value), "transactions");
  const tabs = <SectionTabs basePath="/demo/transactions" active={tab} tabs={transactionTabs} year={typeof query.year === "string" ? query.year : undefined} month={typeof query.month === "string" ? query.month : undefined} />;
  const month = useDemoLedger();

  if (tab === "recurring") return <>{tabs}<RecurringWorkspace month={month} /></>;
  return <>{tabs}<TransactionsWorkspace initialMonth={month} period={{ year: 2026, month: 8 }} members={[{ userId: "demo-sam", name: "Sam", imageUrl: "" }, { userId: "demo-bailey", name: "Bailey", imageUrl: "" }]} /></>;
}
