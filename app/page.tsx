import Link from "next/link";
import { ArrowRight, CalendarDays, HeartPulse, ShieldCheck, UsersRound } from "lucide-react";

const capabilities = [
  {
    icon: UsersRound,
    title: "A clearer clinic experience",
    description: "A considered foundation for the people, care, and operations that keep a clinic moving.",
  },
  {
    icon: CalendarDays,
    title: "Built for daily care",
    description: "A shared home for the workflows clinics need, ready to grow in deliberate phases.",
  },
  {
    icon: ShieldCheck,
    title: "Privacy by design",
    description: "A multi-tenant architecture planned around secure access and careful data boundaries.",
  },
];

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-50 via-white to-slate-50">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <Link href="/" className="flex items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700">
          <span className="flex size-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm"><HeartPulse aria-hidden="true" className="size-5" /></span>
          <span className="text-lg font-semibold tracking-tight text-slate-900">MediFlow</span>
        </Link>
        <Link href="/login" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:border-teal-200 hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
          Sign in <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </header>

      <section className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-14 px-6 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:px-10 lg:py-24">
        <div className="max-w-2xl">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-teal-100 bg-white/80 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-teal-800 shadow-sm">
            <span className="size-1.5 rounded-full bg-teal-500" /> Clinic management, thoughtfully connected
          </p>
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight text-slate-950 sm:text-6xl lg:text-7xl">
            Better care starts with a <span className="text-teal-700">clearer flow.</span>
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600">
            MediFlow is a clinic management SaaS foundation designed to bring essential clinic workflows together with care, clarity, and privacy at its core.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link href="/login" className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
              Continue to sign in <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            <span className="text-sm text-slate-500">A new foundation, built for clinics.</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-lg">
          <div aria-hidden="true" className="absolute -inset-5 rounded-[2rem] bg-gradient-to-br from-teal-100/70 via-cyan-50 to-blue-100/50 blur-2xl" />
          <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-900/[0.06] sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-6">
              <div>
                <p className="text-sm font-medium text-slate-500">Welcome to</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">MediFlow</p>
              </div>
              <span className="flex size-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700"><HeartPulse aria-hidden="true" className="size-6" /></span>
            </div>
            <div className="space-y-3 py-6">
              {capabilities.map(({ icon: Icon, title, description }) => (
                <div key={title} className="flex gap-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm ring-1 ring-slate-200/70"><Icon aria-hidden="true" className="size-5" /></span>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
                    <p className="mt-1 text-sm leading-5 text-slate-600">{description}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-cyan-50/70 px-4 py-3 text-xs leading-5 text-slate-600">
              <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-teal-700" /> This project is an initial development foundation.
            </div>
          </div>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-7xl px-6 pb-7 text-xs text-slate-500 lg:px-10">
        © MediFlow. Designed for a more connected clinic experience.
      </footer>
    </main>
  );
}
