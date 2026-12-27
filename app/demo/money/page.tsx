"use client";
import { demoPayments } from "@/lib/demo/payments";
import { use } from "react";
import { Money } from "@/features/planner/Money";
import { useDemoLedger } from "@/components/demo/demoLedger";
import { parseMonthSelection } from "@/lib/helpers/monthSelection";
import { demoDay } from "@/features/planner/model";

export default function DemoMoney({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const q = use(searchParams);
  const period = parseMonthSelection(q.year, q.month, { year: 2026, month: 8 });
  const key = period.year + "-" + period.month;
  const ledger = useDemoLedger(key);
  const month = new Date(period.year, period.month - 1, 1).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric" },
  );
  return (
    <Money
      key={key}
      base="/demo"
      today={demoDay}
      budget={{ ...ledger, month }}
      period={period}
      upcoming={demoPayments(ledger, key)}
    />
  );
}
