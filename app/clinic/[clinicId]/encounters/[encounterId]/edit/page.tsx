import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EncounterForm } from "@/components/encounter/encounter-form";
import { requireClinicalPageAccess } from "@/lib/encounters/authorization";
import { getEncounter } from "@/lib/encounters/data";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Edit clinical encounter" };
export default async function EditEncounterPage({ params }: { params: Promise<{ clinicId: string; encounterId: string }> }) {
  await connection(); const { clinicId, encounterId } = await params;
  if (!isObjectId(clinicId) || !isObjectId(encounterId)) notFound();
  const access = await requireClinicalPageAccess(clinicId, "write");
  if (!access.doctorId) notFound();
  const encounter = await getEncounter(clinicId, encounterId, access.doctorId);
  if (!encounter || encounter.status === "FINALIZED") notFound();
  return <main className="mx-auto w-full max-w-4xl min-w-0 px-4 py-7 sm:px-6"><Link href={`/clinic/${clinicId}/encounters/${encounterId}`} className="text-sm font-medium text-teal-800 hover:underline">← Encounter details</Link><h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">Edit encounter</h1><div className="mt-6"><EncounterForm clinicId={clinicId} patients={[]} encounterId={encounterId} patientId={encounter.patient?.id} patientName={encounter.patient?.name} initial={encounter as unknown as Record<string, unknown>}/></div></main>;
}
