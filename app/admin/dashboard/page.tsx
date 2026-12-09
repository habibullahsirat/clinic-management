import type { Metadata } from "next";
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

export default async function AdminDashboardPage() {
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
