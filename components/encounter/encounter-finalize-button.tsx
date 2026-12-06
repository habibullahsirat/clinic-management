"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export function EncounterFinalizeButton({ clinicId, encounterId }: { clinicId: string; encounterId: string }) {
  const router = useRouter(); const [busy, setBusy] = useState(false);
  async function finalize() {
    if (!window.confirm("Finalize this encounter? Finalized records cannot be edited.")) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/clinic/${clinicId}/encounters/${encounterId}/finalize`, { method: "POST" });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Could not finalize the encounter.");
      toast.success("Encounter finalized."); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not finalize the encounter."); }
    finally { setBusy(false); }
  }
  return <button type="button" onClick={() => void finalize()} disabled={busy} className="min-h-10 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50">{busy ? "Finalizing…" : "Finalize encounter"}</button>;
}
