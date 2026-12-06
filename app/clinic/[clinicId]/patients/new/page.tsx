import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { PatientForm } from "@/components/patient/patient-form";
import { requirePatientClinicPageAccess } from "@/lib/patients/authorization";
import { isObjectId } from "@/lib/utils/object-id";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Register patient" };
export default async function NewPatientPage({ params }: { params: Promise<{ clinicId: string }> }) {
  await connection();
  const { clinicId } = await params;
  if (!isObjectId(clinicId)) notFound();
  await requirePatientClinicPageAccess(clinicId);
  return <main className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><Link href={`/clinic/${clinicId}/patients`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft aria-hidden="true" className="size-4" /> Patient directory</Link><header className="mt-5"><p className="text-sm font-semibold text-teal-800">Patient management</p><h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Register patient</h1><p className="mt-2 text-sm leading-6 text-slate-600">Add patient contact information to this clinic&apos;s secure directory.</p></header><div className="mt-6"><PatientForm clinicId={clinicId} /></div></main>;
}
