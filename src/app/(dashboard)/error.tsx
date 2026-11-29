"use client";

import { useTransition } from "react";

export default function DashboardError({ retry }: { retry: () => void }) {
  const [pending, startTransition] = useTransition();

  return (
    <section className="mx-auto max-w-lg rounded-2xl border border-border bg-white p-6 text-center sm:p-8" role="alert">
      <h1 className="text-xl font-semibold text-text">This page could not load</h1>
      <p className="mt-2 text-sm text-text-light">Check your connection and try again.</p>
      <button type="button" className="btn-primary mt-5 min-h-11" disabled={pending} onClick={() => startTransition(retry)}>
        {pending ? "Trying again…" : "Try again"}
      </button>
    </section>
  );
}
