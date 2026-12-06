import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { AppointmentForm } from "@/components/appointment/appointment-form";
import { requireAppointmentAccess } from "@/lib/appointments/authorization";
import { getClinicTimezone, listActiveAppointmentOptions } from "@/lib/appointments/data";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Schedule appointment" };
function todayInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export default async function NewAppointmentPage({ params }: { params: Promise<{ clinicId: string }> }) {
  await connection();
  const { clinicId } = await params;
  if (!isObjectId(clinicId)) notFound();
  await requireAppointmentAccess(clinicId, "manage");
  const [clinic, options] = await Promise.all([getClinicTimezone(clinicId), listActiveAppointmentOptions(clinicId)]);
  if (!clinic) notFound();
  return <main className="mx-auto w-full max-w-5xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><Link href={`/clinic/${clinicId}/appointments`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft className="size-4" /> Appointments</Link><h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-950">Schedule appointment</h1><p className="mt-2 text-sm text-slate-600">Schedule using clinic time: {clinic.timezone}</p><AppointmentForm clinicId={clinicId} patients={options.patients} doctors={options.doctors} initial={{ patientId: "", doctorId: "", date: todayInTimezone(clinic.timezone), startTime: "09:00", endTime: "09:30", reason: "", notes: "" }} /></main>;
}
