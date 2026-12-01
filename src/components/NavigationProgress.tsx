"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const GIVE_UP_MS = 8_000;

/**
 * A thin bar at the top that starts the moment someone taps a link or submits a
 * search, and finishes when the new page arrives. Public pages have no loading
 * screens (a streamed loading shell would turn missing jobs into 200s), so this is
 * the immediate "something is happening" signal. The new dashboard has its own bar.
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
      if (document.querySelector(".gw-shell")) return;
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
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
      clear();
    };
  }, []);

  if (state === "idle") return null;
  return <div className="nav-progress" data-state={state} role="presentation" aria-hidden="true" />;
}
