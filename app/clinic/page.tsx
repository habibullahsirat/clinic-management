import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Building2, ChevronRight, HeartPulse } from "lucide-react";
import { AuthError } from "@/lib/auth/errors";
import { requireUser } from "@/lib/auth/auth";
import { MembershipModel } from "@/lib/models/membership";
import { ClinicModel } from "@/lib/models/clinic";

export const metadata: Metadata = { title: "Your clinics", description: "Choose an authorized clinic workspace." };

export default async function ClinicWorkspacePage() {
  await connection();
  let user;
  try { user = await requireUser(); }
  catch (error) {
    if (error instanceof AuthError && error.code === "UNAUTHENTICATED") redirect("/login");
    throw error;
  }
  const memberships = await MembershipModel.find({ user: user.id, status: "ACTIVE" }).select("clinic role").lean();
  const clinicIds = memberships.map((membership) => membership.clinic);
  const clinics = clinicIds.length
    ? await ClinicModel.find({ _id: { $in: clinicIds }, isActive: true }).select("_id name slug").sort({ name: 1 }).lean()
    : [];
  const roleMap = new Map(memberships.map((membership) => [membership.clinic.toString(), membership.role]));
  return (
    <main className="mx-auto min-h-[calc(100vh-4.5rem)] w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-teal-800 text-white"><HeartPulse aria-hidden="true" className="size-5" /></span><span className="text-lg font-semibold text-slate-950">MediFlow</span></div>
      <header className="mt-9"><p className="text-sm font-semibold text-teal-800">Clinic workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Your clinics</h1><p className="mt-2 text-sm leading-6 text-slate-600">Choose a clinic where you have active membership.</p></header>
      {clinics.length ? <ul className="mt-7 grid min-w-0 gap-3 sm:grid-cols-2">{clinics.map((clinic) => <li key={clinic._id.toString()}><Link href={`/clinic/${clinic._id.toString()}/patients`} className="flex min-w-0 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"><span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Building2 aria-hidden="true" className="size-5" /></span><span className="min-w-0 flex-1"><span className="block break-words font-semibold text-slate-900">{clinic.name}</span><span className="mt-1 block text-xs text-slate-500">{roleMap.get(clinic._id.toString())?.toLowerCase()} · /{clinic.slug}</span></span><ChevronRight aria-hidden="true" className="size-5 shrink-0 text-slate-400" /></Link></li>)}</ul> : <section className="mt-7 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><Building2 aria-hidden="true" className="mx-auto size-8 text-slate-400" /><h2 className="mt-3 font-semibold text-slate-900">No active clinic memberships</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">Ask your platform administrator for a clinic invitation. Your account can only access clinics where you have active membership.</p></section>}
      <div className="mt-8 flex justify-center"><Link href="/" className="text-sm font-medium text-slate-500 hover:text-teal-800">Return to MediFlow home</Link></div>
    </main>
  );
}
