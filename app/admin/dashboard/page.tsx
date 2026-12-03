import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, HeartPulse, ShieldCheck } from "lucide-react";

export const metadata: Metadata = { title: "Admin dashboard" };

export default function AdminDashboardPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <section className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-800"><HeartPulse aria-hidden="true" className="size-6" /></div>
        <p className="mt-7 text-sm font-semibold text-teal-800">MediFlow administration</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Dashboard foundation</h1>
        <p className="mt-4 leading-7 text-slate-600">
          The administrative route is in place. Dashboard data, authentication, and clinic workflows will be added in future phases.
        </p>
        <div className="mt-7 flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-teal-700" />
          <p>This foundation does not include authentication or live clinic data.</p>
        </div>
        <Link href="/" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700">
          <ArrowLeft aria-hidden="true" className="size-4" /> Return to home
        </Link>
      </section>
    </main>
  );
}
