"use client";
import { demoPayments } from "@/lib/demo/payments";
import { useDemoLedger } from "@/components/demo/demoLedger";
import { Planner } from "@/features/planner/Planner";
export default function DemoPage() {
  const budget = useDemoLedger();
  return (
    <Planner
      workspace="demo"
      initial={[]}
      budget={budget}
      upcoming={demoPayments(budget)}
      period={{ year: 2026, month: 8 }}
    />
  );
}
