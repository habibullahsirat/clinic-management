import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { DoctorForm } from "@/components/doctor/doctor-form";
import { requireDoctorClinicPageAccess } from "@/lib/doctors/authorization";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Register doctor" };
export default async function NewDoctorPage({ params }: { params: Promise<{ clinicId: string }> }) {
  await connection();
  const { clinicId } = await params;
  if (!isObjectId(clinicId)) notFound();
  await requireDoctorClinicPageAccess(clinicId, "manage");
  return <main className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><Link href={`/clinic/${clinicId}/doctors`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft aria-hidden="true" className="size-4" /> Doctor directory</Link><header className="mt-5"><p className="text-sm font-semibold text-teal-800">Doctor management</p><h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Register doctor</h1><p className="mt-2 text-sm leading-6 text-slate-600">Create a professional record for this clinic. This does not create a login account.</p></header><div className="mt-6"><DoctorForm clinicId={clinicId} /></div></main>;
}
