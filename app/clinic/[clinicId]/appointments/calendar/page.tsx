import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireAppointmentAccess } from "@/lib/appointments/authorization";
import { getClinicTimezone, listAppointments } from "@/lib/appointments/data";
import { addLocalDays, clinicLocalDate, formatClinicDateTime, resolveClinicLocalTime, validateLocalDate } from "@/lib/appointments/timezone";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Appointment calendar" };
type View = "day" | "week" | "month";
function addMonths(value: string, count: number) {
  const [year, month] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1 + count, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
}
function todayIn(timezone: string) { return clinicLocalDate(new Date(), timezone); }

export default async function AppointmentCalendarPage({ params, searchParams }: { params: Promise<{ clinicId: string }>; searchParams: Promise<{ date?: string; view?: string }> }) {
  await connection();
  const { clinicId } = await params;
  if (!isObjectId(clinicId)) notFound();
  const access = await requireAppointmentAccess(clinicId, "read");
  const query = await searchParams;
  const clinic = await getClinicTimezone(clinicId);
  if (!clinic) notFound();
  let date: string;
  try { date = validateLocalDate(query.date ?? todayIn(clinic.timezone)); } catch { date = todayIn(clinic.timezone); }
  const view: View = query.view === "week" || query.view === "month" ? query.view : "day";
  let fromDate = date; let untilDate: string;
  if (view === "day") untilDate = addLocalDays(date, 1);
  else if (view === "week") {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay(); fromDate = addLocalDays(date, -weekday); untilDate = addLocalDays(fromDate, 7);
  } else {
    const firstDay = `${date.slice(0, 7)}-01`; fromDate = firstDay; untilDate = addMonths(firstDay, 1);
  }
  const from = resolveClinicLocalTime(fromDate, "00:00", clinic.timezone);
  const to = resolveClinicLocalTime(untilDate, "00:00", clinic.timezone);
  const result = await listAppointments({ clinicId, page: 1, pageSize: 200, search: "", status: "all", from, to, doctorScopeId: access.doctorScopeId });
  const step = view === "day" ? 1 : view === "week" ? 7 : 1;
  const periodDates: string[] = [];
  for (let current = fromDate; current < untilDate; current = view === "month" ? addLocalDays(current, 1) : addLocalDays(current, step)) periodDates.push(current);
  const previousDate = view === "month" ? addMonths(fromDate, -1) : addLocalDays(date, view === "week" ? -7 : -1);
  const nextDate = view === "month" ? untilDate : addLocalDays(date, view === "week" ? 7 : 1);
  const href = (targetDate: string, targetView = view) => `/clinic/${clinicId}/appointments/calendar?date=${targetDate}&view=${targetView}`;
  return <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><header className="flex flex-wrap items-end justify-between gap-4"><div><Link href={`/clinic/${clinicId}/appointments`} className="text-sm font-medium text-teal-800 hover:underline">Appointments</Link><h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Calendar</h1><p className="mt-1 text-sm text-slate-600">Clinic time · {clinic.timezone}</p></div><form className="flex flex-wrap gap-2"><label className="sr-only" htmlFor="calendar-date">Calendar date</label><input id="calendar-date" name="date" type="date" defaultValue={date} className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm" /><select name="view" defaultValue={view} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></select><button className="min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white">Go</button></form></header>
    <nav aria-label="Calendar date navigation" className="mt-5 flex items-center justify-between rounded-xl border border-slate-200 bg-white p-2"><Link href={href(previousDate)} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 text-sm font-medium hover:bg-slate-50"><ChevronLeft className="size-4" /> Previous</Link><p className="text-sm font-semibold text-slate-800">{view === "month" ? new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${fromDate}T00:00:00Z`)) : view === "week" ? `${fromDate} – ${addLocalDays(untilDate, -1)}` : date}</p><Link href={href(nextDate)} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 text-sm font-medium hover:bg-slate-50">Next <ChevronRight className="size-4" /></Link></nav>
    <div className="mt-5 space-y-3">{periodDates.map((day) => {
      const items = result.items.filter((item) => clinicLocalDate(new Date(item.startAt), item.timezone) === day);
      return <section key={day} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><h2 className="text-sm font-semibold text-slate-900">{new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`))}</h2>{items.length ? <ul className="mt-3 divide-y divide-slate-100">{items.map((item) => <li key={item.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><Link href={`/clinic/${clinicId}/appointments/${item.id}`} className="font-semibold text-teal-900 hover:underline">{item.appointmentNumber}</Link><p className="mt-1 break-words text-sm text-slate-700">{item.patientName} · {item.doctorName}</p></div><div className="text-right"><p className="text-sm font-medium text-slate-800">{formatClinicDateTime(new Date(item.startAt), item.timezone)}</p><p className="mt-1 text-xs text-slate-500">{item.status.replaceAll("_", " ")}</p></div></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No appointments scheduled.</p>}</section>;
    })}</div>{result.total > result.items.length ? <p className="mt-4 text-center text-xs text-slate-500">Showing the first {result.items.length} appointments in this period.</p> : null}
  </main>;
}
