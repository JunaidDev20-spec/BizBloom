import { NavLink, useNavigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/useAuth.ts";
import type { AuthUser } from "../lib/auth-context.ts";
import { Avatar, Icon } from "./ui.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";
import { BrandLogo } from "./brand/BrandLogo.tsx";
import { cn } from "../lib/cn.ts";
import { useState, useEffect, useMemo } from "react";

// ── Navigation definitions ────────────────────────────────────────────────────

interface NavItem {
  to: string;
  label: string;
  path: string;
}

const adminNav: NavItem[] = [
  { to: "/admin",                label: "Overview",           path: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
  { to: "/admin/academic-years", label: "Academic Years",     path: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 002 2v12a2 2 0 002 2z" },
  { to: "/admin/programs",       label: "Enterprise Programs",path: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" },
  { to: "/admin/proposals",      label: "Business Plans",     path: "M9 12h6m-6 4h6m-6-8h6M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2z" },
  { to: "/admin/consent",        label: "Guardian Consent",   path: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
];

const teacherNav: NavItem[] = [
  { to: "/teacher",                  label: "Overview",            path: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
  { to: "/teacher/programs",         label: "My Programs",         path: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" },
  { to: "/teacher/business-plans",   label: "Business Plans",      path: "M9 12h6m-6 4h6m-6-8h6M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 012-2z" },
  { to: "/teacher/cohorts",          label: "Cohorts & Teams",     path: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" },
  { to: "/teacher/approvals",        label: "Business Approvals",  path: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
  { to: "/teacher/reversal-requests",label: "Reversal Requests",   path: "M3 12a9 9 0 019-9 9 9 0 018 5M3 12l3-3m-3 3 3 3m12 0a9 9 0 01-9 9 9 9 0 01-8-5m12 5 3 3m-3-3-3 3" },
];

const studentNav: NavItem[] = [
  { to: "/student",                   label: "Dashboard",           path: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
  { to: "/student/business-plan",     label: "Business Plan",       path: "M9 12h6m-6 4h6m-6-8h6M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 012-2z" },
  { to: "/student/consent",           label: "Guardian Consent",    path: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
  { to: "/student/products",          label: "Products & Inventory",path: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" },
  { to: "/student/sale",              label: "Record a Sale",       path: "M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" },
  { to: "/student/expense",           label: "Record an Expense",   path: "M17 9l2 2m0 0l2 2m-2-2l-2 2m2-2V5a2 2 0 00-2-2H5a2 2 0 002 2v14a2 2 0 002 2h12a2 2 0 002-2v-3" },
  { to: "/student/financials",        label: "Financial Summary",   path: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 002 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 012-2z" },
  { to: "/student/transactions",      label: "Transaction History", path: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
  { to: "/student/reversal-requests", label: "Reversal Requests",   path: "M3 12a9 9 0 019-9 9 9 0 018 5M3 12l3-3m-3 3 3 3m12 0a9 9 0 01-9 9 9 9 0 01-8-5m12 5 3 3m-3-3-3 3" },
];

const roleLabels = { ADMIN: "Administrator", TEACHER: "Teacher", STUDENT: "Student" } as const;

const COLLAPSED_WIDTH = 72;
const EXPANDED_WIDTH  = 252;
const SIDEBAR_KEY     = "youthbiz_sidebar_collapsed";

// ── Helpers ───────────────────────────────────────────────────────────────────

function activePathFor(
  location: { pathname: string },
  item: NavItem,
  home: string,
): boolean {
  return (
    location.pathname === item.to ||
    (item.to !== home && location.pathname.startsWith(`${item.to}/`))
  );
}

// ── Sidebar sub-components ────────────────────────────────────────────────────

function SidebarHeader({
  home,
  onToggle,
  collapsed,
}: {
  home: string;
  onToggle: () => void;
  collapsed: boolean;
}) {
  return (
    <div className="flex h-[52px] items-center justify-between px-3 border-b border-white/10">
      <NavLink
        to={home}
        className={cn(
          "flex items-center gap-2.5 min-w-0 transition-opacity hover:opacity-80",
          collapsed && "justify-center w-full",
        )}
        aria-label="Biznovia home"
        end
      >
        {collapsed ? (
          /* Mark-only when collapsed */
          <BrandLogo variant="mark" surface="dark" size="sm" />
        ) : (
          /* Full logo when expanded */
          <BrandLogo variant="full" surface="dark" size="sm" />
        )}
      </NavLink>

      {/* Collapse toggle — only visible in expanded mode */}
      {!collapsed && (
        <button
          onClick={onToggle}
          className="ml-1 p-1.5 rounded-md text-white/50 hover:text-white hover:bg-white/10 transition-colors duration-150 shrink-0"
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
        >
          <Icon path="M11 19l-7-7 7-7" size={13} />
        </button>
      )}
    </div>
  );
}

function SidebarNav({
  nav,
  home,
  collapsed,
  onExpand,
}: {
  nav: NavItem[];
  home: string;
  collapsed: boolean;
  onExpand: () => void;
}) {
  const location = useLocation();

  return (
    <nav className="mt-3 px-2 flex-1 overflow-y-auto space-y-0.5" aria-label="Main navigation">
      {/* Expand button — shown only in collapsed mode as a compact icon */}
      {collapsed && (
        <button
          onClick={onExpand}
          className="mb-2 w-full flex items-center justify-center h-9 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors duration-150"
          title="Expand sidebar"
          aria-label="Expand sidebar"
        >
          <Icon path="M13 5l7 7-7 7" size={14} />
        </button>
      )}

      {nav.map((item) => {
        const isActive = activePathFor(location, item, home);
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === home}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors duration-150 relative",
              collapsed ? "justify-center" : "",
              isActive
                ? "bg-white/12 text-white"
                : "text-white/60 hover:text-white hover:bg-white/8",
            )}
            aria-current={isActive ? "page" : undefined}
            title={collapsed ? item.label : undefined}
          >
            {/* Active indicator bar — mint accent */}
            {isActive && !collapsed && (
              <span className="absolute left-0 inset-y-1.5 w-[3px] rounded-r-full" style={{ backgroundColor: "#2EC897" }} />
            )}
            <Icon
              path={item.path}
              size={16}
              className={cn(
                "shrink-0 transition-colors duration-150",
                isActive ? "text-white" : "text-white/60 group-hover:text-white",
              )}
            />
            {!collapsed && (
              <span className="text-sm font-medium truncate whitespace-nowrap">
                {item.label}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}

function SidebarFooter({
  user,
  handleLogout,
  collapsed,
}: {
  user: AuthUser;
  handleLogout: () => void;
  collapsed: boolean;
}) {
  return (
    <div className="border-t border-white/10 p-2.5">
      {/* User info */}
      <div className={cn("flex items-center gap-2.5 px-1 py-1.5", collapsed && "justify-center")}>
        <Avatar
          name={user.name}
          size="sm"
          className="bg-white/20 text-white shrink-0"
        />
        {!collapsed && (
          <div className="flex-1 min-w-0">
            <p className="truncate text-[13px] font-medium text-white leading-tight">
              {user.name}
            </p>
            <p className="text-[10px] text-white/50 leading-tight mt-0.5">
              {roleLabels[user.role]}
            </p>
          </div>
        )}
      </div>

      {/* Logout button */}
      <button
        onClick={handleLogout}
        className={cn(
          "mt-1 w-full rounded-lg text-white/55 hover:text-white hover:bg-white/10",
          "transition-colors duration-150 flex items-center gap-2 px-2.5 py-2",
          collapsed && "justify-center",
        )}
        title="Log out"
        aria-label="Log out"
      >
        <Icon
          path="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 013-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
          size={14}
        />
        {!collapsed && <span className="text-[13px] font-medium">Log out</span>}
      </button>
    </div>
  );
}

// ── Top header bar ────────────────────────────────────────────────────────────

function TopBar({
  sidebarWidth,
  user,
}: {
  sidebarWidth: number;
  user: AuthUser;
}) {
  return (
    <header
      className={cn(
        "fixed top-0 right-0 z-20 flex items-center justify-end gap-2",
        "h-[52px] px-4",
        "bg-bg/80 backdrop-blur-md border-b border-border-light/60",
        "transition-[left] duration-200 ease-out",
      )}
      style={{ left: sidebarWidth }}
    >
      {/* Spacer — the breadcrumb/page-title lives in each page's PageHeader */}
      <div className="flex-1" />

      {/* Controls: theme toggle + (future: notifications) */}
      <ThemeToggle size="sm" />

      {/* Avatar — links to same role home as a visual anchor */}
      <div className="flex items-center gap-2 pl-1 ml-1 border-l border-border-light">
        <Avatar
          name={user.name}
          size="sm"
          className="shrink-0 !bg-[rgba(46,200,151,0.15)] !text-[#0B2E24]"
        />
        <span className="hidden sm:block text-[12px] font-medium text-text-secondary truncate max-w-[120px]">
          {user.name}
        </span>
      </div>
    </header>
  );
}

// ── Main layout ───────────────────────────────────────────────────────────────

export function Layout() {
  const { user, logout } = useAuth();
  const navigate         = useNavigate();

  const nav  = useMemo(
    () =>
      user?.role === "ADMIN"
        ? adminNav
        : user?.role === "TEACHER"
        ? teacherNav
        : studentNav,
    [user?.role],
  );
  const home =
    user?.role === "ADMIN" ? "/admin"
    : user?.role === "TEACHER" ? "/teacher"
    : "/student";

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return true;
    try { return localStorage.getItem(SIDEBAR_KEY) === "true"; }
    catch { return true; }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(SIDEBAR_KEY, String(collapsed)); }
    catch { /* ignore */ }
  }, [collapsed]);

  if (!user) return null;

  const handleLogout = () => { logout(); navigate("/login"); };
  const sidebarWidth = collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH;

  return (
    <div className="flex min-h-screen bg-bg">
      {/* ── Sidebar ────────────────────────────────────────────────────── */}
      <aside
        className="fixed inset-y-0 left-0 z-30 flex flex-col border-r border-white/10 transition-[width] duration-200 ease-out"
        style={{ width: sidebarWidth, background: "var(--sidebar-bg)" }}
      >
        <SidebarHeader
          home={home}
          onToggle={() => setCollapsed((c) => !c)}
          collapsed={collapsed}
        />
        <SidebarNav
          nav={nav}
          home={home}
          collapsed={collapsed}
          onExpand={() => setCollapsed(false)}
        />
        <SidebarFooter
          user={user}
          handleLogout={handleLogout}
          collapsed={collapsed}
        />
      </aside>

      {/* ── Top header bar ─────────────────────────────────────────────── */}
      <TopBar sidebarWidth={sidebarWidth} user={user} />

      {/* ── Main content ───────────────────────────────────────────────── */}
      <div
        className="flex-1 transition-[margin-left] duration-200 ease-out"
        style={{ marginLeft: sidebarWidth }}
      >
        {/* Spacer for the fixed top bar */}
        <div style={{ height: 52 }} />
        <main className="px-4 py-6 md:px-6 lg:px-8 w-full max-w-full">
          <Outlet />
        </main>
      </div>

      {/* ── Mobile nav overlay ─────────────────────────────────────────── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <MobileDrawer
        nav={nav}
        home={home}
        onClose={() => setMobileOpen(false)}
        open={mobileOpen}
      />

      {/* Mobile hamburger — only visible when sidebar is off-screen */}
      <button
        className="md:hidden fixed top-3 z-40 p-2 rounded-lg text-text-muted hover:bg-surface-100 focus-visible:ring-2 focus-visible:ring-offset-1"
        style={{ left: `${sidebarWidth + 10}px`, outline: "none" }}
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
      >
        <Icon path="M4 6h16M4 12h16M4 18h16" size={18} />
      </button>
    </div>
  );
}

// ── Mobile drawer ─────────────────────────────────────────────────────────────

function MobileDrawer({
  nav,
  home,
  onClose,
  open,
}: {
  nav: NavItem[];
  home: string;
  onClose: () => void;
  open: boolean;
}) {
  const location = useLocation();
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 w-64 flex flex-col",
        "bg-surface border-r border-border-light",
        "transition-transform duration-300 ease-out md:hidden",
        open ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <div className="flex h-[52px] items-center justify-between px-4 border-b border-border-light">
        <BrandLogo variant="full" surface="auto" size="sm" />
        <button
          onClick={onClose}
          className="p-1.5 rounded-md text-text-muted hover:bg-surface-100 transition-colors"
          aria-label="Close navigation"
        >
          <Icon path="M18 6L6 18M6 6l12 12" size={16} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto mt-3 px-3 space-y-0.5">
        {nav.map((item) => {
          const isActive = activePathFor(location, item, home);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === home}
              onClick={onClose}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-150",
                isActive
                  ? "text-white font-semibold"
                  : "text-text-secondary hover:text-text-primary hover:bg-surface-50",
              )}
              style={isActive ? { backgroundColor: "#165F4A" } : undefined}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                path={item.path}
                size={15}
                className={isActive ? "text-white" : "text-text-muted"}
              />
              {item.label}
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}
