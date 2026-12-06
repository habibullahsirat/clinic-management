import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { AppointmentForm } from "@/components/appointment/appointment-form";
import { requireAppointmentAccess } from "@/lib/appointments/authorization";
import { getAppointment, listActiveAppointmentOptions } from "@/lib/appointments/data";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Reschedule appointment" };
function localValues(iso: string, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { date: `${values.year}-${values.month}-${values.day}`, time: `${values.hour}:${values.minute}` };
}

export default async function EditAppointmentPage({ params }: { params: Promise<{ clinicId: string; appointmentId: string }> }) {
  await connection();
  const { clinicId, appointmentId } = await params;
  if (!isObjectId(clinicId) || !isObjectId(appointmentId)) notFound();
  await requireAppointmentAccess(clinicId, "manage");
  const [appointment, options] = await Promise.all([getAppointment(clinicId, appointmentId), listActiveAppointmentOptions(clinicId)]);
  if (!appointment || (appointment.status !== "SCHEDULED" && appointment.status !== "CONFIRMED")) notFound();
  const start = localValues(appointment.startAt, appointment.timezone);
  const end = localValues(appointment.endAt, appointment.timezone);
  return <main className="mx-auto w-full max-w-5xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><Link href={`/clinic/${clinicId}/appointments/${appointmentId}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft className="size-4" /> Appointment details</Link><h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-950">Reschedule {appointment.appointmentNumber}</h1><p className="mt-2 text-sm text-slate-600">Times are interpreted in the clinic timezone: {appointment.timezone}</p><AppointmentForm clinicId={clinicId} appointmentId={appointmentId} patients={options.patients} doctors={options.doctors} initial={{ patientId: appointment.patient?.id ?? "", doctorId: appointment.doctor?.id ?? "", date: start.date, startTime: start.time, endTime: end.time, reason: appointment.reason, notes: appointment.notes }} /></main>;
}
