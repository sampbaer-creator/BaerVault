"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

/** Keep month selection and open the existing form immediately on the budget tab. */
export function PurchaseLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={undefined} onNavigate={event => {
    const url = new URL(window.location.href);
    if (!["/budget", "/demo/budget"].includes(url.pathname) || url.searchParams.get("tab") === "cash-flow") return;
    event.preventDefault();
    url.searchParams.set("add", "purchase");
    window.history.pushState(null, "", url.pathname + url.search);
  }} />;
}
