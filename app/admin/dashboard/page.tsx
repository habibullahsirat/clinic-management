import type { Metadata } from "next";
import { HeartPulse, ShieldCheck } from "lucide-react";
import { LogoutButton } from "@/components/admin/logout-button";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { AuthError } from "@/lib/auth/errors";
import { notFound, redirect } from "next/navigation";

export const metadata: Metadata = { title: "Admin dashboard" };

export default async function AdminDashboardPage() {
  const user = await requirePlatformAdmin().catch((error: unknown) => {
    if (error instanceof AuthError && error.code === "UNAUTHENTICATED") redirect("/login");
    if (error instanceof AuthError && error.code === "FORBIDDEN") notFound();
    throw error;
  });

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-8 sm:px-10">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-teal-700 text-white"><HeartPulse aria-hidden="true" className="size-5" /></span>
            <div>
              <p className="text-sm font-semibold text-slate-900">MediFlow administration</p>
              <p className="text-xs text-slate-500">Platform access</p>
            </div>
          </div>
          <LogoutButton />
        </header>

        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
          <p className="text-sm font-semibold text-teal-800">Platform administrator</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Dashboard foundation</h1>
          <p className="mt-4 max-w-2xl leading-7 text-slate-600">
            You are signed in to the MediFlow platform. Administrative workflows and dashboard data will be introduced in later phases.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <span className="flex size-11 items-center justify-center rounded-xl bg-white text-teal-800 shadow-sm ring-1 ring-slate-200"><ShieldCheck aria-hidden="true" className="size-5" /></span>
            <div>
              <p className="font-medium text-slate-900">{user.firstName} {user.lastName}</p>
              <p className="mt-0.5 text-sm text-slate-600">{user.email}</p>
            </div>
            <span className="rounded-full border border-teal-100 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">{user.platformRole}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
