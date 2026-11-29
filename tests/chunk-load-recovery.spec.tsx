import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ChunkLoadRecovery from "@/components/ChunkLoadRecovery";

function failScript(src: string) {
  const script = document.createElement("script");
  script.type = "application/json";
  script.src = src;
  document.body.append(script);
  script.dispatchEvent(new Event("error"));
  script.remove();
}

beforeEach(() => {
  window.sessionStorage.clear();
  vi.spyOn(window.location, "reload").mockImplementation(() => {});
  render(<ChunkLoadRecovery />);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("reloads once for a failed first-party chunk, including across mounts", () => {
  failScript("/_next/static/chunks/app.js");
  cleanup();
  render(<ChunkLoadRecovery />);
  failScript("/_next/static/chunks/app.js");
  expect(window.location.reload).toHaveBeenCalledTimes(1);
});

it("avoids reloading when the browser denies access to the retry guard", () => {
  vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new DOMException("Storage is unavailable", "SecurityError");
  });
  failScript("/_next/static/chunks/app.js");
  expect(window.location.reload).not.toHaveBeenCalled();
});

it("avoids reloading when the retry guard cannot be written", () => {
  vi.spyOn(window.sessionStorage, "setItem").mockImplementation(() => {
    throw new DOMException("Storage is unavailable", "QuotaExceededError");
  });
  failScript("/_next/static/chunks/app.js");
  expect(window.location.reload).not.toHaveBeenCalled();
});

it("ignores blocked optional scripts and unrelated module errors", () => {
  failScript("https://example.com/_next/static/analytics.js");
  window.dispatchEvent(new ErrorEvent("error", { message: "Importing a module script failed" }));
  expect(window.location.reload).not.toHaveBeenCalled();
});
