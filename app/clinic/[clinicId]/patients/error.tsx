"use client";

import { useEffect } from "react";
export default function PatientError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Patient page rendering failed:", "A clinic-scoped page could not be loaded."); }, []);
  return <main className="mx-auto max-w-3xl px-4 py-16 text-center"><h1 className="text-xl font-semibold text-slate-900">Patient records are unavailable</h1><p className="mt-2 text-sm text-slate-600">We could not load this clinic page. Please try again.</p><button onClick={reset} className="mt-5 h-10 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white">Try again</button></main>;
}
