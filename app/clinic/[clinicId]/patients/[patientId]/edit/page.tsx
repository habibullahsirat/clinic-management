import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { PatientForm, type PatientFormValues } from "@/components/patient/patient-form";
import { requirePatientClinicPageAccess } from "@/lib/patients/authorization";
import { getPatient } from "@/lib/patients/data";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Edit patient" };
export default async function EditPatientPage({ params }: { params: Promise<{ clinicId: string; patientId: string }> }) {
  await connection();
  const { clinicId, patientId } = await params;
  if (!isObjectId(clinicId) || !isObjectId(patientId)) notFound();
  await requirePatientClinicPageAccess(clinicId);
  const patient = await getPatient(clinicId, patientId);
  if (!patient) notFound();
  const initial: PatientFormValues = {
    firstName: patient.firstName, lastName: patient.lastName, contactPhone: patient.contactPhone,
    email: patient.email ?? "", dateOfBirth: patient.dateOfBirth?.toISOString().slice(0, 10) ?? "",
    gender: patient.gender ?? "", address: patient.address ?? {}, emergencyContact: patient.emergencyContact ?? {},
  };
  return <main className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><Link href={`/clinic/${clinicId}/patients/${patientId}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft aria-hidden="true" className="size-4" /> Patient profile</Link><header className="mt-5"><p className="font-mono text-sm font-semibold text-teal-800">{patient.patientNumber}</p><h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Edit patient</h1><p className="mt-2 text-sm leading-6 text-slate-600">Update contact and registration information.</p></header><div className="mt-6"><PatientForm clinicId={clinicId} patientId={patientId} initial={initial} /></div></main>;
}
