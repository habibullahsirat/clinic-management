export function ClinicRouteLoading({ label = "Loading clinic workspace" }: { label?: string }) {
  return (
    <main
      aria-busy="true"
      className="mx-auto w-full max-w-7xl min-w-0 px-4 py-7 sm:px-6 sm:py-9 lg:px-8"
    >
      <p role="status" className="sr-only">{label}</p>
      <div className="h-4 w-36 animate-pulse rounded bg-slate-100" />
      <div className="mt-3 h-9 w-72 max-w-full animate-pulse rounded bg-slate-200" />
      <div className="mt-3 h-4 w-full max-w-xl animate-pulse rounded bg-slate-100" />
      <div className="mt-7 grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="min-h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
            <div className="h-4 w-32 rounded bg-slate-100" />
            <div className="mt-5 h-4 w-full rounded bg-slate-100" />
            <div className="mt-3 h-4 w-2/3 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </main>
  );
}
