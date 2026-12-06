"use client";

import useSWR from "swr";
import Link from "next/link";
import {
  Activity,
  Building2,
  CircleAlert,
  ClipboardList,
  RefreshCw,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { fetcher, FetchError } from "@/lib/DataFetch/fetcher";
import type { PlatformDashboardSummary } from "@/lib/admin/dashboard";
import type { SafeUser } from "@/types/auth";

interface DashboardOverviewProps {
  user: SafeUser;
  initialSummary: PlatformDashboardSummary | null;
  formattedDate: string;
  dateTime: string;
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function SummarySkeleton() {
  return (
    <div aria-label="Loading platform summary" aria-busy="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="min-h-40 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <div className="h-3 w-28 rounded bg-slate-100" />
            <div className="size-10 rounded-xl bg-slate-100" />
          </div>
          <div className="mt-7 h-8 w-20 rounded bg-slate-100" />
          <div className="mt-3 h-3 w-36 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

function DashboardError({ status }: { status?: number }) {
  const expired = status === 401;
  const forbidden = status === 403;

  return (
    <section role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 ring-1 ring-amber-200">
          <CircleAlert aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h2 className="font-semibold text-slate-900">
            {expired ? "Your session has expired" : forbidden ? "Access is no longer available" : "Platform summary is unavailable"}
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {expired
              ? "Sign in again to continue viewing platform data."
              : forbidden
                ? "This account no longer has platform administrator access."
                : "We could not refresh the platform totals. Try again shortly."}
          </p>
          {(expired || forbidden) ? (
            <Link href="/login" className="mt-3 inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold text-teal-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
              Return to sign in
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function DashboardOverview({ user, initialSummary, formattedDate, dateTime }: DashboardOverviewProps) {
  const { data, error, isLoading, isValidating, mutate } = useSWR<PlatformDashboardSummary>(
    "/api/admin/dashboard/summary",
    fetcher,
    { fallbackData: initialSummary ?? undefined, revalidateOnFocus: true },
  );
  const errorStatus = error instanceof FetchError ? error.status : undefined;
  const authorizationLost = errorStatus === 401 || errorStatus === 403;

  const metricCards = data ? [
    {
      label: "Registered users",
      value: data.users.total,
      detail: `${formatCount(data.users.active)} active accounts`,
      icon: UsersRound,
      iconClass: "bg-sky-50 text-sky-700 ring-sky-100",
    },
    {
      label: "Clinics",
      value: data.clinics.total,
      detail: `${formatCount(data.clinics.active)} active clinics`,
      icon: Building2,
      iconClass: "bg-teal-50 text-teal-800 ring-teal-100",
    },
    {
      label: "Memberships",
      value: data.memberships.total,
      detail: `${formatCount(data.memberships.active)} active memberships`,
      icon: ClipboardList,
      iconClass: "bg-violet-50 text-violet-700 ring-violet-100",
    },
    {
      label: "Platform administrators",
      value: data.platformAdministrators,
      detail: "Accounts with platform-wide access",
      icon: ShieldCheck,
      iconClass: "bg-amber-50 text-amber-700 ring-amber-100",
    },
  ] : [];

  return (
    <main className="mx-auto w-full max-w-[min(100%,100rem)] px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-9">
      <section className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-teal-800">Platform overview</p>
          <h2 className="mt-2 text-[1.65rem] font-semibold leading-tight tracking-[-0.035em] text-slate-950 sm:text-3xl">
            Welcome back, {user.firstName}.
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-[0.95rem]">
            A clear view of registered accounts, clinics, and memberships across MediFlow.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 shadow-sm md:self-auto">
          <Activity aria-hidden="true" className="size-4 text-teal-700" />
          <time dateTime={dateTime}>{formattedDate}</time>
        </div>
      </section>

      <section aria-labelledby="summary-title">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 id="summary-title" className="text-base font-semibold tracking-tight text-slate-900">Platform summary</h3>
            <p className="mt-1 text-sm text-slate-500">Current totals from the platform database</p>
          </div>
          {data && !authorizationLost ? (
            <button
              type="button"
              onClick={() => void mutate()}
              disabled={isValidating}
              className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-600 transition hover:bg-white hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw aria-hidden="true" className={`size-4 ${isValidating ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          ) : null}
        </div>

        {isLoading && !data ? <SummarySkeleton /> : null}
        {error && (!data || authorizationLost) ? <DashboardError status={errorStatus} /> : null}
        {error && data && !authorizationLost ? (
          <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              {error instanceof FetchError && error.status === 401
                ? "Your session may have expired. The values shown are from the last successful refresh."
                : "The latest refresh failed. Showing the last successfully loaded totals."}
            </span>
          </div>
        ) : null}

        {data && !authorizationLost ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
            {metricCards.map((metric) => {
              const Icon = metric.icon;
              return (
                <article key={metric.label} className="group min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.025)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-sm font-medium text-slate-600">{metric.label}</h4>
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${metric.iconClass}`}>
                      <Icon aria-hidden="true" className="size-[1.15rem]" />
                    </span>
                  </div>
                  <p className="mt-6 text-3xl font-semibold tracking-[-0.04em] tabular-nums text-slate-950">{formatCount(metric.value)}</p>
                  <p className="mt-2 truncate text-xs text-slate-500">{metric.detail}</p>
                </article>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="mt-8 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <article className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.025)] sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-100">
              <ShieldCheck aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h3 className="font-semibold tracking-tight text-slate-900">Administrator access</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">Your platform role is verified on the server for every protected admin request.</p>
            </div>
          </div>
          <div className="mt-5 flex min-w-0 flex-col gap-3 rounded-xl bg-slate-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{user.firstName} {user.lastName}</p>
              <p className="mt-0.5 break-all text-xs text-slate-500">{user.email}</p>
            </div>
            <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-teal-200 bg-white px-2.5 py-1 text-xs font-semibold text-teal-800">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-teal-600" />
              {user.platformRole === "PLATFORM_ADMIN" ? "Platform admin" : "Standard user"}
            </span>
          </div>
        </article>

        <article className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_2px_8px_rgba(15,23,42,0.025)] sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-100">
              <Activity aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h3 className="font-semibold tracking-tight text-slate-900">Getting started</h3>
              <p className="mt-1 text-sm text-slate-500">Your platform workspace is ready</p>
            </div>
          </div>
          <p className="mt-5 text-sm leading-6 text-slate-600">
            This overview uses live database totals. Clinic operations and other management workflows will appear here as they are implemented.
          </p>
          <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs font-medium text-slate-500">
            <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
            Summary refreshes when the page is revisited or refreshed
          </div>
        </article>
      </section>
    </main>
  );
}
