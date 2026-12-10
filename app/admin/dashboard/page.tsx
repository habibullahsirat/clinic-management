import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { DashboardOverview } from "@/components/admin/dashboard-overview";
import { getPlatformDashboardSummary } from "@/lib/admin/dashboard";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { AuthError } from "@/lib/auth/errors";
import { toDatabaseError } from "@/lib/database-errors";
import type { PlatformDashboardSummary } from "@/lib/admin/dashboard";
import type { SafeUser } from "@/types/auth";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "MediFlow platform administration overview.",
};

async function AdminDashboardContent() {
  let user: SafeUser;
  try {
    user = await requirePlatformAdmin();
  } catch (error) {
    if (error instanceof AuthError && error.code === "UNAUTHENTICATED")
      redirect("/login");
    if (error instanceof AuthError && error.code === "FORBIDDEN") notFound();
    throw error;
  }

  let initialSummary: PlatformDashboardSummary | null = null;
  try {
    initialSummary = await getPlatformDashboardSummary();
  } catch (error) {
    console.error(
      "Platform dashboard initial summary is unavailable:",
      toDatabaseError(error).code,
    );
  }

  const today = new Date();
  const formattedDate = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(today);

  return (
    <DashboardOverview
      user={user}
      initialSummary={initialSummary}
      formattedDate={formattedDate}
      dateTime={today.toISOString().slice(0, 10)}
    />
  );
}

function DashboardFallback() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading platform dashboard"
      className="mx-auto w-full max-w-[min(100%,100rem)] px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-9"
    >
      <div className="mb-8 space-y-3">
        <div className="h-4 w-36 animate-pulse rounded bg-slate-100" />
        <div className="h-9 w-72 max-w-full animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded bg-slate-100" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="min-h-40 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
            <div className="h-4 w-28 rounded bg-slate-100" />
            <div className="mt-8 h-8 w-20 rounded bg-slate-100" />
            <div className="mt-3 h-3 w-36 max-w-full rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </main>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
