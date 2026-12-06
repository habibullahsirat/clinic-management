"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, UserRoundPlus, UserRoundX } from "lucide-react";
import { toast } from "sonner";

type Assignment = {
  id: string; status: "ACTIVE" | "INACTIVE"; assignedAt: string; deactivatedAt: string | null;
  doctorId?: string; doctorNumber?: string; doctorName?: string; specialization?: string;
  patientNumber?: string; patientName?: string;
};
type DoctorOption = { id: string; doctorNumber: string; name: string; specialization: string };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}

export function AssignmentPanel({
  clinicId, patientId, assignments, doctors = [], canManage, patientActive = true,
}: {
  clinicId: string; patientId?: string; assignments: Assignment[]; doctors?: DoctorOption[]; canManage: boolean; patientActive?: boolean;
}) {
  const [doctorId, setDoctorId] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function assign() {
    if (!patientId || !doctorId) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/clinic/${clinicId}/patients/${patientId}/assignments`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ doctorId }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) { toast.error(result.error ?? "Unable to assign this doctor."); return; }
      toast.success("Doctor assigned to patient."); setDoctorId(""); router.refresh();
    } catch { toast.error("Unable to create the assignment."); }
    finally { setBusy(false); }
  }

  async function deactivate(assignmentId: string) {
    if (!window.confirm("Deactivate this assignment? Its history will be preserved.")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/clinic/${clinicId}/assignments/${assignmentId}`, {
        method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "INACTIVE" }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) { toast.error(result.error ?? "Unable to deactivate assignment."); return; }
      toast.success("Assignment deactivated."); router.refresh();
    } catch { toast.error("Unable to update the assignment."); }
    finally { setBusy(false); }
  }

  return <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-900">{patientId ? "Assigned doctors" : "Assigned patients"}</h2><p className="mt-1 text-sm text-slate-500">Current and previous assignments.</p></div></div>
    {canManage && patientId && patientActive ? <div className="mt-4 flex min-w-0 flex-col gap-2 sm:flex-row">
      <label className="sr-only" htmlFor="assignment-doctor">Select an active doctor</label>
      <select id="assignment-doctor" value={doctorId} onChange={(event) => setDoctorId(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
        <option value="">Select an active doctor</option>
        {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.doctorNumber} · {doctor.name} · {doctor.specialization}</option>)}
      </select>
      <button type="button" onClick={assign} disabled={!doctorId || busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50">
        {busy ? <LoaderCircle className="size-4 animate-spin" /> : <UserRoundPlus className="size-4" />} Assign doctor
      </button>
    </div> : null}
    {canManage && patientId && patientActive && doctors.length === 0 ? <p className="mt-3 text-sm text-slate-500">There are no active doctors available to assign.</p> : null}
    {assignments.length ? <ul className="mt-4 divide-y divide-slate-100">{assignments.map((assignment) => <li key={assignment.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0"><p className="break-words text-sm font-semibold text-slate-900">{patientId ? `${assignment.doctorNumber} · ${assignment.doctorName}` : `${assignment.patientNumber} · ${assignment.patientName}`}</p>{patientId && assignment.specialization ? <p className="mt-1 text-sm text-slate-600">{assignment.specialization}</p> : null}<p className="mt-1 text-xs text-slate-500">Assigned {formatDate(assignment.assignedAt)}{assignment.deactivatedAt ? ` · Deactivated ${formatDate(assignment.deactivatedAt)}` : ""}</p></div>
      <div className="flex shrink-0 items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${assignment.status === "ACTIVE" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{assignment.status === "ACTIVE" ? "Active" : "Previous"}</span>{canManage && patientId && assignment.status === "ACTIVE" ? <button type="button" disabled={busy} onClick={() => void deactivate(assignment.id)} aria-label="Deactivate assignment" className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"><UserRoundX className="size-4" /></button> : null}</div>
    </li>)}</ul> : <p className="mt-5 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600">No assignment history yet.</p>}
  </section>;
}
