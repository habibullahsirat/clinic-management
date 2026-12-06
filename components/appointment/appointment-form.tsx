"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";

type PatientOption = { id: string; label: string };
type DoctorOption = { id: string; label: string; specialization: string };
type InitialAppointment = { patientId: string; doctorId: string; date: string; startTime: string; endTime: string; reason: string; notes: string };

export function AppointmentForm({ clinicId, patients, doctors, initial, appointmentId }: { clinicId: string; patients: PatientOption[]; doctors: DoctorOption[]; initial?: InitialAppointment; appointmentId?: string }) {
  const [patientOptions, setPatientOptions] = useState(patients);
  const [doctorOptions, setDoctorOptions] = useState(doctors);
  const [patientSearch, setPatientSearch] = useState("");
  const [doctorSearch, setDoctorSearch] = useState("");
  const [patientId, setPatientId] = useState(initial?.patientId ?? "");
  const [doctorId, setDoctorId] = useState(initial?.doctorId ?? "");
  const [assignedDoctorIds, setAssignedDoctorIds] = useState<string[]>([]);
  const [assignmentError, setAssignmentError] = useState("");
  const [date, setDate] = useState(initial?.date ?? "");
  const [startTime, setStartTime] = useState(initial?.startTime ?? "09:00");
  const [endTime, setEndTime] = useState(initial?.endTime ?? "09:30");
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (patientSearch.trim().length < 1) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetch(`/api/clinic/${clinicId}/patients?status=active&q=${encodeURIComponent(patientSearch.trim())}`, { credentials: "same-origin", signal: controller.signal })
        .then(async (response) => {
          const result = await response.json() as { items?: Array<{ id: string; patientNumber: string; firstName: string; lastName: string }>; error?: string };
          if (!response.ok) throw new Error(result.error ?? "Could not search patients.");
          setPatientOptions((current) => [...new Map([...current, ...(result.items ?? []).map((item) => ({ id: item.id, label: `${item.patientNumber} · ${item.firstName} ${item.lastName}` }))].map((item) => [item.id, item])).values()]);
        })
        .catch((error: unknown) => { if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : "Could not search patients."); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [clinicId, patientSearch]);

  useEffect(() => {
    if (doctorSearch.trim().length < 1) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetch(`/api/clinic/${clinicId}/doctors?status=active&q=${encodeURIComponent(doctorSearch.trim())}`, { credentials: "same-origin", signal: controller.signal })
        .then(async (response) => {
          const result = await response.json() as { items?: Array<{ id: string; doctorNumber: string; firstName: string; lastName: string; specialization: string }>; error?: string };
          if (!response.ok) throw new Error(result.error ?? "Could not search doctors.");
          setDoctorOptions((current) => [...new Map([...current, ...(result.items ?? []).map((item) => ({ id: item.id, label: `${item.doctorNumber} · ${item.firstName} ${item.lastName}`, specialization: item.specialization }))].map((item) => [item.id, item])).values()]);
        })
        .catch((error: unknown) => { if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : "Could not search doctors."); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [clinicId, doctorSearch]);

  useEffect(() => {
    if (!patientId) { setAssignedDoctorIds([]); return; }
    const controller = new AbortController();
    setAssignmentError("");
    void fetch(`/api/clinic/${clinicId}/patients/${patientId}/assignments`, { credentials: "same-origin", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { assignments?: Array<{ doctorId: string; status: string }>; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load the patient's assigned doctors.");
        setAssignedDoctorIds((result.assignments ?? []).filter((assignment) => assignment.status === "ACTIVE").map((assignment) => assignment.doctorId));
      })
      .catch((error: unknown) => { if (!controller.signal.aborted) setAssignmentError(error instanceof Error ? error.message : "Could not load assigned doctors."); });
    return () => controller.abort();
  }, [clinicId, patientId]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    try {
      const payload = { action: "RESCHEDULE", patientId, doctorId, date, startTime, endTime, reason, notes };
      const response = await fetch(appointmentId ? `/api/clinic/${clinicId}/appointments/${appointmentId}` : `/api/clinic/${clinicId}/appointments`, {
        method: appointmentId ? "PATCH" : "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify(appointmentId ? payload : { patientId, doctorId, date, startTime, endTime, reason, notes }),
      });
      const result = await response.json() as { appointmentId?: string; error?: string };
      if (!response.ok) { toast.error(result.error ?? "Unable to save appointment."); return; }
      toast.success(appointmentId ? "Appointment rescheduled." : "Appointment scheduled.");
      router.push(`/clinic/${clinicId}/appointments/${appointmentId ?? result.appointmentId}`);
      router.refresh();
    } catch { toast.error("Unable to save appointment."); }
    finally { setBusy(false); }
  }

  const validDoctors = doctorOptions.filter((doctor) => assignedDoctorIds.includes(doctor.id));
  return <form onSubmit={submit} className="mt-6 max-w-3xl space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
    <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium text-slate-700">Find patient<input value={patientSearch} onChange={(event) => setPatientSearch(event.target.value)} placeholder="Search active patients" className="mt-1.5 min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm" /><select required value={patientId} onChange={(event) => { setPatientId(event.target.value); setDoctorId(""); }} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3"><option value="">Choose a patient</option>{patientOptions.map((patient) => <option key={patient.id} value={patient.id}>{patient.label}</option>)}</select></label>
      <label className="text-sm font-medium text-slate-700">Find assigned doctor<input value={doctorSearch} onChange={(event) => setDoctorSearch(event.target.value)} placeholder="Search active doctors" disabled={!patientId} className="mt-1.5 min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm disabled:bg-slate-100" /><select required value={doctorId} onChange={(event) => setDoctorId(event.target.value)} disabled={!patientId || Boolean(assignmentError)} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 disabled:bg-slate-100"><option value="">Choose an assigned doctor</option>{validDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.label} · {doctor.specialization}</option>)}</select>{assignmentError ? <span className="mt-1 block text-xs text-rose-700">{assignmentError}</span> : patientId && assignedDoctorIds.length === 0 ? <span className="mt-1 block text-xs text-slate-500">This patient has no active doctor assignment.</span> : null}</label>
      <label className="text-sm font-medium text-slate-700">Clinic date<input required type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 px-3" /></label>
      <div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium text-slate-700">Start time<input required type="time" step="300" value={startTime} onChange={(event) => setStartTime(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 px-3" /></label><label className="text-sm font-medium text-slate-700">End time<input required type="time" step="300" value={endTime} onChange={(event) => setEndTime(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 px-3" /></label></div>
    </div>
    <label className="block text-sm font-medium text-slate-700">Reason (optional)<input maxLength={160} value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 px-3" /></label>
    <label className="block text-sm font-medium text-slate-700">Scheduling notes (optional)<textarea maxLength={3000} rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2" /></label>
    <p className="text-xs text-slate-500">Times are interpreted in the clinic timezone. Appointments use five-minute boundaries.</p>
    <button type="submit" disabled={busy || !patientId || !doctorId || !date || Boolean(assignmentError)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-800 px-5 text-sm font-semibold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle className="size-4 animate-spin" /> : null}{appointmentId ? "Save reschedule" : "Schedule appointment"}</button>
  </form>;
}
