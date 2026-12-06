import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EncounterForm } from "@/components/encounter/encounter-form";
import { requireClinicalPageAccess } from "@/lib/encounters/authorization";
import { getEligibleAppointmentEncounterContext } from "@/lib/encounters/data";
import { PatientModel } from "@/lib/models/Patient";
import { connectToDatabase } from "@/lib/mongodb";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "New clinical encounter" };
export default async function NewEncounterPage({ params, searchParams }: { params: Promise<{ clinicId: string }>; searchParams: Promise<{ appointmentId?: string; patientId?: string }> }) {
  await connection(); const { clinicId } = await params; const query = await searchParams;
  if (!isObjectId(clinicId)) notFound();
  const access = await requireClinicalPageAccess(clinicId, "write");
  if (!access.doctorId) notFound();
  let context: Awaited<ReturnType<typeof getEligibleAppointmentEncounterContext>> = null;
  let preselectedPatient: { id: string; patientNumber: string; firstName: string; lastName: string } | null = null;
  if (query.appointmentId) {
    if (!isObjectId(query.appointmentId)) notFound();
    context = await getEligibleAppointmentEncounterContext(clinicId, query.appointmentId, access.doctorId);
    if (!context || context.alreadyHasEncounter) notFound();
  } else if (query.patientId) {
    if (!isObjectId(query.patientId)) notFound();
    await connectToDatabase();
    const patient = await PatientModel.findOne({ _id: query.patientId, clinic: clinicId, status: "ACTIVE" }).select("_id patientNumber firstName lastName").lean();
    if (!patient) notFound();
    preselectedPatient = { id: patient._id.toString(), patientNumber: patient.patientNumber, firstName: patient.firstName, lastName: patient.lastName };
  }
  await connectToDatabase();
  const rows = context || preselectedPatient ? [] : await PatientModel.find({ clinic: clinicId, status: "ACTIVE" }).select("_id patientNumber firstName lastName").sort({ lastName: 1, firstName: 1 }).limit(500).lean();
  const patients = rows.map((patient) => ({ id: patient._id.toString(), patientNumber: patient.patientNumber, firstName: patient.firstName, lastName: patient.lastName }));
  if (preselectedPatient) patients.unshift(preselectedPatient);
  const patientName = context?.patientName ?? (preselectedPatient ? `${preselectedPatient.patientNumber} · ${preselectedPatient.firstName} ${preselectedPatient.lastName}` : undefined);
  return <main className="mx-auto w-full max-w-4xl min-w-0 px-4 py-7 sm:px-6"><Link href={`/clinic/${clinicId}/encounters`} className="text-sm font-medium text-teal-800 hover:underline">← Encounters</Link><h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">New encounter</h1><p className="mt-2 text-sm text-slate-600">Clinical details are visible only to authorized clinic roles and the treating doctor.</p><div className="mt-6"><EncounterForm clinicId={clinicId} patients={patients} appointmentId={context?.appointmentId} patientId={context?.patientId ?? preselectedPatient?.id} patientName={patientName}/></div></main>;
}
