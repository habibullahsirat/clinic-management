import type { ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarDays, HeartPulse, Stethoscope, UsersRound } from "lucide-react";
import { requirePatientClinicPageAccess } from "@/lib/patients/authorization";
import { ClinicModel } from "@/lib/models/clinic";
import { LogoutButton } from "@/components/admin/logout-button";

export default async function ClinicLayout({ children, params }: { children: ReactNode; params: Promise<{ clinicId: string }> }) {
  await connection();
  const { clinicId } = await params;
  const { user, access } = await requirePatientClinicPageAccess(clinicId);
  const clinic = await ClinicModel.findOne({ _id: access.clinicId, isActive: true }).select("name slug").lean();
  if (!clinic) return null;
  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-[4.5rem] w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/clinic" className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700" aria-label="Choose clinic">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-teal-800 text-white"><HeartPulse aria-hidden="true" className="size-5" /></span>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{clinic.name}</span><span className="block text-xs text-slate-500">Clinic workspace</span></span>
          </Link>
          <nav aria-label="Clinic navigation" className="flex items-center gap-2 sm:gap-4">
            <Link href={`/clinic/${access.clinicId}/patients`} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-teal-900 hover:bg-teal-50"><UsersRound aria-hidden="true" className="size-4" /><span>Patients</span></Link>
            <Link href={`/clinic/${access.clinicId}/doctors`} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-teal-900"><Stethoscope aria-hidden="true" className="size-4" /><span>Doctors</span></Link>
            <Link href={`/clinic/${access.clinicId}/appointments`} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-teal-900"><CalendarDays aria-hidden="true" className="size-4" /><span>Appointments</span></Link>
            <span className="hidden max-w-48 truncate text-xs text-slate-500 md:inline">{user.firstName} {user.lastName} · {access.role.toLowerCase()}</span>
            <LogoutButton appearance="icon" />
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
