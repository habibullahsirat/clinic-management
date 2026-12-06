"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, UserRoundCheck, UserRoundX } from "lucide-react";
import { toast } from "sonner";

export function PatientStatusControl({ clinicId, patientId, status }: { clinicId: string; patientId: string; status: "ACTIVE" | "INACTIVE" }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const next = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  async function update() {
    if (status === "ACTIVE" && !window.confirm("Deactivate this patient? Their record will remain available for reference.")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/clinic/${clinicId}/patients/${patientId}`, { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: next }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) { toast.error(result.error ?? "Unable to update patient status."); return; }
      toast.success(next === "ACTIVE" ? "Patient activated." : "Patient deactivated.");
      router.refresh();
    } catch { toast.error("Unable to update patient status."); }
    finally { setBusy(false); }
  }
  return <button type="button" onClick={update} disabled={busy} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{busy ? <LoaderCircle className="size-4 animate-spin" /> : status === "ACTIVE" ? <UserRoundX className="size-4" /> : <UserRoundCheck className="size-4" />}{status === "ACTIVE" ? "Deactivate" : "Activate"}</button>;
}
