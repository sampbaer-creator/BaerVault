"use client";

import { Drawer } from "@mantine/core";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import styles from "./DemoGoals.module.css";

const seedGoals = [
  { name: "Emergency Fund", target: "Nov 2026", savedAmount: 15000, targetAmount: 18000, saved: "$15,000", detail: "of $18,000 · $3,000 to go", monthly: "$500/mo", progress: 83, color: "var(--chart-primary)" },
  { name: "House Down Payment", target: "Dec 2027", savedAmount: 28400, targetAmount: 60000, saved: "$28,400", detail: "of $60,000 · $31,600 to go", monthly: "$1,200/mo", progress: 47, color: "var(--chart-secondary)" },
  { name: "New Car", target: "Mar 2027", savedAmount: 6200, targetAmount: 12000, saved: "$6,200", detail: "of $12,000 · $5,800 to go", monthly: "$400/mo", progress: 52, color: "var(--app-accent)" },
  { name: "Trip to Japan", target: "Sep 2026", savedAmount: 3100, targetAmount: 5000, saved: "$3,100", detail: "of $5,000 · $1,900 to go", monthly: "$300/mo", progress: 62, color: "var(--money-positive)" },
  { name: "Home Renovation", target: "2028", savedAmount: 4800, targetAmount: 20000, saved: "$4,800", detail: "of $20,000 · $15,200 to go", monthly: "$350/mo", progress: 24, color: "var(--brand-gold)" },
  { name: "Retirement", target: "2050", savedAmount: 148000, targetAmount: 500000, saved: "$148,000", detail: "of $500,000 · $352,000 to go", monthly: "$1,500/mo", progress: 30, color: "var(--chart-tertiary)" },
];

export function DemoGoals() {
  const money = useCurrencyFormatter();
  const addAction = useSearchParams().get("add");
  const [goals, setGoals] = useState(seedGoals);
  const [open, setOpen] = useState(addAction === "goal");
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  function addGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(target);
    if (!name.trim() || !Number.isFinite(amount) || amount <= 0) return;
    setGoals((current) => [{ name: name.trim(), target: "New", savedAmount: 0, targetAmount: amount, saved: money.format(0), detail: `of ${money.format(amount)} · ${money.format(amount)} to go`, monthly: "Set a contribution", progress: 0, color: "var(--app-accent)" }, ...current]);
    setName(""); setTarget(""); setOpen(false);
  }
  return <div className={styles.page}>
    <header className="workspace-heading"><div><h1>Goals</h1><p>Track progress toward your savings targets.</p></div><button className={styles.addGoalButton} type="button" onClick={() => setOpen(true)}>Add goal</button></header>
    <div className={styles.metrics}><Metric label="Total saved" value={money.format(goals.reduce((sum, goal) => sum + goal.savedAmount, 0))} /><Metric label="Combined target" value={money.format(goals.reduce((sum, goal) => sum + goal.targetAmount, 0))} /><Metric label="Goals" value={String(goals.length)} /></div>
    <section className={styles.goalsGrid} aria-label="Savings goals">{goals.map((goal) => <article className={styles.goal} key={goal.name}>
      <div className={styles.goalHead}><div className={styles.ring} data-animate-ring-progress style={{ "--progress": `${goal.progress}%`, "--ring": goal.color } as React.CSSProperties}><strong>{goal.progress}%</strong></div><div><h2>{goal.name}</h2><span className={styles.goalMeta}>Target {goal.target}</span></div></div>
      <p className={styles.goalValue}><strong>{money.format(goal.savedAmount)}</strong></p><span className={styles.goalMeta}>{money.format(goal.targetAmount)} target · {money.format(goal.targetAmount-goal.savedAmount)} remaining</span>
      <div className={styles.goalFooter}><span>{goal.monthly}</span><span className={styles.status}>On track</span></div>
    </article>)}</section>
    <Drawer opened={open} onClose={() => setOpen(false)} position="bottom" title="Add goal" closeButtonProps={{"aria-label":"Close add goal"}}><form className={styles.addGoalForm} onSubmit={addGoal}><label>Goal name<input required value={name} onChange={(event) => setName(event.target.value)} /></label><label>Target amount<input required type="number" min="0.01" step="0.01" inputMode="decimal" value={target} onChange={(event) => setTarget(event.target.value)} /></label><button type="submit">Add goal</button></form></Drawer>
  </div>;
}
function Metric({ label, value, positive }: { label: string; value: string; positive?: boolean }) { return <div className={styles.metric}><span>{label}</span><strong className={positive ? styles.positive : ""}>{value}</strong></div>; }

