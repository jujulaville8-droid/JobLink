"use client";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { employerEntry } from "@/lib/employer-entry";
import Brand from "./Brand";

export default function HomeHeader() {
  const [open, setOpen] = useState(false);
  const { isAuthenticated, userRole } = useAuth();
  const action = employerEntry(isAuthenticated, userRole);
  const accountHref = isAuthenticated ? "/dashboard" : "/login";
  const showAccountLink = accountHref !== action.href;
  // The employers section lives on the home page; from other pages, go there.
  const employersHref = usePathname() === "/" ? "#employers" : "/#employers";
  return <header className="home-header">
    <Brand />
    <nav className="home-desktop-links" aria-label="Main navigation">
      <Link href="/jobs">Find jobs</Link><Link href={employersHref}>For employers</Link><Link href="/about">About</Link>
    </nav>
    <div className="home-header-actions">{showAccountLink && <Link href={accountHref}>{isAuthenticated ? "Dashboard" : "Sign in"}</Link>}<Link className="home-button" href={action.href}>{action.label}</Link></div>
    <button className="home-menu-toggle" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="home-mobile-menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    {open && <nav id="home-mobile-menu" className="home-mobile-menu" aria-label="Mobile navigation" onClick={() => setOpen(false)}><Link href="/jobs">Find jobs</Link><Link href={employersHref}>For employers</Link><Link href="/about">About</Link>{showAccountLink && <Link href={accountHref}>{isAuthenticated ? "Dashboard" : "Sign in"}</Link>}<Link href={action.href}>{action.label}</Link></nav>}
  </header>;
}
