"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};

/**
 * Clerk's components render nothing on the server, but render a container
 * straight away in the browser when its script is already cached. Waiting for
 * hydration keeps both first renders the same.
 */
export function AfterHydration({ children }: { children: ReactNode }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? children : null;
}
