import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Globe2,
  MapPin,
  Phone,
} from "lucide-react";
import { ClinicStatusControl } from "@/components/clinic/clinic-status-control";
import { OwnerInvitationPanel } from "@/components/clinic/owner-invitation-panel";
import { getClinicDetail } from "@/lib/clinics/data";
import { requirePlatformAdminPage } from "@/lib/auth/page-authorization";
import { validateClinicId } from "@/lib/clinics/validation";

export const metadata: Metadata = { title: "Clinic details" };

function DetailRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: typeof MapPin;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500">
        {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <p className="mt-1 break-words text-sm font-medium text-slate-800">
          {value || "Not provided"}
        </p>
      </div>
    </div>
  );
}

export default async function ClinicDetailPage({
  params,
}: {
  params: Promise<{ clinicId: string }>;
}) {
  await requirePlatformAdminPage();
  const { clinicId } = await params;
  if (!validateClinicId(clinicId)) notFound();
  const clinic = await getClinicDetail(clinicId);
  if (!clinic) notFound();
  const address = [
    clinic.address.line1,
    clinic.address.line2,
    clinic.address.city,
    clinic.address.region,
    clinic.address.postalCode,
    clinic.address.country,
  ]
    .filter(Boolean)
    .join(", ");
  const createdAt = clinic.createdAt
    ? new Date(clinic.createdAt).toLocaleString("en-US", {
        dateStyle: "long",
        timeStyle: "short",
      })
    : "Not available";

  return (
    <main className="mx-auto w-full max-w-[min(100%,100rem)] min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link
        href="/admin/clinics"
        className="inline-flex items-center gap-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to clinics
      </Link>
      <header className="mt-5 flex flex-col justify-between gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${clinic.isActive ? "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200" : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200"}`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${clinic.isActive ? "bg-emerald-500" : "bg-slate-400"}`}
              />
              {clinic.isActive ? "Active" : "Inactive"}
            </span>
            <span className="text-xs font-medium text-slate-500">
              /{clinic.slug}
            </span>
          </div>
          <h1 className="mt-3 break-words text-3xl font-semibold tracking-tight text-slate-950">
            {clinic.name}
          </h1>
          <p className="mt-2 max-w-2xl break-words text-sm leading-6 text-slate-600">
            Platform-managed clinic workspace details and its initial owner
            invitation status.
          </p>
        </div>
        <ClinicStatusControl clinicId={clinic.id} isActive={clinic.isActive} />
      </header>

      <div className="mt-6 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(19rem,0.8fr)]">
        <section
          aria-labelledby="clinic-details-title"
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-100">
              <Globe2 aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h2
                id="clinic-details-title"
                className="font-semibold text-slate-900"
              >
                Clinic details
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Contact, location, and regional settings
              </p>
            </div>
          </div>
          <div className="mt-6 grid min-w-0 gap-x-6 gap-y-5 sm:grid-cols-2">
            <DetailRow label="Clinic email" value={clinic.email} />
            {clinic.logo ? (
              <DetailRow label="Logo URL" value={clinic.logo} />
            ) : null}
            <DetailRow
              label="Contact phone"
              value={clinic.phone}
              icon={Phone}
            />
            <div className="sm:col-span-2">
              <DetailRow label="Address" value={address} icon={MapPin} />
            </div>
            <DetailRow label="Timezone" value={clinic.timezone} icon={Clock3} />
            <DetailRow label="Currency" value={clinic.currency} />
            {clinic.settings.locale ? (
              <DetailRow label="Locale" value={clinic.settings.locale} />
            ) : null}
            {clinic.settings.dateFormat ? (
              <DetailRow
                label="Date format"
                value={clinic.settings.dateFormat}
              />
            ) : null}
            {clinic.settings.timeFormat ? (
              <DetailRow
                label="Time format"
                value={clinic.settings.timeFormat}
              />
            ) : null}
          </div>
          <div className="mt-6 border-t border-slate-100 pt-5">
            <DetailRow label="Created" value={createdAt} icon={CalendarDays} />
          </div>
        </section>
        <OwnerInvitationPanel
          clinicId={clinic.id}
          isActive={clinic.isActive}
          owner={clinic.owner}
          invitation={clinic.invitation}
        />
      </div>
      <aside className="mt-5 flex items-start gap-3 rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3.5 text-sm leading-6 text-sky-950">
        <CheckCircle2
          aria-hidden="true"
          className="mt-1 size-4 shrink-0 text-sky-700"
        />
        <p>
          Deactivating a clinic preserves its records. Inactive clinics cannot
          accept new owner invitations.
        </p>
      </aside>
    </main>
  );
}
