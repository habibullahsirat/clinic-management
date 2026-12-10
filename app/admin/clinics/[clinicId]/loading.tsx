export default function ClinicDetailLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading clinic details"
      className="mx-auto w-full max-w-[min(100%,100rem)] min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
    >
      <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
      <div className="mt-7 border-b border-slate-200 pb-6">
        <div className="h-6 w-24 animate-pulse rounded-full bg-slate-100" />
        <div className="mt-4 h-9 w-80 max-w-full animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-4 w-full max-w-xl animate-pulse rounded bg-slate-100" />
      </div>
      <div className="mt-6 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(19rem,0.8fr)]">
        {[0, 1].map((panel) => (
          <div key={panel} className="min-h-72 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" />
        ))}
      </div>
    </main>
  );
}
