import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ClinicForm } from "@/components/clinic/clinic-form";
import { requirePlatformAdminPage } from "@/lib/auth/page-authorization";

export const metadata: Metadata = { title: "Add clinic" };

export default async function NewClinicPage() {
  await requirePlatformAdminPage();
  return (
    <main className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link
        href="/admin/clinics"
        className="inline-flex items-center gap-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to clinics
      </Link>
      <header className="mt-5 mb-7">
        <p className="text-sm font-semibold text-teal-800">
          Clinic provisioning
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
          Add a clinic
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Create the clinic workspace and send its initial owner invitation.
        </p>
      </header>
      <ClinicForm />
    </main>
  );
}
