"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, PauseCircle, PlayCircle, X } from "lucide-react";
import { toast } from "sonner";

export function ClinicStatusControl({ clinicId, isActive }: { clinicId: string; isActive: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function updateStatus() {
    setPending(true);
    try {
      const response = await fetch(`/api/admin/clinics/${clinicId}`, {
        method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : "Clinic status could not be updated.";
        toast.error(message);
        return;
      }
      dialogRef.current?.close();
      toast.success(isActive ? "Clinic deactivated. Its data remains preserved." : "Clinic activated.");
      router.refresh();
    } catch {
      toast.error("Clinic status could not be updated. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => dialogRef.current?.showModal()} className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${isActive ? "border-rose-200 bg-white text-rose-800 hover:bg-rose-50 focus-visible:outline-rose-700" : "border-teal-200 bg-teal-800 text-white hover:bg-teal-900 focus-visible:outline-teal-700"}`}>
        {isActive ? <PauseCircle aria-hidden="true" className="size-4" /> : <PlayCircle aria-hidden="true" className="size-4" />}{isActive ? "Deactivate clinic" : "Activate clinic"}
      </button>
      <dialog ref={dialogRef} aria-labelledby="clinic-status-title" onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current?.close(); }} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-0 text-left shadow-2xl backdrop:bg-slate-950/45">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Confirm status change</p><h2 id="clinic-status-title" className="mt-2 text-lg font-semibold text-slate-950">{isActive ? "Deactivate this clinic?" : "Activate this clinic?"}</h2></div>
          <button type="button" aria-label="Close confirmation" onClick={() => dialogRef.current?.close()} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-700"><X aria-hidden="true" className="size-4" /></button>
        </div>
        <div className="p-5 sm:p-6"><p className="text-sm leading-6 text-slate-600">{isActive ? "The clinic will be marked inactive and cannot accept owner invitations. Its data and memberships will remain in the database." : "The clinic will become active and can accept an owner invitation."}</p><div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" disabled={pending} onClick={() => dialogRef.current?.close()} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">Cancel</button><button type="button" disabled={pending} onClick={() => void updateStatus()} className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-60 ${isActive ? "bg-rose-700 hover:bg-rose-800" : "bg-teal-800 hover:bg-teal-900"}`}>{pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}{isActive ? "Deactivate clinic" : "Activate clinic"}</button></div></div>
      </dialog>
    </>
  );
}
