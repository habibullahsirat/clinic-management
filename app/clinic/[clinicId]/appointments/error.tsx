"use client";

export default function AppointmentsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="mx-auto max-w-3xl px-4 py-16 text-center"><h1 className="text-xl font-semibold text-slate-950">Appointments could not be loaded</h1><p className="mt-2 text-sm text-slate-600">Please try again. If the issue continues, contact your clinic administrator.</p><button type="button" onClick={reset} className="mt-5 min-h-10 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white">Try again</button></main>;
}
