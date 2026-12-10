import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarDays, FileHeart, HeartPulse, Stethoscope, UsersRound } from "lucide-react";
import { requirePatientClinicPageAccess } from "@/lib/patients/authorization";
import { ClinicModel } from "@/lib/models/clinic";
import { LogoutButton } from "@/components/admin/logout-button";
import { ClinicRouteLoading } from "@/components/clinic/clinic-route-loading";

async function ClinicWorkspaceLayout({ children, params }: { children: ReactNode; params: Promise<{ clinicId: string }> }) {
  await connection();
  const { clinicId } = await params;
  const { user, access } = await requirePatientClinicPageAccess(clinicId);
  const clinic = await ClinicModel.findOne({ _id: access.clinicId, isActive: true }).select("name slug").lean();
  if (!clinic) return null;
  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[4.5rem] w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:gap-4 sm:px-6 lg:px-8">
          <Link href="/clinic" className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700" aria-label="Choose clinic">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-teal-800 text-white"><HeartPulse aria-hidden="true" className="size-5" /></span>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{clinic.name}</span><span className="block text-xs text-slate-500">Clinic workspace</span></span>
          </Link>
          <nav aria-label="Clinic navigation" className="flex max-w-full flex-wrap items-center justify-end gap-1 sm:gap-2">
            <Link href={`/clinic/${access.clinicId}/patients`} aria-label="Patients" className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium text-teal-900 hover:bg-teal-50 sm:px-3"><UsersRound aria-hidden="true" className="size-4" /><span className="hidden lg:inline">Patients</span></Link>
            <Link href={`/clinic/${access.clinicId}/doctors`} aria-label="Doctors" className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-teal-900 sm:px-3"><Stethoscope aria-hidden="true" className="size-4" /><span className="hidden lg:inline">Doctors</span></Link>
            <Link href={`/clinic/${access.clinicId}/appointments`} aria-label="Appointments" className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-teal-900 sm:px-3"><CalendarDays aria-hidden="true" className="size-4" /><span className="hidden lg:inline">Appointments</span></Link>
            {access.role === "OWNER" || access.role === "MANAGER" || access.role === "DOCTOR" ? <Link href={`/clinic/${access.clinicId}/encounters`} aria-label="Encounters" className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-teal-900 sm:px-3"><FileHeart aria-hidden="true" className="size-4" /><span className="hidden lg:inline">Encounters</span></Link> : null}
            <span className="hidden max-w-48 truncate text-xs text-slate-500 md:inline">{user.firstName} {user.lastName} · {access.role.toLowerCase()}</span>
            <LogoutButton appearance="icon" />
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}

export default function ClinicLayout({ children, params }: { children: ReactNode; params: Promise<{ clinicId: string }> }) {
  return (
    <Suspense fallback={<ClinicRouteLoading label="Verifying clinic access" />}>
      <ClinicWorkspaceLayout params={params}>{children}</ClinicWorkspaceLayout>
    </Suspense>
  );
}
