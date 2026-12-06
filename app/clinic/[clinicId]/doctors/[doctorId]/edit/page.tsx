import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { DoctorForm, type DoctorFormValues } from "@/components/doctor/doctor-form";
import { requireDoctorClinicPageAccess } from "@/lib/doctors/authorization";
import { getDoctor, getDoctorLinkedUserEmail } from "@/lib/doctors/data";
import { isObjectId } from "@/lib/utils/object-id";

export const metadata: Metadata = { title: "Edit doctor" };
export default async function EditDoctorPage({ params }: { params: Promise<{ clinicId: string; doctorId: string }> }) {
  await connection();
  const { clinicId, doctorId } = await params;
  if (!isObjectId(clinicId) || !isObjectId(doctorId)) notFound();
  await requireDoctorClinicPageAccess(clinicId, "manage");
  const doctor = await getDoctor(clinicId, doctorId);
  if (!doctor) notFound();
  const userEmail = await getDoctorLinkedUserEmail(clinicId, doctorId);
  const initial: DoctorFormValues = {
    firstName: doctor.firstName, lastName: doctor.lastName, email: doctor.email, phone: doctor.phone,
    specialization: doctor.specialization, qualifications: doctor.qualifications,
    licenseNumber: doctor.licenseNumber, experienceYears: doctor.experienceYears,
    professionalBio: doctor.professionalBio, userEmail,
  };
  return <main className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-6 sm:py-8"><Link href={`/clinic/${clinicId}/doctors/${doctorId}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-teal-800"><ChevronLeft aria-hidden="true" className="size-4" /> Doctor profile</Link><header className="mt-5"><p className="font-mono text-sm font-semibold text-teal-800">{doctor.doctorNumber}</p><h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Edit doctor</h1><p className="mt-2 text-sm leading-6 text-slate-600">Update this clinic&apos;s professional record.</p></header><div className="mt-6"><DoctorForm clinicId={clinicId} doctorId={doctorId} initial={initial} /></div></main>;
}
