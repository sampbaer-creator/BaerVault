"use client";

import { Drawer } from "@mantine/core";
import { IconDots, IconBuildingBank, IconTargetArrow, IconChartLine, IconUsers, IconSettings, IconRepeat, IconChartPie } from "@tabler/icons-react";
import Link from "next/link";
import { useState } from "react";
import { type MonthSelection, withMonth } from "@/lib/helpers/monthSelection";

const destinations = [
  ["/accounts", "Accounts", IconBuildingBank],
  ["/accounts?tab=goals", "Goals", IconTargetArrow],
  ["/accounts?tab=investments", "Investments", IconChartLine],
  ["/budget?tab=cash-flow", "Cash flow", IconChartPie],
  ["/transactions?tab=recurring", "Recurring", IconRepeat],
  ["/household", "Household", IconUsers],
  ["/settings", "Settings", IconSettings],
] as const;

export function MoreMenu({demo=false, month, active, buttonRef}: {demo?:boolean; month?:MonthSelection; active:boolean; buttonRef?:(node:HTMLButtonElement | null)=>void}) {
  const [open,setOpen] = useState(false);
  return <>
    <button ref={buttonRef} type="button" className="vault-more" data-active={active} onClick={()=>setOpen(true)} aria-expanded={open}><IconDots size={20}/>More</button>
    <Drawer opened={open} onClose={()=>setOpen(false)} position="bottom" title="More" size="min(415px, 90dvh)" radius="24px 24px 0 0">
      <div className="vault-menu">{destinations.map(([path,label,Icon])=>
        <Link key={path} href={demo ? "/demo"+path : month ? withMonth(path,month) : path} onClick={()=>setOpen(false)}><Icon size={22}/>{label}</Link>
      )}</div>
    </Drawer>
  </>;
}
