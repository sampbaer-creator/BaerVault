"use client";
import {
  IconCalendarEvent,
  IconHeart,
  IconHome,
  IconWallet,
  IconNotebook,
  IconPlus,
  IconSun,
  IconMoon,
  IconX,
  IconSearch,
} from "@tabler/icons-react";
import Link from "next/link";
import { WorkspaceLink } from "@/components/ui/WorkspaceLink";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { Atmosphere } from "@/features/appearance/Atmosphere";
import { OfflineProvider } from "./OfflineProvider";
import { Composer } from "@/features/assistant/Composer";
import { ProfileMenu } from "@/components/ui/ProfileMenu";
import { PurchaseLink } from "@/components/ui/PurchaseLink";
import { usePreferences } from "@/components/preferences/PreferencesProvider";
import { BaerVaultLogo } from "@/components/brand/BaerVaultLogo";
import {
  parseExplicitMonthSelection,
  monthQuery,
} from "@/lib/helpers/monthSelection";

export const areas = [
  {
    label: "Day",
    icon: IconCalendarEvent,
    views: ["Today", "Tasks", "Calendar", "Work", "Focus"],
  },
  {
    label: "Health",
    icon: IconHeart,
    views: ["Habits", "Self-care", "Supplements", "Fitness"],
  },
  {
    label: "Home",
    icon: IconHome,
    views: ["Groceries", "Meals", "Household", "Goals"],
  },
  {
    label: "Budget",
    icon: IconWallet,
    views: ["Money", "Budget", "Transactions", "Accounts", "Overview"],
  },
  { label: "Notes", icon: IconNotebook, views: ["Notebook", "Vision board"] },
];
export function ThemeToggle() {
  const { update } = usePreferences();
  return (
    <button
      className="bv-icon"
      aria-label="Switch theme"
      onClick={() =>
        update({
          theme:
            document.documentElement.dataset.theme === "dark"
              ? "light"
              : "dark",
        })
      }
    >
      <IconMoon size={19} />
      <IconSun size={20} />
    </button>
  );
}
const routes: Record<string, string> = {
  Money: "/money",
  Budget: "/budget",
  Overview: "/overview",
  Transactions: "/transactions",
  Accounts: "/accounts",
  Household: "/household",
  Goals: "/accounts?tab=goals",
};
export function plannerHref(demo: boolean, view: string) {
  return (
    (demo ? "/demo" : "/dashboard") + ("?view=" + encodeURIComponent(view))
  );
}
function FrameNav({
  demo,
  reviewBadge,
}: {
  demo: boolean;
  reviewBadge?: React.ReactNode;
}) {
  const { preferences } = usePreferences();
  const base = demo ? "/demo" : "";
  const path = usePathname().slice(base.length);
  const query = useSearchParams();
  const month = parseExplicitMonthSelection(
    query.get("year"),
    query.get("month"),
  );
  const active =
    (path === "/accounts" && query.get("tab") === "goals"
      ? "Goals"
      : Object.keys(routes).find((k) => routes[k] === path)) ??
    query.get("view") ??
    preferences.defaultDay;
  const section = path === "/settings" ? undefined : areas.find((a) => a.views.includes(active)) ?? areas[0];
  const link = (v: string) =>
    routes[v]
      ? base +
        routes[v] +
        (month ? (routes[v].includes("?") ? "&" : "?") + monthQuery(month) : "")
      : plannerHref(demo, v);
  const tab = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const a = tab.current;
    if (a && a.parentElement)
      a.parentElement.scrollLeft =
        a.offsetLeft - a.parentElement.offsetLeft - 12;
  }, [active]);
  return (
    <div className="bv-chrome" data-area={section?.label}>
      <header className="bv-top">
        <WorkspaceLink href={demo ? "/" : "/dashboard"}>
          <BaerVaultLogo />
        </WorkspaceLink>
        <nav aria-label="Main" className="bv-nav">
          {areas.map(({ label, icon: Icon, views }) => (
            <WorkspaceLink
              showPending
              key={label}
              aria-current={section?.label === label ? "page" : undefined}
              href={link(label === "Day" ? preferences.defaultDay : views[0])}
            >
              <Icon size={18} />
              {label}
            </WorkspaceLink>
          ))}
        </nav>
        <div className="bv-tools">
          {demo && (
            <Link className="bv-exit" href="/" aria-label="Exit demo">
              Demo <IconX size={13} />
            </Link>
          )}
          <WorkspaceLink
            className="bv-icon"
            aria-label="Search planner"
            href={plannerHref(demo, "Search")}
          >
            <IconSearch size={20} />
          </WorkspaceLink>
          <ThemeToggle />
          <ProfileMenu demo={demo} />
        </div>
      </header>
      {section && <div className="bv-sub">
        <nav aria-label="Sections">
          {section.views.map((v) => (
            <WorkspaceLink
              showPending
              ref={active === v ? tab : null}
              aria-current={active === v ? "page" : undefined}
              href={link(v)}
              key={v}
            >
              {v}
              {v === "Transactions" ? reviewBadge : null}
            </WorkspaceLink>
          ))}
        </nav>
        {section?.label === "Budget" && (
          <PurchaseLink
            className="bv-btn"
            href={link("Budget") + (month ? "&" : "?") + "add=purchase"}
            aria-label="Add purchase"
          >
            <IconPlus size={18} />
            <span>Purchase</span>
          </PurchaseLink>
        )}
      </div>}
    </div>
  );
}
export function Frame({
  demo = false,
  children,
  reviewBadge,
  workspace = "demo",
}: {
  demo?: boolean;
  children: React.ReactNode;
  reviewBadge?: React.ReactNode;
  workspace?: string;
}) {
  return (
    <div className="bv-frame">
      <Atmosphere />
      <a className="bv-skip" href="#main-content">
        Skip to content
      </a>
      <Suspense>
        <FrameNav demo={demo} reviewBadge={reviewBadge} />
      </Suspense>
      <OfflineProvider key={workspace} workspace={workspace} demo={demo}>
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <Suspense>
          <Composer key={workspace} workspace={workspace} demo={demo} />
        </Suspense>
      </OfflineProvider>
    </div>
  );
}
