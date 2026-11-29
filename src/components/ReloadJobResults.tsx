"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export default function ReloadJobResults() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
      className="mt-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-red-800 underline focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      {pending ? "Loading jobs…" : "Try again"}
    </button>
  );
}
