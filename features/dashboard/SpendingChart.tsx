"use client";

import { useId, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import type { DashboardViewModel } from "@/lib/dashboard";
import styles from "./DashboardOverview.module.css";

export function SpendingChart({model}: {model: DashboardViewModel}) {
  const money = useCurrencyFormatter();
  const gradient = useId();
  const reduced = useReducedMotion();
  const [cursor, setCursor] = useState<number | null>(null);
  const days = model.daily ?? [];
  const count = days.length;
  const end = Math.max(0, count - Math.max(0, model.daysLeft - 1), days.reduce((last, value, i) => value ? i + 1 : last, 0));
  const index = Math.min(end, cursor ?? end);
  const totals = [0];
  for (const amount of days) totals.push(totals[totals.length - 1] + amount);
  const scale = Math.max(model.planned, model.spending, 1);
  const x = (day: number) => 500 * day / count;
  const y = (value: number) => 132 - 122 * value / scale;
  const path = totals.slice(0, end + 1).map((value, day) => (day ? "L" : "M") + x(day) + " " + y(value)).join(" ");
  if (!count) return null;
  return <div className={styles.chart}>
    <div><span>{cursor === null ? "Spent" : "Day " + index} <b>{money.format(totals[index])}</b></span>
      <span>Plan <b>{money.format(cursor === null ? model.planned : model.planned * index / count)}</b></span></div>
    <div className={styles.plot}>
      <svg viewBox="0 0 500 140" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor="#ff8735" stopOpacity=".44"/><stop offset="1" stopColor="#ff8735" stopOpacity="0"/></linearGradient></defs>
        {[10,51,92,132].map(h=><path key={h} d={"M0 "+h+"h500"} stroke="#ffffff20"/>)}
        <path d={"M0 132 L500 "+y(model.planned)} stroke="#9bd9ff" strokeDasharray="6 6" strokeWidth="2"/>
        <motion.path d={path+" L"+x(end)+" 132 Z"} fill={"url(#"+gradient+")"} initial={reduced ? false : {opacity:.5}} animate={{opacity:1}} transition={{duration:.55}}/>
        <path d={path} fill="none" stroke="#e08445" strokeWidth="2"/>
        <motion.path d={path} fill="none" stroke="#ff9349" strokeWidth="3.4" strokeLinejoin="round" initial={reduced ? false : {pathLength:.18}} animate={{pathLength:1}} transition={{duration:.65,ease:"easeOut"}}/>
        <path d={"M"+x(index)+" "+y(totals[index])+"V132"} stroke="#ffd6a5" strokeDasharray="3 4"/>
      </svg>
      <i style={{left:x(index)/5+"%",top:y(totals[index])/1.4+"%"}}/>
      <input type="range" aria-label="Cumulative spending by day" aria-valuetext={"Day "+index+", "+money.format(totals[index])} min={0} max={end} value={index} onChange={e=>setCursor(Number(e.target.value))} onPointerUp={()=>setCursor(null)} onPointerCancel={()=>setCursor(null)} onBlur={()=>setCursor(null)} />
    </div>
    <footer>{[1,8,15,22,count].map(day=><span key={day}>{day}</span>)}</footer>
  </div>;
}
