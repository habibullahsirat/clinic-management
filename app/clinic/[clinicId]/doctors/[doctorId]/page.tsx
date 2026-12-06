import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BadgeCheck, BriefcaseMedical, ChevronLeft, Mail, Pencil, Phone, Stethoscope } from "lucide-react";
import { DoctorStatusControl } from "@/components/doctor/doctor-status-control";
import { AssignmentPanel } from "@/components/assignment/assignment-panel";
import { requireAssignmentAccess } from "@/lib/assignments/authorization";
import { listDoctorAssignments } from "@/lib/assignments/data";
import { AvailabilityEditor } from "@/components/appointment/availability-editor";
import { getDoctorAvailability } from "@/lib/appointments/data";
import { requireDoctorClinicPageAccess } from "@/lib/doctors/authorization";
import { getDoctor } from "@/lib/doctors/data";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Doctor profile" };
function formatDate(value: string) { return value ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(value)) : "Not available"; }

export default async function DoctorProfilePage({ params }: { params: Promise<{ clinicId: string; doctorId: string }> }) {
  await connection();
  const { clinicId, doctorId } = await params;
  if (!isObjectId(clinicId) || !isObjectId(doctorId)) notFound();
  const { access } = await requireDoctorClinicPageAccess(clinicId, "read");
  const assignmentAccess = await requireAssignmentAccess(clinicId, "read");
  const doctor = await getDoctor(clinicId, doctorId);
  if (!doctor) notFound();
  const assignments = await listDoctorAssignments(clinicId, doctorId, assignmentAccess.doctorScopeId);
  if (assignments === null) notFound();
  const canManage = access.role === "OWNER" || access.role === "MANAGER";
  const availability = canManage ? await getDoctorAvailability(clinicId, doctorId) : null;
  return <main className="mx-auto w-full max-w-5xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><Link href={`/clinic/${clinicId}/doctors`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft aria-hidden="true" className="size-4" /> Doctor directory</Link>
    <header className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div className="min-w-0"><p className="font-mono text-sm font-semibold text-teal-800">{doctor.doctorNumber}</p><h1 className="mt-1 break-words text-3xl font-semibold tracking-tight text-slate-950">Dr. {doctor.firstName} {doctor.lastName}</h1><p className="mt-2 text-sm text-slate-600">{doctor.specialization}</p></div><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${doctor.status === "ACTIVE" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{doctor.status === "ACTIVE" ? "Active" : "Inactive"}</span>{canManage ? <><Link href={`/clinic/${clinicId}/doctors/${doctorId}/edit`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Pencil aria-hidden="true" className="size-4" /> Edit</Link><DoctorStatusControl clinicId={clinicId} doctorId={doctorId} status={doctor.status} /></> : null}</div></header>
    <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-2">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><Stethoscope aria-hidden="true" className="size-4 text-teal-700" /> Professional information</h2><dl className="mt-5 space-y-4"><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Specialization</dt><dd className="mt-1 break-words text-sm text-slate-800">{doctor.specialization}</dd></div><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Qualifications</dt><dd className="mt-1 text-sm text-slate-800">{doctor.qualifications.length ? <ul className="list-inside list-disc space-y-1">{doctor.qualifications.map((qualification) => <li key={qualification}>{qualification}</li>)}</ul> : "Not provided"}</dd></div>{doctor.licenseNumber ? <div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">License number</dt><dd className="mt-1 break-all text-sm text-slate-800">{doctor.licenseNumber}</dd></div> : null}<div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Experience</dt><dd className="mt-1 text-sm text-slate-800">{doctor.experienceYears} years</dd></div>{doctor.professionalBio ? <div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Professional biography</dt><dd className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-slate-700">{doctor.professionalBio}</dd></div> : null}</dl></section>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Contact information</h2><dl className="mt-5 space-y-4"><div><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500"><Mail aria-hidden="true" className="size-3.5" /> Email</dt><dd className="mt-1 break-all text-sm text-slate-800">{doctor.email}</dd></div><div><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500"><Phone aria-hidden="true" className="size-3.5" /> Phone</dt><dd className="mt-1 break-all text-sm text-slate-800">{doctor.phone}</dd></div></dl></section>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><BadgeCheck aria-hidden="true" className="size-4 text-teal-700" /> Account association</h2>{doctor.linkedUser ? <div className="mt-5"><p className="text-sm text-slate-800">Existing User linked</p><p className="mt-1 text-xs text-slate-500">{doctor.linkedUser.active ? "Active clinic doctor membership" : "No active clinic doctor membership"}</p></div> : <p className="mt-5 text-sm text-slate-500">No User account is linked. Doctor records do not create or grant account access.</p>}</section>
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><BriefcaseMedical aria-hidden="true" className="size-4 text-teal-700" /> Record details</h2><dl className="mt-5"><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Registered</dt><dd className="mt-1 text-sm text-slate-800">{formatDate(doctor.createdAt)}</dd></dl></section>
    </div>
    <div className="mt-5"><AssignmentPanel clinicId={clinicId} assignments={assignments} canManage={false} /></div>
    {canManage ? <AvailabilityEditor clinicId={clinicId} doctorId={doctorId} initialHours={availability?.weeklyHours.map((item) => ({ dayOfWeek: item.dayOfWeek, startTime: item.startTime, endTime: item.endTime })) ?? []} initialDaysOff={availability?.unavailableDays.map((item) => ({ date: item.date, reason: item.reason })) ?? []} /> : null}
  </main>;
}
