import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { FileHeart } from "lucide-react";
import { requireClinicalPageAccess } from "@/lib/encounters/authorization";
import { listClinicEncounters } from "@/lib/encounters/data";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Clinical encounters" };
export default async function EncountersPage({ params, searchParams }: { params: Promise<{ clinicId: string }>; searchParams: Promise<{ page?: string; q?: string }> }) {
  await connection(); const { clinicId } = await params; const query = await searchParams;
  if (!isObjectId(clinicId)) notFound();
  const access = await requireClinicalPageAccess(clinicId, "read");
  const page = /^\d{1,7}$/.test(query.page ?? "1") ? Math.max(1, Number(query.page ?? 1)) : 1;
  const search = (query.q ?? "").trim().slice(0, 100);
  const result = await listClinicEncounters(clinicId, page, access.doctorId, search);
  const canCreate = access.canWrite;
  return <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-7 sm:px-6 lg:px-8"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-medium text-teal-800">Clinical workspace</p><h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Encounters</h1><p className="mt-2 text-sm text-slate-600">Clinic-scoped clinical records with role-limited access.</p></div>{canCreate ? <Link href={`/clinic/${clinicId}/encounters/new`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900"><FileHeart className="size-4" /> New encounter</Link> : null}</header>
    <form className="mt-6 flex gap-2"><input type="search" name="q" defaultValue={search} maxLength={100} placeholder="Search encounter number or complaint" className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-teal-700/30"/><button className="rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold">Search</button></form>
    <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="divide-y divide-slate-100">{result.items.map((item) => <Link key={item.id} href={`/clinic/${clinicId}/encounters/${item.id}`} className="flex min-w-0 flex-col gap-2 p-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between sm:px-5"><div className="min-w-0"><p className="font-mono text-sm font-semibold text-teal-800">{item.encounterNumber}</p><p className="mt-1 break-words text-sm font-medium text-slate-900">{item.chiefComplaint}</p><p className="mt-1 break-words text-xs text-slate-500">{item.patientName}{access.doctorId ? "" : ` · ${item.doctorName}`}</p></div><div className="flex shrink-0 items-center gap-3 text-xs text-slate-500"><span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">{item.status.replaceAll("_", " ")}</span><time dateTime={item.encounterDate}>{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.encounterDate))}</time></div></Link>)}{result.items.length === 0 ? <div className="px-5 py-14 text-center"><FileHeart className="mx-auto size-8 text-slate-400"/><h2 className="mt-3 font-semibold text-slate-900">No encounters yet</h2><p className="mt-1 text-sm text-slate-600">{search ? "No clinical records match this search." : canCreate ? "Start an encounter from an eligible appointment or create a walk-in record." : "Encounters will appear here when available."}</p></div> : null}</div></section>
    {result.totalPages > 1 ? <nav aria-label="Encounter pages" className="mt-4 flex justify-between text-sm"><Link aria-disabled={result.page <= 1} className="rounded-lg border bg-white px-3 py-2 aria-disabled:pointer-events-none aria-disabled:opacity-40" href={`?page=${Math.max(1, result.page - 1)}&q=${encodeURIComponent(search)}`}>Previous</Link><span className="py-2 text-slate-600">Page {result.page} of {result.totalPages}</span><Link aria-disabled={result.page >= result.totalPages} className="rounded-lg border bg-white px-3 py-2 aria-disabled:pointer-events-none aria-disabled:opacity-40" href={`?page=${Math.min(result.totalPages, result.page + 1)}&q=${encodeURIComponent(search)}`}>Next</Link></nav> : null}
  </main>;
}
