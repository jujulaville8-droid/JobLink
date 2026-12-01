"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";

export const NAVIGATION_START_EVENT = "jl:navigation-start";

/** Start the top progress bar for a navigation that is not a plain link tap. */
export function startNavigationProgress(href?: string) {
  if (typeof window === "undefined") return;
  if (href) {
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;
  }
  window.dispatchEvent(new Event(NAVIGATION_START_EVENT));
}

/** useRouter, but push() also starts the progress bar (buttons, filters, search boxes). */
export function useProgressRouter() {
  const router = useRouter();
  return useMemo(() => ({
    ...router,
    push: (...args: Parameters<typeof router.push>) => {
      startNavigationProgress(args[0]);
      router.push(...args);
    },
  }), [router]);
}
