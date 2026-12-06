"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Save } from "lucide-react";
import { toast } from "sonner";

export interface PatientFormValues {
  firstName: string; lastName: string; contactPhone: string; email?: string; dateOfBirth?: string; gender?: string;
  address?: { line1?: string; line2?: string; city?: string; region?: string; postalCode?: string; country?: string };
  emergencyContact?: { name?: string; relationship?: string; phone?: string };
}

const inputClass = "mt-1.5 h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10";
const labelClass = "block min-w-0 text-sm font-medium text-slate-700";

export function PatientForm({ clinicId, patientId, initial }: { clinicId: string; patientId?: string; initial?: PatientFormValues }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [emergencyPhoneError, setEmergencyPhoneError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const contactPhone = value("contactPhone");
    const emergencyPhone = value("emergencyPhone");
    const phoneIsValid = (phone: string) => /^[+\d().\-\s]+$/.test(phone) && (phone.match(/\d/g)?.length ?? 0) >= 7 && (phone.match(/\d/g)?.length ?? 0) <= 20;
    const invalidPhone = !phoneIsValid(contactPhone);
    const invalidEmergencyPhone = Boolean(emergencyPhone) && !phoneIsValid(emergencyPhone);
    setPhoneError(invalidPhone ? "Enter a phone number with 7 to 20 digits." : null);
    setEmergencyPhoneError(invalidEmergencyPhone ? "Enter a valid emergency contact phone number." : null);
    if (invalidPhone || invalidEmergencyPhone) return;
    const body: PatientFormValues = {
      firstName: value("firstName"), lastName: value("lastName"), contactPhone,
      email: value("email"), dateOfBirth: value("dateOfBirth"), gender: value("gender"),
      address: { line1: value("line1"), line2: value("line2"), city: value("city"), region: value("region"), postalCode: value("postalCode"), country: value("country") },
      emergencyContact: { name: value("emergencyName"), relationship: value("emergencyRelationship"), phone: value("emergencyPhone") },
    };
    setBusy(true);
    try {
      const response = await fetch(patientId ? `/api/clinic/${clinicId}/patients/${patientId}` : `/api/clinic/${clinicId}/patients`, {
        method: patientId ? "PATCH" : "POST", credentials: "same-origin",
        headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json() as { error?: string; patientId?: string; patientNumber?: string };
      if (!response.ok) { toast.error(result.error ?? "Unable to save patient information."); return; }
      toast.success(patientId ? "Patient information updated." : `Patient registered · ${result.patientNumber ?? ""}`);
      router.push(`/clinic/${clinicId}/patients/${result.patientId ?? patientId}`);
      router.refresh();
    } catch {
      toast.error("Unable to save patient information. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-semibold text-slate-900">Personal information</h2>
        <p className="mt-1 text-sm text-slate-500">Basic details for the patient record.</p>
        <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
          <label className={labelClass}>First name <span className="text-rose-600">*</span><input className={inputClass} name="firstName" required maxLength={100} defaultValue={initial?.firstName} autoComplete="given-name" /></label>
          <label className={labelClass}>Last name <span className="text-rose-600">*</span><input className={inputClass} name="lastName" required maxLength={100} defaultValue={initial?.lastName} autoComplete="family-name" /></label>
          <label className={labelClass}>Date of birth<input className={inputClass} name="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} defaultValue={initial?.dateOfBirth} /></label>
          <label className={labelClass}>Gender<select className={inputClass} name="gender" defaultValue={initial?.gender ?? ""}><option value="">Not provided</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="NON_BINARY">Non-binary</option><option value="SELF_DESCRIBED">Self-described</option><option value="PREFER_NOT_TO_SAY">Prefer not to say</option></select></label>
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-semibold text-slate-900">Contact information</h2>
        <p className="mt-1 text-sm text-slate-500">Use a phone number the patient can be reached at.</p>
        <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
          <label className={labelClass}>Contact phone <span className="text-rose-600">*</span><input id="contact-phone" aria-invalid={phoneError ? true : undefined} aria-describedby={phoneError ? "contact-phone-error" : undefined} className={inputClass} name="contactPhone" type="tel" required maxLength={40} defaultValue={initial?.contactPhone} autoComplete="tel" />{phoneError ? <span id="contact-phone-error" role="alert" className="mt-1 block text-xs font-medium text-rose-700">{phoneError}</span> : null}</label>
          <label className={labelClass}>Email address<input className={inputClass} name="email" type="email" maxLength={254} defaultValue={initial?.email} autoComplete="email" /></label>
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-semibold text-slate-900">Address <span className="font-normal text-slate-400">· optional</span></h2>
        <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
          <label className={`${labelClass} sm:col-span-2`}>Address line 1<input className={inputClass} name="line1" maxLength={200} defaultValue={initial?.address?.line1} autoComplete="address-line1" /></label>
          <label className={`${labelClass} sm:col-span-2`}>Address line 2<input className={inputClass} name="line2" maxLength={200} defaultValue={initial?.address?.line2} autoComplete="address-line2" /></label>
          <label className={labelClass}>City<input className={inputClass} name="city" maxLength={120} defaultValue={initial?.address?.city} autoComplete="address-level2" /></label>
          <label className={labelClass}>Region or state<input className={inputClass} name="region" maxLength={120} defaultValue={initial?.address?.region} autoComplete="address-level1" /></label>
          <label className={labelClass}>Postal code<input className={inputClass} name="postalCode" maxLength={24} defaultValue={initial?.address?.postalCode} autoComplete="postal-code" /></label>
          <label className={labelClass}>Country<input className={inputClass} name="country" maxLength={120} defaultValue={initial?.address?.country} autoComplete="country-name" /></label>
        </div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="font-semibold text-slate-900">Emergency contact <span className="font-normal text-slate-400">· optional</span></h2>
        <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-3">
          <label className={labelClass}>Name<input className={inputClass} name="emergencyName" maxLength={160} defaultValue={initial?.emergencyContact?.name} /></label>
          <label className={labelClass}>Relationship<input className={inputClass} name="emergencyRelationship" maxLength={80} defaultValue={initial?.emergencyContact?.relationship} /></label>
          <label className={labelClass}>Phone<input id="emergency-phone" aria-invalid={emergencyPhoneError ? true : undefined} aria-describedby={emergencyPhoneError ? "emergency-phone-error" : undefined} className={inputClass} name="emergencyPhone" type="tel" maxLength={40} defaultValue={initial?.emergencyContact?.phone} />{emergencyPhoneError ? <span id="emergency-phone-error" role="alert" className="mt-1 block text-xs font-medium text-rose-700">{emergencyPhoneError}</span> : null}</label>
        </div>
      </section>
      <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
        <button type="button" onClick={() => router.back()} className="h-11 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
        <button type="submit" disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-800 px-5 text-sm font-semibold text-white shadow-sm hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60">
          {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}{busy ? "Saving…" : patientId ? "Save changes" : "Register patient"}
        </button>
      </div>
    </form>
  );
}
