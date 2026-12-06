"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";

type Status = "SCHEDULED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
export function AppointmentActions({ clinicId, appointmentId, status, canManage }: { clinicId: string; appointmentId: string; status: Status; canManage: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const options: Array<{ status: Status; label: string }> = status === "SCHEDULED"
    ? [{ status: "CONFIRMED", label: "Confirm" }, { status: "COMPLETED", label: "Mark completed" }, { status: "NO_SHOW", label: "Mark no-show" }, { status: "CANCELLED", label: "Cancel" }]
    : status === "CONFIRMED" ? [{ status: "COMPLETED", label: "Mark completed" }, { status: "NO_SHOW", label: "Mark no-show" }, { status: "CANCELLED", label: "Cancel" }] : [];
  async function change(nextStatus: Status) {
    let cancellationReason: string | undefined;
    if (nextStatus === "CANCELLED") {
      if (!window.confirm("Cancel this appointment? It will remain in appointment history.")) return;
      cancellationReason = window.prompt("Optional cancellation reason:")?.trim() || undefined;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/clinic/${clinicId}/appointments/${appointmentId}`, { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "STATUS", status: nextStatus, ...(cancellationReason ? { cancellationReason } : {}) }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { toast.error(result.error ?? "Unable to update appointment."); return; }
      toast.success(`Appointment ${nextStatus === "NO_SHOW" ? "marked no-show" : nextStatus.toLowerCase()}.`); router.refresh();
    } catch { toast.error("Unable to update appointment."); }
    finally { setBusy(false); }
  }
  if (!canManage) return null;
  return <div className="flex flex-wrap gap-2">{status === "SCHEDULED" || status === "CONFIRMED" ? <Link href={`/clinic/${clinicId}/appointments/${appointmentId}/edit`} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Reschedule</Link> : null}{options.map((item) => <button key={item.status} type="button" disabled={busy} onClick={() => void change(item.status)} className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold disabled:opacity-50 ${item.status === "CANCELLED" ? "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50" : "bg-teal-800 text-white hover:bg-teal-900"}`}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : null}{item.label}</button>)}</div>;
}
