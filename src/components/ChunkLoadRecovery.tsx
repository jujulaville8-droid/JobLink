"use client";

import { useEffect } from "react";

// An older open tab can request a chunk after a deployment removes it.
// Only retry when the browser can record the attempt across a navigation.
const RELOAD_KEY = "joblink-chunk-reload-at";
const RELOAD_WINDOW_MS = 30_000;

function isChunkLoadFailure(message: string | undefined | null): boolean {
  if (!message) return false;
  return (
    message.includes("ChunkLoadError") ||
    message.includes("Loading chunk") ||
    message.includes("Failed to load chunk") ||
    (message.includes("/_next/static/") &&
      (message.includes("error loading dynamically imported module") ||
        message.includes("Importing a module script failed")))
  );
}

function reloadOnce() {
  try {
    const storage = window.sessionStorage;
    const now = Date.now();
    const last = Number(storage.getItem(RELOAD_KEY) ?? 0);
    if (last > 0 && now - last < RELOAD_WINDOW_MS) return;
    storage.setItem(RELOAD_KEY, String(now));
  } catch {
    return;
  }

  window.location.reload();
}

function isNextChunk(target: EventTarget | null): boolean {
  const resourceUrl = target instanceof HTMLScriptElement
    ? target.src
    : target instanceof HTMLLinkElement && target.rel === "stylesheet"
      ? target.href
      : "";
  return resourceUrl.startsWith(`${window.location.origin}/_next/static/`);
}

export default function ChunkLoadRecovery() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // A failed chunk load surfaces as an error event on the script or link
      // element itself, which only reaches window listeners in capture phase.
      if (isNextChunk(event.target) || isChunkLoadFailure(event.message)) reloadOnce();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as
        | { message?: string; name?: string }
        | string
        | undefined;
      const message =
        typeof reason === "string" ? reason : reason?.message ?? reason?.name;
      if (isChunkLoadFailure(message)) reloadOnce();
    };
    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
