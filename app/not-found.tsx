import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
        <p className="text-sm font-semibold tracking-[0.16em] text-teal-800">404 · PAGE NOT FOUND</p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">We can’t find that page</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">The address may be incorrect, or the page may have moved.</p>
        <Link href="/" className="mt-7 inline-flex rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">Return to MediFlow</Link>
      </section>
    </main>
  );
}
