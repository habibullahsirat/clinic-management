"use client";

import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Application route error", error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700">!</div>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-slate-950">This page couldn’t load</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">An unexpected error occurred. You can try loading the page again.</p>
        <Button type="button" onClick={reset} className="mt-7 h-auto gap-2 bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:ring-teal-700">
          <RotateCcw aria-hidden="true" className="size-4" /> Try again
        </Button>
      </section>
    </main>
  );
}
