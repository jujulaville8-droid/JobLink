"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAVIGATION_START_EVENT } from "@/lib/progress-router";

const GIVE_UP_MS = 8_000;

/**
 * A thin bar at the top that starts the moment someone taps a link or submits a
 * search, and finishes when the new page arrives. Public pages have no loading
 * screens (a streamed loading shell would turn missing jobs into 200s), so this is
 * the immediate "something is happening" signal, on every page including the dashboard.
 * Buttons and filters that navigate in code start it through useProgressRouter().
 */
export default function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const timers = useRef<number[]>([]);
  const url = `${pathname}?${search}`;
  const [previousUrl, setPreviousUrl] = useState(url);
  // The URL changed: the new page is in. Finish the bar (during render, like
  // useNavigationFeedback, so there is no extra effect pass).
  if (previousUrl !== url) {
    setPreviousUrl(url);
    if (state === "loading") setState("done");
  }

  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };

  // Fade out after finishing.
  useEffect(() => {
    if (state !== "done") return;
    const t = window.setTimeout(() => setState("idle"), 320);
    return () => window.clearTimeout(t);
  }, [state]);

  useEffect(() => {
    const start = () => {
      clear();
      setState("loading");
      timers.current.push(window.setTimeout(() => setState("idle"), GIVE_UP_MS));
    };
    const onClick = (event: MouseEvent) => {
      // Not checking defaultPrevented: next/link always prevents the default and navigates itself.
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || !anchor.href || anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // same page or #hash
      start();
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement | null;
      if (!form || (form.method || "get").toLowerCase() !== "get" || !form.action) return;
      if (new URL(form.action, location.href).origin !== location.origin) return;
      start();
    };
    // Capture phase: some panels stop click propagation before it reaches the document.
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit);
    window.addEventListener(NAVIGATION_START_EVENT, start);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener(NAVIGATION_START_EVENT, start);
      clear();
    };
  }, []);

  if (state === "idle") return null;
  return <div className="nav-progress" data-state={state} role="presentation" aria-hidden="true" />;
}
