"use client";
import { demoPayments } from "@/lib/demo/payments";
import { useDemoLedger } from "@/components/demo/demoLedger";
import { DashboardOverview } from "@/features/dashboard/DashboardOverview";
import { createDashboardViewModel } from "@/features/dashboard/dashboardViewModel";
import { demoFinancialAccounts } from "@/lib/demo/accounts";
import { investmentAccounts } from "@/lib/demo/investmentData";
import { demoSavingsGoals } from "@/lib/demo/mockGoals";

export default function DemoPage() {
  const ledger = useDemoLedger();
  return (
    <DashboardOverview
      model={createDashboardViewModel(
        ledger,
        investmentAccounts,
        demoFinancialAccounts,
        demoPayments(ledger),
        demoSavingsGoals,
        { year: 2026, month: 8, today: new Date(2026, 7, 20) },
        0,
      )}
      basePath="/demo"
      members={[
        { userId: "demo-sam", name: "Sam", imageUrl: "" },
        { userId: "demo-bailey", name: "Bailey", imageUrl: "" },
      ]}
    />
  );
}
