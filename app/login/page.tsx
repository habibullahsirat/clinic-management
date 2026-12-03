import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, HeartPulse, ShieldCheck } from "lucide-react";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-cyan-50 via-slate-50 to-white px-6 py-12">
      <section className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 shadow-xl shadow-slate-900/[0.05] sm:p-10">
        <Link href="/" className="mb-10 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700">
          <ArrowLeft aria-hidden="true" className="size-4" /> Back to home
        </Link>
        <div className="mb-7 flex size-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm"><HeartPulse aria-hidden="true" className="size-6" /></div>
        <p className="text-sm font-semibold text-teal-800">MediFlow</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Sign in</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Authentication is planned for a future development phase. No account or sign-in service is connected yet.
        </p>
        <div className="mt-8 flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-teal-700" />
          <p>This page is a visual placeholder and does not collect credentials.</p>
        </div>
        <p className="mt-8 text-center text-xs text-slate-500">MediFlow initial development foundation</p>
      </section>
    </main>
  );
}
