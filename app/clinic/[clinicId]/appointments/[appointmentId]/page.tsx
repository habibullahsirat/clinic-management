import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CalendarDays, ChevronLeft, Clock3, UserRound } from "lucide-react";
import { AppointmentActions } from "@/components/appointment/appointment-actions";
import { requireAppointmentAccess } from "@/lib/appointments/authorization";
import { getAppointment } from "@/lib/appointments/data";
import { formatClinicDateTime } from "@/lib/appointments/timezone";
import { isObjectId } from "@/lib/utils/object-id";
import { getEligibleAppointmentEncounterContext } from "@/lib/encounters/data";

export const metadata: Metadata = { title: "Appointment details" };
export default async function AppointmentDetailPage({ params }: { params: Promise<{ clinicId: string; appointmentId: string }> }) {
  await connection();
  const { clinicId, appointmentId } = await params;
  if (!isObjectId(clinicId) || !isObjectId(appointmentId)) notFound();
  const access = await requireAppointmentAccess(clinicId, "read");
  const appointment = await getAppointment(clinicId, appointmentId, access.doctorScopeId);
  if (!appointment) notFound();
  const duration = Math.round((Date.parse(appointment.endAt) - Date.parse(appointment.startAt)) / 60_000);
  const encounterContext = access.access.role === "DOCTOR" && access.doctorScopeId === appointment.doctor?.id && ["CONFIRMED", "COMPLETED"].includes(appointment.status)
    ? await getEligibleAppointmentEncounterContext(clinicId, appointmentId, access.doctorScopeId)
    : null;
  return <main className="mx-auto w-full max-w-5xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><Link href={`/clinic/${clinicId}/appointments`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft className="size-4" /> Appointments</Link>
    <header className="mt-5 flex flex-wrap items-start justify-between gap-4"><div><p className="font-mono text-sm font-semibold text-teal-800">{appointment.appointmentNumber}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Appointment details</h1></div><span className="rounded-full bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900">{appointment.status.replaceAll("_", " ")}</span></header>
    <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-2"><section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-900">Schedule</h2><dl className="mt-4 space-y-4"><div><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500"><CalendarDays className="size-3.5" /> Start</dt><dd className="mt-1 text-sm text-slate-800">{formatClinicDateTime(new Date(appointment.startAt), appointment.timezone)}</dd></div><div><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500"><Clock3 className="size-3.5" /> End / duration</dt><dd className="mt-1 text-sm text-slate-800">{formatClinicDateTime(new Date(appointment.endAt), appointment.timezone)} · {duration} minutes</dd></div><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Clinic timezone</dt><dd className="mt-1 break-all text-sm text-slate-800">{appointment.timezone}</dd></div></dl></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-900">Patient and doctor</h2><dl className="mt-4 space-y-4"><div><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500"><UserRound className="size-3.5" /> Patient</dt><dd className="mt-1 text-sm text-slate-800">{appointment.patient ? `${appointment.patient.patientNumber} · ${appointment.patient.name}` : "Patient unavailable"}</dd></div><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Doctor</dt><dd className="mt-1 text-sm text-slate-800">{appointment.doctor ? `${appointment.doctor.doctorNumber} · ${appointment.doctor.name} · ${appointment.doctor.specialization}` : "Doctor unavailable"}</dd></div></dl></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-900">Scheduling notes</h2><dl className="mt-4 space-y-4"><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Reason</dt><dd className="mt-1 break-words text-sm text-slate-800">{appointment.reason || "Not provided"}</dd></div><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Notes</dt><dd className="mt-1 whitespace-pre-line break-words text-sm text-slate-800">{appointment.notes || "No notes"}</dd></div></dl></section>
      {appointment.status === "CANCELLED" ? <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5"><h2 className="font-semibold text-rose-900">Cancellation</h2><p className="mt-2 text-sm text-rose-800">{appointment.cancellationReason || "No reason provided"}</p>{appointment.cancelledAt ? <p className="mt-1 text-xs text-rose-700">Cancelled {formatClinicDateTime(new Date(appointment.cancelledAt), appointment.timezone)}</p> : null}</section> : null}
    </div>{encounterContext && !encounterContext.alreadyHasEncounter ? <div className="mt-5"><Link href={`/clinic/${clinicId}/encounters/new?appointmentId=${appointmentId}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900">Start clinical encounter</Link></div> : null}<div className="mt-5"><AppointmentActions clinicId={clinicId} appointmentId={appointmentId} status={appointment.status} canManage={access.canManageAppointments} /></div>
  </main>;
}
