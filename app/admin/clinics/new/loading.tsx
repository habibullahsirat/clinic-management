export default function NewClinicLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading clinic form"
      className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
    >
      <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
      <div className="mt-7 h-9 w-64 max-w-full animate-pulse rounded bg-slate-200" />
      <div className="mt-3 h-4 w-full max-w-lg animate-pulse rounded bg-slate-100" />
      <div className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
        {[0, 1, 2, 3, 4, 5].map((field) => (
          <div key={field} className="space-y-2">
            <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
            <div className="h-11 animate-pulse rounded-lg bg-slate-100" />
          </div>
        ))}
      </div>
    </main>
  );
}
