import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { HeartPulse, ShieldCheck } from "lucide-react";
import { InvitationAcceptanceForm } from "@/components/clinic/invitation-acceptance-form";
import { getCurrentUser } from "@/lib/auth/auth";
import { getPublicInvitation } from "@/lib/clinics/invitations";

export const metadata: Metadata = { title: "Accept clinic invitation" };

type PageSearchParams = Promise<{ token?: string | string[] }>;

async function InvitationContent({
  searchParams,
}: {
  searchParams: PageSearchParams;
}) {
  await io();
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const invitation = await getPublicInvitation(token);
  if (!invitation) notFound();
  const currentUser = await getCurrentUser();
  const expirationDate = new Date(invitation.expiresAt).toISOString();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-teal-800 text-white">
          <HeartPulse aria-hidden="true" className="size-5" />
        </span>
        <span className="text-lg font-semibold tracking-tight text-slate-950">
          MediFlow
        </span>
      </div>
      <section className="mt-10 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:mt-14 sm:p-8">
        <p className="text-sm font-semibold text-teal-800">Clinic invitation</p>
        <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
          Become an owner of {invitation.clinicName}
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          A platform administrator invited you to manage this clinic workspace.
          This invitation grants clinic OWNER access only; it does not grant
          platform administrator privileges.
        </p>
        <div className="mt-5 flex min-w-0 items-start gap-3 rounded-xl bg-slate-50 p-4">
          <ShieldCheck
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-teal-800"
          />
          <div className="min-w-0">
            <p className="break-all text-sm font-medium text-slate-800">
              {invitation.email}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Expires{" "}
              <time dateTime={invitation.expiresAt}>{expirationDate}</time>
            </p>
          </div>
        </div>
        <div className="mt-6">
          <InvitationAcceptanceForm
            token={token}
            clinicName={invitation.clinicName}
            email={invitation.email}
            accountExists={invitation.accountExists}
            currentUserEmail={currentUser?.email ?? null}
          />
        </div>
      </section>
      <p className="mt-5 text-center text-xs leading-5 text-slate-500">
        If you were not expecting this invitation, you can close this page.
      </p>
    </main>
  );
}

function InvitationFallback() {
  return (
    <main
      className="mx-auto min-h-screen w-full max-w-3xl px-4 py-12 sm:px-6"
      aria-busy="true"
    >
      <div className="h-8 w-36 animate-pulse rounded-lg bg-slate-200" />
      <div className="mt-12 h-80 animate-pulse rounded-3xl bg-white ring-1 ring-slate-200" />
      <span className="sr-only">Loading invitation</span>
    </main>
  );
}

export default function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: PageSearchParams;
}) {
  return (
    <Suspense fallback={<InvitationFallback />}>
      <InvitationContent searchParams={searchParams} />
    </Suspense>
  );
}
