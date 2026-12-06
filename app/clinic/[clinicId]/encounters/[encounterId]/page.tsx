import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft, Pencil } from "lucide-react";
import { EncounterFinalizeButton } from "@/components/encounter/encounter-finalize-button";
import { requireClinicalPageAccess } from "@/lib/encounters/authorization";
import { getEncounter } from "@/lib/encounters/data";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Encounter details" };
export default async function EncounterDetailPage({ params }: { params: Promise<{ clinicId: string; encounterId: string }> }) {
  await connection(); const { clinicId, encounterId } = await params;
  if (!isObjectId(clinicId) || !isObjectId(encounterId)) notFound();
  const access = await requireClinicalPageAccess(clinicId, "read");
  const encounter = await getEncounter(clinicId, encounterId, access.doctorId);
  if (!encounter) notFound();
  const canEdit = access.canWrite && encounter.status !== "FINALIZED";
  const date = new Intl.DateTimeFormat("en", { dateStyle: "long", timeStyle: "short" }).format(new Date(encounter.encounterDate));
  const section = (title: string, content: React.ReactNode) => <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">{title}</h2><div className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{content || <span className="text-slate-400">Not recorded</span>}</div></section>;
  const vitals = Object.entries(encounter.vitalSigns as Record<string, number>).filter(([, value]) => typeof value === "number").map(([key, value]) => `${key.replace(/([A-Z])/g, " $1")}: ${value}`).join(" · ");
  return <main className="mx-auto w-full max-w-5xl min-w-0 px-4 py-7 sm:px-6"><Link href={`/clinic/${clinicId}/encounters`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft className="size-4"/> Encounters</Link><header className="mt-5 flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><p className="font-mono text-sm font-semibold text-teal-800">{encounter.encounterNumber}</p><h1 className="mt-1 break-words text-3xl font-semibold tracking-tight text-slate-950">{encounter.chiefComplaint}</h1><p className="mt-2 break-words text-sm text-slate-600">{encounter.patient?.patientNumber} · {encounter.patient?.name} · {date}</p><p className="mt-1 text-sm text-slate-600">Treating doctor: {encounter.doctor?.name} {encounter.doctor?.specialization ? `· ${encounter.doctor.specialization}` : ""}</p></div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">{encounter.status.replaceAll("_", " ")}</span>{canEdit ? <Link href={`/clinic/${clinicId}/encounters/${encounterId}/edit`} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700"><Pencil className="size-4"/> Edit</Link> : null}{access.canWrite && encounter.status === "IN_PROGRESS" ? <EncounterFinalizeButton clinicId={clinicId} encounterId={encounterId}/> : null}</div></header>
    <div className="mt-6 grid min-w-0 gap-4 md:grid-cols-2">{section("Symptoms", encounter.symptoms.join("\n"))}{section("Relevant history", encounter.medicalHistory)}{section("Vital signs", vitals)}{section("Examination findings", encounter.examinationFindings)}{section("Diagnoses", encounter.diagnoses.join("\n"))}{section("Assessment", encounter.assessment)}{section("Treatment plan", encounter.treatmentPlan)}{section("Clinical notes", encounter.clinicalNotes)}</div>{encounter.status === "FINALIZED" ? <p className="mt-4 text-xs text-slate-500">Finalized records are locked against editing. This phase does not include amendments.</p> : null}</main>;
}
