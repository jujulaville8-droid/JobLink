"use client";

import Link from "next/link";

type ApplyState = "apply" | "login" | "not-seeker" | "applied" | "closed" | "profile-incomplete";

interface ApplyButtonProps {
  jobId: string;
  inDashboard?: boolean;
  state: ApplyState;
  /** "primary" is the default teal treatment. */
  tone?: "warm" | "primary";
}

export default function ApplyButton({ jobId, state, tone = "primary", inDashboard = false }: ApplyButtonProps) {
  const href = `${inDashboard ? "/browse-jobs" : "/jobs"}/${jobId}/apply`;
  const actionClass = tone === "primary" ? "btn-primary" : "btn-warm";
  if (state === "closed") {
    return (
      <span className="flex w-full items-center justify-center rounded-button bg-gray-100 px-5 py-3 text-base font-semibold text-text-muted cursor-not-allowed">
        Applications Closed
      </span>
    );
  }

  if (state === "applied") {
    return (
      <span className="flex w-full items-center justify-center rounded-button bg-primary/10 px-5 py-3 text-base font-semibold text-primary">
        <svg className="h-4 w-4 mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 12l2 2 4-4" />
          <circle cx="12" cy="12" r="10" />
        </svg>
        Already Applied
      </span>
    );
  }

  if (state === "profile-incomplete") {
    return (
      <Link
        href={`/profile?returnTo=${href}`}
        className="flex w-full items-center justify-center btn-primary text-base"
      >
        Complete Profile to Apply
      </Link>
    );
  }

  if (state === "not-seeker") {
    return (
      <span className="flex w-full items-center justify-center rounded-button bg-gray-100 px-5 py-3 text-base font-semibold text-text-muted cursor-not-allowed">
        Switch to Seeker to Apply
      </span>
    );
  }

  if (state === "login") {
    return (
      <Link
        href={`/login?returnTo=${href}`}
        className={`flex w-full items-center justify-center ${actionClass} text-base`}
      >
        Sign In to Apply
      </Link>
    );
  }

  // state === "apply"
  return (
    <Link
      href={href}
      className={`flex w-full items-center justify-center ${actionClass} text-base`}
    >
      Apply Now
    </Link>
  );
}
