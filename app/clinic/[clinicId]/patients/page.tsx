import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight, Search, UserRoundPlus, UsersRound } from "lucide-react";
import { requirePatientClinicPageAccess } from "@/lib/patients/authorization";
import { listPatients, patientPageSize } from "@/lib/patients/data";
import { isObjectId } from "@/lib/utils/object-id";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Patients", description: "Clinic patient directory" };
type Params = Promise<{ clinicId: string }>;
type SearchParams = Promise<{ q?: string; status?: string; page?: string }>;

export default async function PatientDirectoryPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const { clinicId } = await params;
  if (!isObjectId(clinicId)) notFound();
  await requirePatientClinicPageAccess(clinicId);
  const values = await searchParams;
  const page = values.page && /^\d{1,7}$/.test(values.page) ? Math.max(1, Number(values.page)) : 1;
  const status = values.status === "active" || values.status === "inactive" ? values.status : "all";
  const search = values.q?.trim().slice(0, 100) ?? "";
  const result = await listPatients({ clinicId, page, status, search });
  const query = new URLSearchParams({ ...(search ? { q: search } : {}), ...(status !== "all" ? { status } : {}) });
  const previous = new URLSearchParams(query); previous.set("page", String(Math.max(1, result.page - 1)));
  const next = new URLSearchParams(query); next.set("page", String(Math.min(Math.max(1, result.totalPages), result.page + 1)));

  return (
    <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0"><p className="text-sm font-semibold text-teal-800">Clinic workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Patients</h1><p className="mt-2 text-sm leading-6 text-slate-600">Manage patient contact and registration information for this clinic.</p></div>
        <Link href={`/clinic/${clinicId}/patients/new`} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-900"><UserRoundPlus aria-hidden="true" className="size-4" /> Register patient</Link>
      </header>
      <form action={`/clinic/${clinicId}/patients`} className="mt-7 grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:p-4">
        <label className="relative block min-w-0"><span className="sr-only">Search patients</span><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input name="q" type="search" maxLength={100} defaultValue={search} placeholder="Search number, name, phone or email" className="h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
        <label><span className="sr-only">Filter by patient status</span><select name="status" defaultValue={status} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        <button className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">Apply</button>
      </form>
      <section aria-label="Patient results" className="mt-5">
        <div className="mb-3 flex items-center justify-between gap-3 text-sm text-slate-500"><p>{result.total} {result.total === 1 ? "patient" : "patients"}</p>{result.total ? <p>Page {result.page} of {Math.max(1, result.totalPages)}</p> : null}</div>
        {!result.items.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center"><span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-800"><UsersRound aria-hidden="true" className="size-6" /></span><h2 className="mt-4 font-semibold text-slate-900">{search || status !== "all" ? "No patients match these filters" : "No patients registered"}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">{search || status !== "all" ? "Adjust the search or status filter to see other records." : "Register a patient to start this clinic's directory."}</p>{!search && status === "all" ? <Link href={`/clinic/${clinicId}/patients/new`} className="mt-5 inline-flex h-10 items-center rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white">Register first patient</Link> : null}</div> : <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:block">
            <div className="grid grid-cols-[minmax(8rem,1fr)_minmax(10rem,1.5fr)_minmax(9rem,1fr)_minmax(10rem,1.2fr)_7rem_8rem] gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500"><span>Patient number</span><span>Name</span><span>Phone</span><span>Email</span><span>Status</span><span>Registered</span></div>
            {result.items.map((patient) => <Link key={patient.id} href={`/clinic/${clinicId}/patients/${patient.id}`} className="grid grid-cols-[minmax(8rem,1fr)_minmax(10rem,1.5fr)_minmax(9rem,1fr)_minmax(10rem,1.2fr)_7rem_8rem] items-center gap-4 border-b border-slate-100 px-5 py-4 last:border-0 hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-700"><span className="font-mono text-xs text-teal-800">{patient.patientNumber}</span><span className="truncate text-sm font-semibold text-slate-900">{patient.firstName} {patient.lastName}</span><span className="truncate text-sm text-slate-600">{patient.contactPhone}</span><span className="truncate text-sm text-slate-600">{patient.email || "—"}</span><span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${patient.status === "ACTIVE" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{patient.status === "ACTIVE" ? "Active" : "Inactive"}</span><time className="text-sm text-slate-600" dateTime={patient.createdAt}>{patient.createdAt ? new Date(patient.createdAt).toLocaleDateString() : "—"}</time></Link>)}
          </div>
          <div className="space-y-3 xl:hidden">{result.items.map((patient) => <Link key={patient.id} href={`/clinic/${clinicId}/patients/${patient.id}`} className="block min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex min-w-0 justify-between gap-3"><span className="min-w-0"><span className="block font-mono text-xs text-teal-800">{patient.patientNumber}</span><span className="mt-1 block break-words text-sm font-semibold text-slate-900">{patient.firstName} {patient.lastName}</span></span><span className={`h-fit shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${patient.status === "ACTIVE" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{patient.status === "ACTIVE" ? "Active" : "Inactive"}</span></div><p className="mt-3 break-all text-sm text-slate-600">{patient.contactPhone}</p>{patient.email ? <p className="mt-1 break-all text-sm text-slate-500">{patient.email}</p> : null}<time className="mt-3 block text-xs text-slate-500" dateTime={patient.createdAt}>Registered {patient.createdAt ? new Date(patient.createdAt).toLocaleDateString() : "—"}</time></Link>)}</div>
          {result.totalPages > 1 ? <nav aria-label="Patient pages" className="mt-5 flex items-center justify-between gap-2"><Link aria-disabled={result.page <= 1} href={`/clinic/${clinicId}/patients?${previous}`} className={`inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 ${result.page <= 1 ? "pointer-events-none opacity-50" : "hover:bg-slate-50"}`}><ChevronLeft aria-hidden="true" className="size-4" /> Previous</Link><span className="text-xs tabular-nums text-slate-500 sm:text-sm">{Math.min((result.page - 1) * patientPageSize + 1, result.total)}–{Math.min(result.page * patientPageSize, result.total)} of {result.total}</span><Link aria-disabled={result.page >= result.totalPages} href={`/clinic/${clinicId}/patients?${next}`} className={`inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 ${result.page >= result.totalPages ? "pointer-events-none opacity-50" : "hover:bg-slate-50"}`}>Next <ChevronRight aria-hidden="true" className="size-4" /></Link></nav> : null}
        </>}
      </section>
    </main>
  );
}
