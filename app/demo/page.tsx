"use client";
import { useDemoLedger } from "@/components/demo/demoLedger";
import { Planner } from "@/features/planner/Planner";
export default function DemoPage() {
  return <Planner workspace="demo" initial={[]} budget={useDemoLedger()} />;
}
