"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ChevronDown,
  HeartPulse,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react";
import type { SafeUser } from "@/types/auth";
import { LogoutButton } from "@/components/admin/logout-button";

interface AdminShellProps {
  user: SafeUser;
  children: ReactNode;
}

const fullName = (user: SafeUser) => `${user.firstName} ${user.lastName}`.trim();

function UserAvatar({ user, size = "md" }: { user: SafeUser; size?: "sm" | "md" }) {
  const initials = `${user.firstName.trim().charAt(0)}${user.lastName.trim().charAt(0)}`.toUpperCase();

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-teal-100 font-semibold text-teal-900 ring-1 ring-teal-200 ${
        size === "sm" ? "size-8 text-xs" : "size-10 text-sm"
      }`}
    >
      {initials || "MF"}
    </span>
  );
}

function NavigationContents({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const dashboardActive = pathname === "/admin/dashboard";
  const clinicsActive = pathname === "/admin/clinics" || pathname.startsWith("/admin/clinics/");

  return (
    <nav aria-label="Platform navigation" className="flex-1 space-y-7 overflow-y-auto px-3 py-6">
      <section aria-labelledby="nav-overview">
        {!collapsed ? (
          <h2 id="nav-overview" className="px-3 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Overview
          </h2>
        ) : (
          <span className="sr-only">Overview</span>
        )}
        <div className="mt-2 space-y-1">
          <Link
            href="/admin/dashboard"
            onClick={onNavigate}
            title={collapsed ? "Dashboard" : undefined}
            aria-current={dashboardActive ? "page" : undefined}
            className={`group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
              dashboardActive
                ? "bg-teal-50 text-teal-900 ring-1 ring-inset ring-teal-100"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
            } ${collapsed ? "justify-center" : ""}`}
          >
            <LayoutDashboard aria-hidden="true" className={`size-[1.1rem] shrink-0 ${dashboardActive ? "text-teal-700" : "text-slate-400 group-hover:text-slate-600"}`} />
            {!collapsed ? <span>Dashboard</span> : <span className="sr-only">Dashboard</span>}
          </Link>
        </div>
      </section>

      <section aria-labelledby="nav-management">
        {!collapsed ? (
          <h2 id="nav-management" className="px-3 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Management
          </h2>
        ) : (
          <span className="sr-only">Management</span>
        )}
        <div className="mt-2 space-y-1">
          <Link
            href="/admin/clinics"
            onClick={onNavigate}
            title={collapsed ? "Clinics" : undefined}
            aria-current={clinicsActive ? "page" : undefined}
            className={`group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
              clinicsActive
                ? "bg-teal-50 text-teal-900 ring-1 ring-inset ring-teal-100"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
            } ${collapsed ? "justify-center" : ""}`}
          >
            <Building2 aria-hidden="true" className={`size-[1.1rem] shrink-0 ${clinicsActive ? "text-teal-700" : "text-slate-400 group-hover:text-slate-600"}`} />
            {!collapsed ? <span>Clinics</span> : <span className="sr-only">Clinics</span>}
          </Link>
          <span
            aria-disabled="true"
            title={collapsed ? "People — coming soon" : undefined}
            className={`flex min-h-11 cursor-not-allowed items-center gap-3 rounded-xl px-3 text-sm text-slate-400 ${collapsed ? "justify-center" : ""}`}
          >
            <UsersRound aria-hidden="true" className="size-[1.1rem] shrink-0" />
            {!collapsed ? (
              <>
                <span className="flex-1">People</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-slate-500">Soon</span>
              </>
            ) : <span className="sr-only">People, coming soon</span>}
          </span>
        </div>
      </section>
    </nav>
  );
}

function Sidebar({
  user,
  collapsed,
  onToggleCollapse,
  onNavigate,
  mobile = false,
  onClose,
}: {
  user: SafeUser;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  mobile?: boolean;
  onClose?: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className={`flex h-[4.5rem] shrink-0 items-center border-b border-slate-100 ${collapsed ? "justify-center px-3" : "justify-between px-5"}`}>
        <Link href="/admin/dashboard" onClick={onNavigate} className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-teal-800 text-white shadow-sm shadow-teal-900/15">
            <HeartPulse aria-hidden="true" className="size-[1.15rem]" />
          </span>
          {!collapsed ? (
            <span className="min-w-0">
              <span className="block truncate text-[0.95rem] font-semibold tracking-tight text-slate-950">MediFlow</span>
              <span className="mt-0.5 block truncate text-[0.65rem] font-medium uppercase tracking-[0.12em] text-slate-400">Platform console</span>
            </span>
          ) : <span className="sr-only">MediFlow platform console</span>}
        </Link>
        {mobile ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="ml-2 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        ) : onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {collapsed ? <PanelLeftOpen aria-hidden="true" className="size-[1.05rem]" /> : <PanelLeftClose aria-hidden="true" className="size-[1.05rem]" />}
          </button>
        ) : null}
      </div>

      <NavigationContents collapsed={collapsed} onNavigate={onNavigate} />

      <div className={`shrink-0 border-t border-slate-100 p-3 ${collapsed ? "flex justify-center" : ""}`}>
        {collapsed ? (
          <div className="group relative" title={`${fullName(user)} — platform administrator`}>
            <UserAvatar user={user} size="sm" />
            <div className="sr-only">{fullName(user)}, platform administrator</div>
            <div className="mt-3 flex justify-center">
              <LogoutButton appearance="icon" />
            </div>
          </div>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-3 rounded-xl bg-slate-50 px-3 py-3">
              <UserAvatar user={user} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">{fullName(user)}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                  <ShieldCheck aria-hidden="true" className="size-3.5 text-teal-700" />
                  Platform administrator
                </p>
              </div>
            </div>
            <LogoutButton appearance="sidebar" />
          </>
        )}
      </div>
    </div>
  );
}

function ProfileMenu({ user }: { user: SafeUser }) {
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl p-1.5 outline-none transition hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
        <UserAvatar user={user} size="sm" />
        <span className="hidden max-w-36 text-left sm:block">
          <span className="block truncate text-sm font-semibold text-slate-800">{fullName(user)}</span>
          <span className="mt-0.5 block text-xs text-slate-500">Administrator</span>
        </span>
        <ChevronDown aria-hidden="true" className="hidden size-4 text-slate-400 transition group-open:rotate-180 sm:block" />
        <span className="sr-only">Open administrator profile menu</span>
      </summary>
      <div className="absolute right-0 top-[calc(100%+0.6rem)] z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10">
        <div className="border-b border-slate-100 px-3 py-3">
          <p className="truncate text-sm font-semibold text-slate-900">{fullName(user)}</p>
          <p className="mt-1 break-all text-xs text-slate-500">{user.email}</p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-[0.7rem] font-semibold text-teal-800 ring-1 ring-inset ring-teal-100">
            <ShieldCheck aria-hidden="true" className="size-3.5" /> Platform administrator
          </span>
        </div>
        <div className="p-1">
          <LogoutButton appearance="menu" />
        </div>
      </div>
    </details>
  );
}

export function AdminShell({ user, children }: AdminShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileDialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;
    if (mobileOpen && !dialog.open) dialog.showModal();
    if (!mobileOpen && dialog.open) dialog.close();
  }, [mobileOpen]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false);
    };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  const currentTitle = pathname === "/admin/dashboard" ? "Dashboard" : "Administration";

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900">
      <aside className={`fixed inset-y-0 left-0 z-30 hidden border-r border-slate-200/80 bg-white lg:flex ${collapsed ? "w-[5.25rem]" : "w-[17rem]"} flex-col transition-[width] duration-200`}>
        <Sidebar user={user} collapsed={collapsed} onToggleCollapse={() => setCollapsed((value) => !value)} />
      </aside>

      <dialog
        ref={mobileDialogRef}
        aria-label="Mobile platform navigation"
        onClose={() => setMobileOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setMobileOpen(false);
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-auto max-w-none border-0 bg-transparent p-0 text-left backdrop:bg-slate-950/45 open:flex lg:hidden"
      >
        <div className="h-full w-[18rem] max-w-[calc(100vw-3rem)] border-r border-slate-200 bg-white shadow-2xl shadow-slate-950/20">
          <Sidebar
            user={user}
            collapsed={false}
            mobile
            onClose={() => setMobileOpen(false)}
            onNavigate={() => setMobileOpen(false)}
          />
        </div>
        <button type="button" className="min-w-0 flex-1 cursor-default" aria-label="Close navigation overlay" onClick={() => setMobileOpen(false)} />
      </dialog>

      <div className={`min-h-screen min-w-0 transition-[padding] duration-200 ${collapsed ? "lg:pl-[5.25rem]" : "lg:pl-[17rem]"}`}>
        <header className="sticky top-0 z-20 flex h-[4.5rem] min-w-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur sm:px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 lg:hidden"
            >
              <Menu aria-hidden="true" className="size-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden items-center gap-2 text-xs text-slate-400 sm:flex">
                <span>Platform</span>
                <span aria-hidden="true">/</span>
                <span className="truncate font-medium text-slate-600">{currentTitle}</span>
              </div>
              <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:mt-0.5 sm:text-[1.05rem]">{currentTitle}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 md:inline-flex">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
              Admin access active
            </span>
            <ProfileMenu user={user} />
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
