"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Save } from "lucide-react";
import { toast } from "sonner";

function slugFromName(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
}

export function ClinicForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const payload = {
      name,
      slug,
      email: form.get("email"),
      phone: form.get("phone"),
      logo: form.get("logo"),
      address: {
        line1: form.get("line1"), line2: form.get("line2"), city: form.get("city"), region: form.get("region"),
        postalCode: form.get("postalCode"), country: form.get("country"),
      },
      timezone: form.get("timezone"),
      currency: form.get("currency"),
      settings: { locale: form.get("locale"), dateFormat: form.get("dateFormat"), timeFormat: form.get("timeFormat") },
      ownerEmail: form.get("ownerEmail"),
    };
    try {
      const response = await fetch("/api/admin/clinics", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error : "Clinic could not be created.";
        setError(message);
        toast.error(message);
        return;
      }
      if (typeof result !== "object" || result === null || !("clinicId" in result) || typeof result.clinicId !== "string") {
        throw new Error("Unexpected clinic response.");
      }
      if ("emailDelivery" in result && result.emailDelivery === "sent") toast.success("Clinic created and owner invitation sent.");
      else toast.warning("Clinic created. The invitation email was not sent; you can issue a fresh invitation from its page.");
      router.push(`/admin/clinics/${result.clinicId}`);
      router.refresh();
    } catch {
      const message = "Clinic could not be created. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Clinic information</h2>
        <p className="mt-1 text-sm text-slate-500">Use the clinic’s official contact and location details.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-medium text-slate-700">Clinic name <span className="text-rose-700" aria-hidden="true">*</span></span><input name="name" required maxLength={160} value={name} onChange={(event) => { setName(event.target.value); if (!slugEdited) setSlug(slugFromName(event.target.value)); }} className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Unique slug <span className="text-rose-700" aria-hidden="true">*</span></span><div className="flex min-w-0 items-center overflow-hidden rounded-lg border border-slate-200 focus-within:border-teal-600 focus-within:ring-4 focus-within:ring-teal-600/10"><span className="shrink-0 bg-slate-50 px-3 py-3 text-sm text-slate-500">/</span><input name="slug" required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={(event) => { setSlug(event.target.value); setSlugEdited(true); }} className="h-11 min-w-0 flex-1 px-2 text-sm outline-none" /></div><span className="mt-1 block text-xs text-slate-500">Lowercase letters, numbers, and hyphens.</span></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Contact email <span className="text-rose-700" aria-hidden="true">*</span></span><input name="email" type="email" required maxLength={254} autoComplete="email" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Contact phone <span className="text-rose-700" aria-hidden="true">*</span></span><input name="phone" type="tel" required maxLength={40} autoComplete="tel" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-medium text-slate-700">Logo URL</span><input name="logo" type="url" maxLength={2048} placeholder="https://example.com/logo.png" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /><span className="mt-1 block text-xs text-slate-500">Optional HTTPS URL. Media uploads are not part of this phase.</span></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Address line 1 <span className="text-rose-700" aria-hidden="true">*</span></span><input name="line1" required maxLength={200} autoComplete="address-line1" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Address line 2</span><input name="line2" maxLength={200} autoComplete="address-line2" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">City <span className="text-rose-700" aria-hidden="true">*</span></span><input name="city" required maxLength={120} autoComplete="address-level2" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">State or region</span><input name="region" maxLength={120} autoComplete="address-level1" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Postal code <span className="text-rose-700" aria-hidden="true">*</span></span><input name="postalCode" required maxLength={24} autoComplete="postal-code" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Country <span className="text-rose-700" aria-hidden="true">*</span></span><input name="country" required maxLength={120} autoComplete="country-name" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Timezone <span className="text-rose-700" aria-hidden="true">*</span></span><input name="timezone" required defaultValue="America/Los_Angeles" placeholder="America/Los_Angeles" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Currency <span className="text-rose-700" aria-hidden="true">*</span></span><input name="currency" required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" defaultValue="USD" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm uppercase outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <div className="border-t border-slate-100 pt-4 sm:col-span-2"><h3 className="text-sm font-semibold text-slate-800">Regional display preferences <span className="font-normal text-slate-500">(optional)</span></h3><p className="mt-1 text-xs leading-5 text-slate-500">Defaults are used until a clinic-specific preference is set.</p></div>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Locale</span><input name="locale" maxLength={35} placeholder="en-US" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Date format</span><input name="dateFormat" maxLength={40} placeholder="MM/DD/YYYY" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Time format</span><select name="timeFormat" defaultValue="" className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"><option value="">Use system default</option><option value="12h">12-hour</option><option value="24h">24-hour</option></select></label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Initial clinic owner</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">We’ll email a secure seven-day invitation. The owner creates their own account and password.</p>
        <label className="mt-4 block max-w-xl"><span className="mb-1.5 block text-sm font-medium text-slate-700">Owner email address <span className="text-rose-700" aria-hidden="true">*</span></span><input name="ownerEmail" type="email" required maxLength={254} autoComplete="email" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10" /></label>
      </section>

      {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" onClick={() => router.back()} className="h-11 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">Cancel</button><button type="submit" disabled={pending} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-teal-800 px-5 text-sm font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60">{pending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}{pending ? "Creating clinic…" : "Create clinic & invite owner"}</button></div>
    </form>
  );
}
