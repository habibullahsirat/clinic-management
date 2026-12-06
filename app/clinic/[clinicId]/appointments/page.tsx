import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { requireAppointmentAccess } from "@/lib/appointments/authorization";
import { getClinicTimezone, listAppointments } from "@/lib/appointments/data";
import { addLocalDays, formatClinicDateTime, resolveClinicLocalTime, validateLocalDate } from "@/lib/appointments/timezone";
import { isObjectId } from "@/lib/utils/object-id";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Appointments" };
type SearchParams = Promise<{ page?: string; q?: string; status?: string; from?: string; to?: string }>;

export default async function AppointmentsPage({ params, searchParams }: { params: Promise<{ clinicId: string }>; searchParams: SearchParams }) {
  await connection();
  const { clinicId } = await params;
  if (!isObjectId(clinicId)) notFound();
  const access = await requireAppointmentAccess(clinicId, "read");
  const values = await searchParams;
  const page = /^\d{1,7}$/.test(values.page ?? "1") ? Math.max(1, Number(values.page ?? 1)) : 1;
  const status = values.status && ["SCHEDULED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"].includes(values.status) ? values.status : "all";
  const search = (values.q ?? "").slice(0, 100);
  const clinic = await getClinicTimezone(clinicId);
  if (!clinic) notFound();
  let from: Date | undefined; let to: Date | undefined;
  try {
    if (values.from) from = resolveClinicLocalTime(validateLocalDate(values.from), "00:00", clinic.timezone);
    if (values.to) to = resolveClinicLocalTime(addLocalDays(validateLocalDate(values.to), 1), "00:00", clinic.timezone);
  } catch { from = undefined; to = undefined; }
  const result = await listAppointments({ clinicId, page, search, status, from, to, doctorScopeId: access.doctorScopeId });
  const canManage = access.canManageAppointments;
  const query = new URLSearchParams();
  if (search) query.set("q", search); if (status !== "all") query.set("status", status);
  if (values.from) query.set("from", values.from); if (values.to) query.set("to", values.to);
  const suffix = query.toString() ? `&${query.toString()}` : "";
  return <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 sm:px-6 sm:py-8">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold text-teal-800">Clinic workspace</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Appointments</h1><p className="mt-2 text-sm text-slate-600">Scheduling and appointment history · {clinic.timezone}</p></div><div className="flex flex-wrap gap-2"><Link href={`/clinic/${clinicId}/appointments/calendar`} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><CalendarDays className="size-4" /> Calendar</Link>{canManage ? <Link href={`/clinic/${clinicId}/appointments/new`} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-800 px-3 text-sm font-semibold text-white hover:bg-teal-900"><Plus className="size-4" /> Schedule</Link> : null}</div></header>
    <form className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-xs font-medium text-slate-600">Search<input name="q" defaultValue={search} placeholder="Appointment, patient, doctor" className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
      <label className="text-xs font-medium text-slate-600">Status<select name="status" defaultValue={status} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"><option value="all">All statuses</option>{["SCHEDULED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="text-xs font-medium text-slate-600">From clinic date<input type="date" name="from" defaultValue={values.from} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
      <label className="text-xs font-medium text-slate-600">Through clinic date<input type="date" name="to" defaultValue={values.to} className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm" /></label>
      <button className="mt-auto min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white">Apply filters</button>
    </form>
    {result.items.length ? <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Appointment</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Doctor</th><th className="px-4 py-3">Clinic time</th><th className="px-4 py-3">Duration</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{result.items.map((item) => <tr key={item.id} className="hover:bg-slate-50"><td className="px-4 py-3"><Link href={`/clinic/${clinicId}/appointments/${item.id}`} className="font-semibold text-teal-900 hover:underline">{item.appointmentNumber}</Link></td><td className="px-4 py-3">{item.patientName}</td><td className="px-4 py-3">{item.doctorName}</td><td className="px-4 py-3">{formatClinicDateTime(new Date(item.startAt), item.timezone)}</td><td className="px-4 py-3">{Math.round((Date.parse(item.endAt) - Date.parse(item.startAt)) / 60_000)} min</td><td className="px-4 py-3"><span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900">{item.status.replaceAll("_", " ")}</span></td></tr>)}</tbody></table></div></div> : <section className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center"><CalendarDays className="mx-auto size-8 text-slate-400" /><h2 className="mt-3 font-semibold text-slate-900">No appointments found</h2><p className="mt-1 text-sm text-slate-600">Appointments matching these filters will appear here.</p></section>}
    {result.totalPages > 1 ? <nav aria-label="Appointment pages" className="mt-4 flex justify-end gap-2"><Link aria-disabled={result.page <= 1} href={`/clinic/${clinicId}/appointments?page=${Math.max(1, result.page - 1)}${suffix}`} className={`inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-sm ${result.page <= 1 ? "pointer-events-none opacity-50" : ""}`}><ChevronLeft className="size-4" /> Previous</Link><span className="self-center text-sm text-slate-600">Page {result.page} of {result.totalPages}</span><Link aria-disabled={result.page >= result.totalPages} href={`/clinic/${clinicId}/appointments?page=${Math.min(result.totalPages, result.page + 1)}${suffix}`} className={`inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-sm ${result.page >= result.totalPages ? "pointer-events-none opacity-50" : ""}`}>Next <ChevronRight className="size-4" /></Link></nav> : null}
  </main>;
}
