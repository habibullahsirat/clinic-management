export default function Loading() {
  return (
    <main aria-label="Loading page" className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <div className="w-full max-w-xl animate-pulse rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="size-12 rounded-2xl bg-slate-200" />
        <div className="mt-7 h-4 w-36 rounded bg-slate-200" />
        <div className="mt-3 h-8 w-3/4 rounded bg-slate-200" />
        <div className="mt-5 h-4 w-full rounded bg-slate-100" />
        <div className="mt-2 h-4 w-5/6 rounded bg-slate-100" />
      </div>
    </main>
  );
}
