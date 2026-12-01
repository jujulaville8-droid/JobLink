"use client";

import { useEffect, useRef } from "react";

/**
 * A one-time celebration (Magic UI-style confetti) when it mounts. The confetti
 * library loads only here, so it costs nothing on other pages, and people who
 * ask for reduced motion don't get it. It draws on its own canvas without a
 * worker, because the site's content security policy does not allow blob workers.
 */
export default function ConfettiBurst() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // No 2D canvas (old browser, test environment) or reduced motion: no confetti.
    if (!canvas.current?.getContext?.("2d") || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let cancelled = false;
    let reset: (() => void) | undefined;
    const timers: number[] = [];
    void import("canvas-confetti").then(({ default: confetti }) => {
      if (cancelled || !canvas.current) return;
      const fire = confetti.create(canvas.current, { resize: true, useWorker: false });
      reset = () => fire.reset();
      const colors = ["#0d7377", "#14919b", "#e8973e", "#f6d7b0", "#bfe3e0"];
      // A celebration must never break the success screen.
      const shoot = (options: Parameters<typeof fire>[0]) => { try { void fire(options)?.catch?.(() => {}); } catch { /* ignore */ } };
      shoot({ particleCount: 70, spread: 70, startVelocity: 45, angle: 60, origin: { x: 0.15, y: 0.7 }, colors });
      shoot({ particleCount: 70, spread: 70, startVelocity: 45, angle: 120, origin: { x: 0.85, y: 0.7 }, colors });
      timers.push(window.setTimeout(() => shoot({ particleCount: 90, spread: 100, origin: { y: 0.6 }, colors }), 250));
    }).catch(() => {});
    return () => { cancelled = true; timers.forEach((t) => window.clearTimeout(t)); reset?.(); };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] h-full w-full" />;
}
