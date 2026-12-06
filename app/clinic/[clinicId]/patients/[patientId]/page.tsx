import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CalendarDays, ChevronLeft, Mail, MapPin, Pencil, Phone, UserRound } from "lucide-react";
import { PatientStatusControl } from "@/components/patient/patient-status-control";
import { AssignmentPanel } from "@/components/assignment/assignment-panel";
import { requireAssignmentAccess } from "@/lib/assignments/authorization";
import { listActiveDoctorsForAssignment, listPatientAssignments } from "@/lib/assignments/data";
import { requirePatientClinicPageAccess } from "@/lib/patients/authorization";
import { getPatient } from "@/lib/patients/data";
import { isObjectId } from "@/lib/utils/object-id";
import { requireClinicalAccess } from "@/lib/encounters/authorization";
import { listPatientEncounterHistory } from "@/lib/encounters/data";

export const metadata: Metadata = { title: "Patient profile" };
function formatDate(value?: Date) { return value ? new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(value) : "Not provided"; }
function calculateAge(value?: Date) {
  if (!value) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - value.getUTCFullYear();
  if (now.getUTCMonth() < value.getUTCMonth() || (now.getUTCMonth() === value.getUTCMonth() && now.getUTCDate() < value.getUTCDate())) age -= 1;
  return age;
}

export default async function PatientProfilePage({ params }: { params: Promise<{ clinicId: string; patientId: string }> }) {
  await connection();
  const { clinicId, patientId } = await params;
  if (!isObjectId(clinicId) || !isObjectId(patientId)) notFound();
  const { access } = await requirePatientClinicPageAccess(clinicId);
  const patient = await getPatient(clinicId, patientId);
  if (!patient) notFound();
  const clinicalAccess = access.role === "RECEPTIONIST" ? null : await requireClinicalAccess(clinicId, "read");
  const encounters = clinicalAccess ? await listPatientEncounterHistory(clinicId, patientId, clinicalAccess.doctorId) : null;
  const canManageAssignments = access.role === "OWNER" || access.role === "MANAGER";
  const assignmentAccess = await requireAssignmentAccess(clinicId, "read");
  const assignments = await listPatientAssignments(clinicId, patientId, assignmentAccess.doctorScopeId);
  const availableDoctors = canManageAssignments ? await listActiveDoctorsForAssignment(clinicId) : [];
  const age = calculateAge(patient.dateOfBirth);
  const address = patient.address;
  const emergency = patient.emergencyContact;
  const genderLabel: Record<string, string> = { FEMALE: "Female", MALE: "Male", NON_BINARY: "Non-binary", SELF_DESCRIBED: "Self-described", PREFER_NOT_TO_SAY: "Prefer not to say" };
  return (
    <main className="mx-auto w-full max-w-5xl min-w-0 px-4 py-6 sm:px-6 sm:py-8">
      <Link href={`/clinic/${clinicId}/patients`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft aria-hidden="true" className="size-4" /> Patient directory</Link>
      <header className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div className="min-w-0"><p className="font-mono text-sm font-semibold text-teal-800">{patient.patientNumber}</p><h1 className="mt-1 break-words text-3xl font-semibold tracking-tight text-slate-950">{patient.firstName} {patient.lastName}</h1><p className="mt-2 text-sm text-slate-600">Patient profile</p></div><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${patient.status === "ACTIVE" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{patient.status === "ACTIVE" ? "Active" : "Inactive"}</span><Link href={`/clinic/${clinicId}/patients/${patientId}/edit`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Pencil aria-hidden="true" className="size-4" /> Edit</Link><PatientStatusControl clinicId={clinicId} patientId={patientId} status={patient.status} /></div></header>
      <div className="mt-6 grid min-w-0 gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><UserRound aria-hidden="true" className="size-4 text-teal-700" /> Personal information</h2><dl className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2"><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Date of birth</dt><dd className="mt-1 break-words text-sm text-slate-800">{formatDate(patient.dateOfBirth)}{age !== null ? ` · ${age} years old` : ""}</dd></div><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Gender</dt><dd className="mt-1 text-sm text-slate-800">{patient.gender ? genderLabel[patient.gender] ?? patient.gender : "Not provided"}</dd></div><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Registered</dt><dd className="mt-1 text-sm text-slate-800">{formatDate(patient.createdAt)}</dd></div></dl></section>
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Contact information</h2><dl className="mt-5 space-y-4"><div><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500"><Phone aria-hidden="true" className="size-3.5" /> Phone</dt><dd className="mt-1 break-all text-sm text-slate-800">{patient.contactPhone}</dd></div><div><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500"><Mail aria-hidden="true" className="size-3.5" /> Email</dt><dd className="mt-1 break-all text-sm text-slate-800">{patient.email || "Not provided"}</dd></div></dl></section>
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><MapPin aria-hidden="true" className="size-4 text-teal-700" /> Address</h2><p className="mt-5 whitespace-pre-line break-words text-sm leading-6 text-slate-700">{address && Object.values(address).some(Boolean) ? [address.line1, address.line2, [address.city, address.region, address.postalCode].filter(Boolean).join(", "), address.country].filter(Boolean).join("\n") : "No address provided"}</p></section>
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Emergency contact</h2>{emergency && Object.values(emergency).some(Boolean) ? <dl className="mt-5 space-y-3">{emergency.name ? <div><dt className="text-xs uppercase tracking-wide text-slate-500">Name</dt><dd className="mt-1 text-sm text-slate-800">{emergency.name}</dd></div> : null}{emergency.relationship ? <div><dt className="text-xs uppercase tracking-wide text-slate-500">Relationship</dt><dd className="mt-1 text-sm text-slate-800">{emergency.relationship}</dd></div> : null}{emergency.phone ? <div><dt className="text-xs uppercase tracking-wide text-slate-500">Phone</dt><dd className="mt-1 break-all text-sm text-slate-800">{emergency.phone}</dd></div> : null}</dl> : <p className="mt-5 text-sm text-slate-500">No emergency contact provided</p>}</section>
        {clinicalAccess ? <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-semibold text-slate-900"><CalendarDays aria-hidden="true" className="size-4 text-teal-700" /> Clinical encounters</h2>{clinicalAccess.canWrite && patient.status === "ACTIVE" ? <Link href={`/clinic/${clinicId}/encounters/new?patientId=${patientId}`} className="text-sm font-semibold text-teal-800 hover:underline">New walk-in encounter</Link> : null}</div>{encounters?.items.length ? <ul className="mt-4 divide-y divide-slate-100">{encounters.items.map((encounter) => <li key={encounter.id}><Link href={`/clinic/${clinicId}/encounters/${encounter.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:text-teal-800"><span className="min-w-0"><span className="block font-mono text-xs font-semibold text-teal-800">{encounter.encounterNumber}</span><span className="mt-1 block break-words text-sm font-medium">{encounter.chiefComplaint}</span><span className="mt-1 block text-xs text-slate-500">{clinicalAccess.doctorId ? "Your encounter" : encounter.doctorName}</span></span><span className="shrink-0 text-xs text-slate-500">{new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(encounter.encounterDate))} · {encounter.status.replaceAll("_", " ")}</span></Link></li>)}</ul> : <p className="mt-3 text-sm text-slate-600">No encounters are recorded for this patient.</p>}</section> : null}
      </div>
      <div className="mt-5"><AssignmentPanel clinicId={clinicId} patientId={patientId} assignments={assignments ?? []} doctors={availableDoctors} canManage={canManageAssignments} patientActive={patient.status === "ACTIVE"} /></div>
    </main>
  );
}
