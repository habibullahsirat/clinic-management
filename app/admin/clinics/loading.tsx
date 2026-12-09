export default function ClinicsLoading() {
  return (
    <main
      className="mx-auto w-full max-w-[min(100%,100rem)] px-4 py-7 sm:px-6 lg:px-8"
      aria-busy="true"
    >
      <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200" />
      <div className="mt-3 h-5 w-80 max-w-full animate-pulse rounded bg-slate-100" />
      <div className="mt-8 h-14 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
      <div className="mt-4 space-y-3">
        {[0, 1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-20 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200"
          />
        ))}
      </div>
      <span className="sr-only">Loading clinics</span>
    </main>
  );
}
