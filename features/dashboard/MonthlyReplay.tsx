"use client";

import { useState } from "react";
import { Modal } from "@mantine/core";
import { IconPlayerPlayFilled, IconArrowRight } from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";
import { useCurrencyFormatter } from "@/components/preferences/PreferencesProvider";
import type { DashboardViewModel } from "@/lib/dashboard";
import styles from "./DashboardOverview.module.css";

export function MonthlyReplay({model}: { model: DashboardViewModel }) {
  const [index,setIndex] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const money = useCurrencyFormatter();
  const largest = model.categories[0];
  const scenes = [
    ["Income",model.income,"Recorded household income for "+model.month],
    ["Spending",model.spending,"Against a "+money.format(model.planned)+" monthly budget"],
    ...(largest && largest.value > 0 ? [["Top category",largest.value,largest.name+" · "+Math.round(largest.value/model.spending*100)+"% of spending"]] : []),
    [model.leftToSpend < 0 ? "Over budget" : "Remaining",Math.abs(model.leftToSpend),model.daysLeft ? model.daysLeft+" days left in the month" : "Month complete"],
  ];
  const current = index ?? 0;
  const [label,amount,caption] = scenes[current] ?? scenes[0];
  const next = () => setIndex(current+1 < scenes.length ? current+1 : null);
  return <>
    <button className={styles.replay} onClick={()=>setIndex(0)}><IconPlayerPlayFilled size={13}/>Month in review</button>
    <Modal opened={index !== null} onClose={()=>setIndex(null)} centered title={model.month} radius="24px">
      <div className={styles.story} data-step={current}>
        <div>{scenes.map((scene,i)=><i key={scene[0]} data-lit={i<=current}/>)}</div>
        <motion.section key={current} aria-live="polite" drag={reduced ? false : "x"} dragConstraints={{left:0,right:0}}
          onDragEnd={(_,info)=>{if(info.offset.x < -50) next(); else if(info.offset.x > 50) setIndex(Math.max(0,current-1))}}
          initial={reduced ? false : {opacity:.2,scale:.89,y:20}} animate={{opacity:1,scale:1,y:0}} transition={{type:"spring",bounce:.22,duration:.52}}>
          <span>{label}</span><strong>{money.format(Number(amount))}</strong><p>{caption}</p>
        </motion.section>
        <footer><button disabled={!current} onClick={()=>setIndex(current-1)}>Back</button><button onClick={next}>{current === scenes.length-1 ? "Done" : "Next"} <IconArrowRight size={16}/></button></footer>
      </div>
    </Modal>
  </>;
}
