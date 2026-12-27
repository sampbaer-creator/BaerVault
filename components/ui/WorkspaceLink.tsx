"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { isLocalPlannerNavigation } from "@/lib/helpers/plannerNavigation";

function PendingLink() {
  const { pending } = useLinkStatus();
  return (
    <span
      className="bv-link-pending"
      data-pending={pending}
      aria-hidden="true"
    />
  );
}

type Props = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & {
  href: string;
  showPending?: boolean;
};

/** Make already-mounted planner views as immediate as native app tabs. */
export function WorkspaceLink({
  href,
  children,
  prefetch,
  showPending = false,
  ...props
}: Props) {
  const pathname = usePathname();
  const local = isLocalPlannerNavigation(pathname, href);
  return (
    <Link
      {...props}
      href={href}
      prefetch={local ? false : prefetch}
      onNavigate={(event) => {
        // Next's onNavigate excludes external links and modified/new-tab clicks.
        if (!isLocalPlannerNavigation(window.location.pathname, href)) return;
        event.preventDefault();
        if (window.location.pathname + window.location.search !== href) {
          // Next integrates native history with useSearchParams and back/forward.
          window.history.pushState(null, "", href);
          window.scrollTo(0, 0);
        }
      }}
    >
      {children}
      {showPending && <PendingLink />}
    </Link>
  );
}
