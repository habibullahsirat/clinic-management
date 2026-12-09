"use client";

export default function ClinicsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6" role="alert">
      <div className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-950">
          Clinic information is unavailable
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          We could not load the clinic workspace. Try again in a moment.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
