"use client";

import { Component, type ReactNode } from "react";

/**
 * A count badge is decoration. If one ever throws (as the approvals badge did
 * when the phone menu mounted a second copy), it disappears instead of taking
 * the whole page to the error screen.
 */
export default class BadgeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("[badge] hidden after an error", error); }
  render() { return this.state.failed ? null : this.props.children; }
}
