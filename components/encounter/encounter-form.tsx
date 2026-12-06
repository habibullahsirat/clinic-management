"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type PatientOption = { id: string; patientNumber: string; firstName: string; lastName: string };
type Props = { clinicId: string; patients: PatientOption[]; appointmentId?: string; patientId?: string; patientName?: string; encounterId?: string; initial?: Record<string, unknown> };

export function EncounterForm({ clinicId, patients, appointmentId, patientId, patientName, encounterId, initial }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [chiefComplaint, setChiefComplaint] = useState(String(initial?.chiefComplaint ?? ""));
  const [symptoms, setSymptoms] = useState(Array.isArray(initial?.symptoms) ? initial.symptoms.join("\n") : "");
  const [history, setHistory] = useState(String(initial?.medicalHistory ?? ""));
  const [exam, setExam] = useState(String(initial?.examinationFindings ?? ""));
  const [diagnoses, setDiagnoses] = useState(Array.isArray(initial?.diagnoses) ? initial.diagnoses.join("\n") : "");
  const [assessment, setAssessment] = useState(String(initial?.assessment ?? ""));
  const [plan, setPlan] = useState(String(initial?.treatmentPlan ?? ""));
  const [notes, setNotes] = useState(String(initial?.clinicalNotes ?? ""));
  const isInProgress = initial?.status === "IN_PROGRESS";
  const initialVitals = (initial?.vitalSigns ?? {}) as Record<string, unknown>;

  async function submit(event: React.FormEvent<HTMLFormElement>, status: "DRAFT" | "IN_PROGRESS") {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const vitalSigns = Object.fromEntries(["systolicBloodPressure", "diastolicBloodPressure", "heartRateBpm", "temperatureCelsius", "respiratoryRatePerMinute", "oxygenSaturationPercent", "heightCentimeters", "weightKilograms"].flatMap((key) => {
      const value = form.get(key);
      return typeof value === "string" && value.trim() ? [[key, value.trim()]] : [];
    }));
    const body = {
      ...(encounterId ? {} : appointmentId ? { appointmentId } : { patientId: String(form.get("patientId") ?? patientId ?? "") }),
      chiefComplaint, symptoms: symptoms.split(/\r?\n/), medicalHistory: history, examinationFindings: exam,
      vitalSigns, diagnoses: diagnoses.split(/\r?\n/), assessment, treatmentPlan: plan, clinicalNotes: notes,
      ...(encounterId ? { status } : {}),
    };
    setBusy(true);
    try {
      const response = await fetch(encounterId ? `/api/clinic/${clinicId}/encounters/${encounterId}` : `/api/clinic/${clinicId}/encounters`, {
        method: encounterId ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json() as { error?: string; encounterId?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save the encounter.");
      toast.success(encounterId ? "Encounter saved." : "Encounter created.");
      router.push(`/clinic/${clinicId}/encounters/${result.encounterId ?? encounterId}`);
      router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save the encounter."); }
    finally { setBusy(false); }
  }

  const fieldClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus-visible:border-teal-700 focus-visible:ring-2 focus-visible:ring-teal-700/20";
  const textArea = (label: string, value: string, setter: (value: string) => void, required = false) => <label className="block text-sm font-medium text-slate-700">{label}{required ? " *" : ""}<textarea className={fieldClass} rows={3} value={value} onChange={(event) => setter(event.target.value)} required={required} maxLength={label === "Clinical notes" ? 8000 : 5000} /></label>;
  const vitalFields = [["systolicBloodPressure", "Systolic BP", "40", "300"], ["diastolicBloodPressure", "Diastolic BP", "20", "200"], ["heartRateBpm", "Heart rate (bpm)", "20", "300"], ["temperatureCelsius", "Temperature (°C)", "25", "45"], ["respiratoryRatePerMinute", "Respiratory rate", "4", "80"], ["oxygenSaturationPercent", "Oxygen saturation (%)", "50", "100"], ["heightCentimeters", "Height (cm)", "20", "250"], ["weightKilograms", "Weight (kg)", "0.2", "500"]] as const;

  return <form onSubmit={(event) => void submit(event, "IN_PROGRESS")} className="space-y-6">
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Encounter context</h2>{appointmentId ? <p className="mt-2 text-sm text-slate-700">Appointment-linked patient: {patientName}</p> : encounterId ? <p className="mt-2 text-sm text-slate-700">Patient: {patientName}</p> : <label className="mt-4 block text-sm font-medium text-slate-700">Active patient<select name="patientId" required defaultValue={patientId ?? ""} className={fieldClass}><option value="" disabled>Select a patient</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.patientNumber} · {patient.firstName} {patient.lastName}</option>)}</select></label>}<p className="mt-2 text-xs text-slate-500">The signed-in doctor and clinic are resolved securely by MediFlow.</p></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Clinical notes</h2><div className="mt-4 grid gap-4">{textArea("Chief complaint", chiefComplaint, setChiefComplaint, true)}{textArea("Symptoms (one per line)", symptoms, setSymptoms)}{textArea("Relevant history", history, setHistory)}</div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Vital signs</h2><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{vitalFields.map(([name, label, min, max]) => <label key={name} className="text-sm font-medium text-slate-700">{label}<input className={fieldClass} name={name} type="number" min={min} max={max} step="any" defaultValue={String(initialVitals[name] ?? "")} /></label>)}</div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Examination and assessment</h2><div className="mt-4 grid gap-4">{textArea("Examination findings", exam, setExam)}{textArea("Diagnoses (one per line)", diagnoses, setDiagnoses)}{textArea("Assessment", assessment, setAssessment)}{textArea("Treatment plan", plan, setPlan)}{textArea("Clinical notes", notes, setNotes)}</div></section>
    <div className="flex flex-wrap justify-end gap-3">{!isInProgress ? <button type="button" disabled={busy} onClick={(event) => { const form = event.currentTarget.form; if (form) void submit({ preventDefault: () => {}, currentTarget: form } as React.FormEvent<HTMLFormElement>, "DRAFT"); }} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">{busy ? "Saving…" : "Save draft"}</button> : null}<button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50">{busy ? "Saving…" : encounterId ? "Save changes" : "Save in progress"}</button></div>
  </form>;
}
