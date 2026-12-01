"use client";
import { useProgressRouter } from "@/lib/progress-router";
import HomeHeader from "@/components/home/HomeHeader";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect } from "react";
import { usePathname, useSelectedLayoutSegment } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import dynamic from "next/dynamic";
// Only the home page shows the floating nav; load it (and its animation library) there alone.
const FloatingNav = dynamic(() => import("@/components/ui/floating-navbar").then((m) => m.FloatingNav), { ssr: false });
import { LayoutGrid, User, Users, Settings, LogOut, Search, Info, Building, Compass, Shield, ArrowRightLeft } from "lucide-react";
import UnreadBadge from "@/components/messaging/UnreadBadge";
import { isRouteActive } from "@/lib/navigation-state";

export default function Navbar() {
  const router = useProgressRouter();
  const pathname = usePathname();
  const segment = useSelectedLayoutSegment();
  const isHiringPilot = pathname === '/employers/hiring-help';
  const { isAuthenticated, user, userRole, isAdminUser, avatarUrl, logout, setUserRole, isLoading } = useAuth();
  const [switching, setSwitching] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const [scrolledPastTop, setScrolledPastTop] = useState(false);

  const initial = user?.email?.charAt(0).toUpperCase() ?? "U";
  const showAvatar = avatarUrl && failedAvatar !== avatarUrl;


  // Only track scroll on homepage where floating nav takes over
  useEffect(() => {
    if (pathname !== "/") {
      return;
    }
    function handleScroll() {
      setScrolledPastTop(window.scrollY > 80);
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [pathname]);

  const isEmployer = userRole === "employer";
  const isAdmin = userRole === "admin";
  const canBeAdmin = isAdminUser;

  const aboutOrExplore = isAuthenticated
    ? { href: "/explore", label: "Explore" }
    : { href: "/about", label: "About" };

  const navLinks = isAdmin
    ? [
        { href: "/admin/approvals", label: "Approvals" },
        { href: "/admin/users", label: "Users" },
        aboutOrExplore,
        { href: "/dashboard", label: "Dashboard" },
      ]
    : isEmployer
    ? [
        { href: "/browse-candidates", label: "Browse Candidates" },
        aboutOrExplore,
        { href: "/dashboard", label: "Dashboard" },
      ]
    : [
        { href: "/jobs", label: "Find Jobs" },
        ...(!isAuthenticated ? [{ href: "/employers/hiring-help", label: "For Employers" }] : []),
        aboutOrExplore,
        ...(isAuthenticated ? [{ href: "/dashboard", label: "Dashboard" }] : []),
      ];

  const [previousPath, setPreviousPath] = useState(pathname);
  if (previousPath !== pathname) {
    setPreviousPath(pathname);
    setMobileMenuOpen(false);
  }

  function isActive(href: string) {
    if (href === "/jobs") return pathname.startsWith("/jobs") || pathname.startsWith("/browse-jobs");
    if (href === "/browse-candidates") return pathname.startsWith("/browse-candidates") || pathname.startsWith("/candidates");
    if (href === "/dashboard") return pathname === "/dashboard";
    if (href === "/explore") return pathname === "/explore";
    if (href.startsWith("/admin/")) return pathname.startsWith(href);
    return pathname === href;
  }

  async function handleSwitchRole(targetRole?: string) {
    if (switching) return;
    setSwitching(true);
    const newRole = targetRole ?? (isEmployer ? "seeker" : "employer");
    try {
      const res = await fetch("/api/switch-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: newRole }),
      });
      if (res.ok) {
        setUserRole(newRole);
        router.push("/dashboard");
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  }

  const avatarElement = (
    <>
      {showAvatar ? (
        <img
          src={avatarUrl}
          alt=""
          className="h-9 w-9 rounded-full object-cover ring-2 ring-primary/10"
          onError={() => setFailedAvatar(avatarUrl ?? null)}
        />
      ) : (
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-white text-sm font-semibold">
          {initial}
        </span>
      )}
    </>
  );

  // ── Dropdown options (with role switching) ──
  const switchLabel = isEmployer
    ? "Switch to Job Seeker"
    : isAdmin
    ? "Switch to Job Seeker"
    : "Switch to Employer";

  const dropdownOptions = isAdmin
    ? [
        {
          label: "Admin Dashboard",
          onClick: () => router.push("/dashboard"),
          Icon: <LayoutGrid className="h-4 w-4 text-text-muted" />,
        },
        {
          label: "Switch to Job Seeker",
          onClick: () => handleSwitchRole("seeker"),
          Icon: <ArrowRightLeft className="h-4 w-4 text-text-muted" />,
        },
        {
          label: "Switch to Employer",
          onClick: () => handleSwitchRole("employer"),
          Icon: <Building className="h-4 w-4 text-text-muted" />,
        },
        {
          label: "Settings",
          onClick: () => router.push("/settings"),
          Icon: <Settings className="h-4 w-4 text-text-muted" />,
        },
        {
          label: "Sign Out",
          onClick: () => logout(),
          Icon: <LogOut className="h-4 w-4" />,
          className: "text-red-500 hover:bg-red-500/10",
        },
      ]
    : [
        {
          label: "Dashboard",
          onClick: () => router.push("/dashboard"),
          Icon: <LayoutGrid className="h-4 w-4 text-text-muted" />,
        },
        {
          label: isEmployer ? "Company Profile" : "Profile",
          onClick: () => router.push(isEmployer ? "/company-profile" : "/profile"),
          Icon: isEmployer ? <Building className="h-4 w-4 text-text-muted" /> : <User className="h-4 w-4 text-text-muted" />,
        },
        {
          label: switchLabel,
          onClick: () => handleSwitchRole(isEmployer ? "seeker" : "employer"),
          Icon: <ArrowRightLeft className="h-4 w-4 text-text-muted" />,
        },
        ...(canBeAdmin ? [{
          label: "Switch to Admin",
          onClick: () => handleSwitchRole("admin"),
          Icon: <Shield className="h-4 w-4 text-text-muted" />,
        }] : []),
        {
          label: "Settings",
          onClick: () => router.push("/settings"),
          Icon: <Settings className="h-4 w-4 text-text-muted" />,
        },
        {
          label: "Sign Out",
          onClick: () => logout(),
          Icon: <LogOut className="h-4 w-4" />,
          className: "text-red-500 hover:bg-red-500/10",
        },
      ];

  if (pathname === "/profile/cv") return null;
  // The host can render the root page as /index while the browser uses /.
  // Select its layout from the matched route so server and client agree.
  // The public jobs pages share the home page's header, so "Find jobs" from the
  // home page lands somewhere that looks like the same site.
  if (segment === null || segment === "design-preview" || segment === "jobs") return <HomeHeader />;

  return (
    <>
      {/* ── Static navbar ── */}
      <header
        data-site-chrome
        className={`sticky top-0 z-50 bg-bg/95 backdrop-blur-sm ${
          pathname === "/"
            ? `transition-all duration-200 ${scrolledPastTop ? "-translate-y-full opacity-0 pointer-events-none" : "translate-y-0 opacity-100"}`
            : ""
        }`}
      >
        <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
          <div className="relative flex h-16 items-center justify-between">

            {/* ── Left: Wordmark ── */}
            <Link href="/" className="flex items-center shrink-0 gap-0.5">
              <Image
                src="/logo-icon.png"
                alt=""
                width={36}
                height={36}
                className="h-9 w-9 object-contain"
              />
              <span className="font-display text-xl font-bold tracking-tight text-primary">
                JobLink
              </span>
              <span className={`hidden sm:inline text-[11px] font-medium ${isRouteActive(pathname, '/admin/applications') ? 'text-[#526565]' : 'text-text-muted/70'} border-l border-border pl-2.5 leading-tight`}>
                Antigua&apos;s Career Network
              </span>
            </Link>

            {/* ── Center: Nav links (desktop) ── */}
            <nav className="hidden md:flex items-center gap-1 mx-auto">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`relative px-2 lg:px-4 py-2 text-[14px] font-medium rounded-lg transition-colors ${
                    isActive(link.href)
                      ? "text-primary"
                      : "text-text-light hover:text-primary hover:bg-surface/50 link-animated"
                  }`}
                >
                  {link.label}
                  {isActive(link.href) && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-primary rounded-full" />
                  )}
                </Link>
              ))}
            </nav>

            {/* ── Right: Role switcher + Avatar + Theme toggle (desktop) ── */}
            <div className="hidden md:flex items-center gap-4 shrink-0">
              {isLoading ? (
                <div className="h-9 w-9" />
              ) : isAuthenticated ? (
                <>
                  {/* Saved jobs icon (seekers only) */}
                  {!isEmployer && !isAdmin && (
                    <Link
                      href="/saved"
                      className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface/70 transition-colors ${pathname === "/saved" ? "text-primary" : ""}`}
                      aria-label="Saved Jobs"
                    >
                      <svg className="h-[18px] w-[18px] text-text-light" viewBox="0 0 24 24" fill={pathname === "/saved" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                    </Link>
                  )}

                  {/* Messages icon */}
                  {userRole !== "admin" && (
                    <Link
                      href="/messages"
                      className="relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface/70 transition-colors"
                      aria-label="Messages"
                    >
                      <svg className="h-[18px] w-[18px] text-text-light" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" />
                      </svg>
                      <span className="absolute -top-0.5 -right-0.5">
                        <UnreadBadge />
                      </span>
                    </Link>
                  )}

                  {/* Avatar dropdown (account actions only) */}
                  <DropdownMenu
                    header={
                      <p className="text-[13px] font-medium text-text truncate">{user?.email}</p>
                    }
                    dividerAfter={isAdmin ? [0, 1] : [1, canBeAdmin ? 3 : 2]}
                    options={dropdownOptions}
                  >
                    {avatarElement}
                  </DropdownMenu>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href="/login"
                    className="text-[14px] font-medium text-text-light hover:text-primary transition-colors px-3 py-2 link-animated"
                  >
                    Sign In
                  </Link>
                  <Link
                    href={isHiringPilot ? '#vacancy' : '/signup'}
                    className="btn-primary btn-primary-sm"
                  >
                    {isHiringPilot ? 'Send us your vacancy' : 'Create Account'}
                  </Link>
                </div>
              )}

            </div>

            {/* ── Mobile: Role switcher + Avatar + Hamburger + Theme toggle ── */}
            <div className="flex md:hidden items-center gap-3">
              {isAuthenticated && !isLoading && (
                <>
                  {/* Saved jobs icon (seekers only) */}
                  {!isEmployer && !isAdmin && (
                    <Link
                      href="/saved"
                      className={`flex h-8 w-8 items-center justify-center rounded-full hover:bg-surface/70 transition-colors ${pathname === "/saved" ? "text-primary" : ""}`}
                      aria-label="Saved Jobs"
                    >
                      <svg className="h-4 w-4 text-text-light" viewBox="0 0 24 24" fill={pathname === "/saved" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                    </Link>
                  )}

                  {userRole !== "admin" && (
                    <Link
                      href="/messages"
                      className="relative flex h-8 w-8 items-center justify-center rounded-full hover:bg-surface/70 transition-colors"
                      aria-label="Messages"
                    >
                      <svg className="h-4 w-4 text-text-light" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" />
                      </svg>
                      <span className="absolute -top-0.5 -right-0.5">
                        <UnreadBadge />
                      </span>
                    </Link>
                  )}
                  <Link href="/dashboard" className="flex shrink-0 rounded-full overflow-hidden">
                    {showAvatar ? (
                      <img src={avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" onError={() => setFailedAvatar(avatarUrl ?? null)} />
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white text-[12px] font-semibold">
                        {initial}
                      </span>
                    )}
                  </Link>
                </>
              )}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-surface/50 transition-colors"
                aria-label="Toggle menu"
              >
                {mobileMenuOpen ? (
                  <svg className="h-5 w-5 text-text" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                ) : (
                  <svg className="h-5 w-5 text-text-light" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
                )}
              </button>
            </div>
          </div>

          {/* ── Mobile menu ── */}
          {mobileMenuOpen && (
            <div className="md:hidden border-t border-border/40 py-2 pb-4 animate-fade-in">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`block px-3 py-2.5 text-[15px] font-medium rounded-lg transition-colors ${
                    isActive(link.href)
                      ? "text-primary bg-primary/[0.05]"
                      : "text-text-light hover:text-primary hover:bg-surface/50"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
              {isAuthenticated && !isLoading && (
                <div className="mt-3 pt-3 border-t border-border/40 space-y-1 px-3">
                  <Link
                    href={isEmployer ? "/company-profile" : "/profile"}
                    className="flex items-center gap-3 px-3 py-2.5 text-[15px] font-medium text-text-light rounded-lg hover:text-primary hover:bg-surface/50 transition-colors"
                  >
                    {isEmployer ? <Building className="h-4 w-4" /> : <User className="h-4 w-4" />}
                    {isEmployer ? "Company Profile" : "Profile"}
                  </Link>
                  {isAdmin ? (
                    <>
                      <button
                        onClick={() => handleSwitchRole("seeker")}
                        disabled={switching}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-[15px] font-medium text-text-light rounded-lg hover:text-primary hover:bg-surface/50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <ArrowRightLeft className="h-4 w-4" />
                        {switching ? "Switching..." : "Switch to Job Seeker"}
                      </button>
                      <button
                        onClick={() => handleSwitchRole("employer")}
                        disabled={switching}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-[15px] font-medium text-text-light rounded-lg hover:text-primary hover:bg-surface/50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Building className="h-4 w-4" />
                        {switching ? "Switching..." : "Switch to Employer"}
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => handleSwitchRole(isEmployer ? "seeker" : "employer")}
                      disabled={switching}
                      className="flex items-center gap-3 w-full px-3 py-2.5 text-[15px] font-medium text-text-light rounded-lg hover:text-primary hover:bg-surface/50 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <ArrowRightLeft className="h-4 w-4" />
                      {switching ? "Switching..." : switchLabel}
                    </button>
                  )}
                  {canBeAdmin && !isAdmin && (
                    <button
                      onClick={() => handleSwitchRole("admin")}
                      disabled={switching}
                      className="flex items-center gap-3 w-full px-3 py-2.5 text-[15px] font-medium text-text-light rounded-lg hover:text-amber-600 hover:bg-amber-500/10 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Shield className="h-4 w-4" />
                      Switch to Admin
                    </button>
                  )}
                  <Link
                    href="/settings"
                    className="flex items-center gap-3 px-3 py-2.5 text-[15px] font-medium text-text-light rounded-lg hover:text-primary hover:bg-surface/50 transition-colors"
                  >
                    <Settings className="h-4 w-4" />
                    Settings
                  </Link>
                  <button
                    onClick={() => logout()}
                    className="flex items-center gap-3 w-full px-3 py-2.5 text-[15px] font-medium text-red-500 rounded-lg hover:bg-red-500/10 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
              {!isAuthenticated && !isLoading && (
                <div className="mt-3 pt-3 border-t border-border/40 flex gap-2 px-3">
                  <Link href="/login" className="flex-1 text-center text-sm font-medium text-text-light border border-border rounded-button py-2.5 hover:bg-surface/50 transition-all duration-200">
                    Sign In
                  </Link>
                  <Link href={isHiringPilot ? '#vacancy' : '/signup'} className="btn-primary btn-primary-sm flex-1">
                    {isHiringPilot ? 'Send us your vacancy' : 'Create Account'}
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* ── Floating nav (homepage only) ── */}
      {pathname === "/" && <FloatingNav
        navItems={[
          ...navLinks.map((link) => ({
            name: link.label,
            link: link.href,
            icon: link.href === "/jobs" ? (
              <Search className="h-4 w-4" />
            ) : link.href === "/browse-candidates" ? (
              <Users className="h-4 w-4" />
            ) : link.href === "/about" ? (
              <Info className="h-4 w-4" />
            ) : link.href === "/explore" ? (
              <Compass className="h-4 w-4" />
            ) : (
              <LayoutGrid className="h-4 w-4" />
            ),
            active: isActive(link.href),
          })),
        ]}
        rightContent={
          !isLoading && !isAuthenticated ? (
            <Link
              href="/login"
              className="text-[14px] font-medium text-white bg-primary hover:bg-primary-dark px-4 py-1.5 rounded-full transition-colors"
            >
              Sign In
            </Link>
          ) : isAuthenticated ? (
            <Link href="/dashboard" className="flex shrink-0">
              {showAvatar ? (
                <img
                  src={avatarUrl}
                  alt=""
                  className="h-7 w-7 rounded-full object-cover ring-2 ring-primary/20"
                  onError={() => setFailedAvatar(avatarUrl ?? null)}
                />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white text-xs font-semibold">
                  {initial}
                </span>
              )}
            </Link>
          ) : undefined
        }
      />}
    </>
  );
}
