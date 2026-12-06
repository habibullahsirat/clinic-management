"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Save } from "lucide-react";
import { toast } from "sonner";

export interface DoctorFormValues {
  firstName: string; lastName: string; email: string; phone: string; specialization: string;
  qualifications: string[]; licenseNumber?: string; experienceYears: number; professionalBio?: string; userEmail?: string;
}

const fieldClass = "mt-1.5 h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10";
const labelClass = "block min-w-0 text-sm font-medium text-slate-700";

export function DoctorForm({ clinicId, doctorId, initial }: { clinicId: string; doctorId?: string; initial?: DoctorFormValues }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const qualifications = value("qualifications").split(/[\n,]/).map((entry) => entry.trim()).filter(Boolean);
    const experienceYears = Number(value("experienceYears"));
    if (!Number.isInteger(experienceYears) || experienceYears < 0 || experienceYears > 80) {
      setError("Experience must be a whole number from 0 to 80.");
      return;
    }
    if (qualifications.length === 0) {
      setError("Add at least one qualification.");
      return;
    }
    const body = {
      firstName: value("firstName"), lastName: value("lastName"), email: value("email"), phone: value("phone"),
      specialization: value("specialization"), qualifications, licenseNumber: value("licenseNumber"),
      experienceYears, professionalBio: value("professionalBio"), userEmail: value("userEmail"),
    };
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(doctorId ? `/api/clinic/${clinicId}/doctors/${doctorId}` : `/api/clinic/${clinicId}/doctors`, {
        method: doctorId ? "PATCH" : "POST", credentials: "same-origin",
        headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json() as { error?: string; doctorId?: string; doctorNumber?: string };
      if (!response.ok) {
        const message = result.error ?? "Unable to save doctor information.";
        setError(message);
        toast.error(message);
        return;
      }
      toast.success(doctorId ? "Doctor information updated." : `Doctor registered · ${result.doctorNumber ?? ""}`);
      router.push(`/clinic/${clinicId}/doctors/${result.doctorId ?? doctorId}`);
      router.refresh();
    } catch {
      const message = "Unable to save doctor information. Check your connection and try again.";
      setError(message);
      toast.error(message);
    } finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="space-y-5">
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Personal and contact information</h2><div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
      <label className={labelClass}>First name <span className="text-rose-600">*</span><input className={fieldClass} name="firstName" required maxLength={100} defaultValue={initial?.firstName} autoComplete="given-name" /></label>
      <label className={labelClass}>Last name <span className="text-rose-600">*</span><input className={fieldClass} name="lastName" required maxLength={100} defaultValue={initial?.lastName} autoComplete="family-name" /></label>
      <label className={labelClass}>Professional email <span className="text-rose-600">*</span><input className={fieldClass} name="email" type="email" required maxLength={254} defaultValue={initial?.email} autoComplete="email" /></label>
      <label className={labelClass}>Phone <span className="text-rose-600">*</span><input className={fieldClass} name="phone" type="tel" required maxLength={40} defaultValue={initial?.phone} autoComplete="tel" /></label>
    </div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Professional information</h2><div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
      <label className={labelClass}>Specialization <span className="text-rose-600">*</span><input className={fieldClass} name="specialization" required maxLength={120} defaultValue={initial?.specialization} placeholder="For example, family medicine" /></label>
      <label className={labelClass}>Experience (years) <span className="text-rose-600">*</span><input className={fieldClass} name="experienceYears" type="number" required min={0} max={80} step={1} defaultValue={initial?.experienceYears ?? 0} /></label>
      <label className={`${labelClass} sm:col-span-2`}>Qualifications <span className="text-rose-600">*</span><textarea className="mt-1.5 min-h-24 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" name="qualifications" required maxLength={2400} defaultValue={initial?.qualifications.join("\n")} placeholder="One qualification per line" /><span className="mt-1 block text-xs font-normal text-slate-500">Enter up to 20 qualifications, one per line.</span></label>
      <label className={labelClass}>License number <span className="font-normal text-slate-400">· optional</span><input className={fieldClass} name="licenseNumber" maxLength={40} defaultValue={initial?.licenseNumber} /></label>
      <label className={`${labelClass} sm:col-span-2`}>Professional biography <span className="font-normal text-slate-400">· optional</span><textarea className="mt-1.5 min-h-28 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" name="professionalBio" maxLength={3000} defaultValue={initial?.professionalBio} /></label>
    </div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Existing clinic user account <span className="font-normal text-slate-400">· optional</span></h2><p className="mt-1 text-sm leading-6 text-slate-500">Link an existing active User with an ACTIVE DOCTOR membership in this clinic. This does not create an account or grant access.</p><label className={`${labelClass} mt-4`}>Existing account email<input className={fieldClass} name="userEmail" type="email" maxLength={254} defaultValue={initial?.userEmail} placeholder="doctor@example.com" /><span className="mt-1 block text-xs font-normal text-slate-500">Leave blank to keep unlinked, or clear the address to remove the current link.</span></label></section>
    {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}
    <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row"><button type="button" onClick={() => router.back()} className="h-11 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button><button type="submit" disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-800 px-5 text-sm font-semibold text-white hover:bg-teal-900 disabled:cursor-wait disabled:opacity-60">{busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}{busy ? "Saving…" : doctorId ? "Save changes" : "Register doctor"}</button></div>
  </form>;
}
