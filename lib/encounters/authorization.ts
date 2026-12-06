import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { requirePatientClinicAccess } from "@/lib/patients/authorization";
import { DoctorModel } from "@/lib/models/Doctor";
import { notFound, redirect } from "next/navigation";

export async function requireClinicalAccess(clinicId: string, permission: "read" | "write") {
  const context = await requirePatientClinicAccess(clinicId);
  const role = context.access.role;
  const canRead = role === "OWNER" || role === "MANAGER" || role === "DOCTOR";
  if (!canRead || (permission === "write" && role !== "DOCTOR")) throw new AuthError("FORBIDDEN");
  if (role !== "DOCTOR") return { ...context, doctorId: null, canWrite: false };
  const doctor = await DoctorModel.findOne({ clinic: clinicId, user: context.user.id, status: "ACTIVE" }).select("_id").lean();
  if (!doctor) throw new AuthError("FORBIDDEN");
  return { ...context, doctorId: doctor._id.toString(), canWrite: true };
}

export async function requireClinicalPageAccess(clinicId: string, permission: "read" | "write") {
  try { return await requireClinicalAccess(clinicId, permission); }
  catch (error) {
    if (error instanceof AuthError && error.code === "UNAUTHENTICATED") redirect("/login");
    if (error instanceof AuthError && error.code === "FORBIDDEN") notFound();
    throw error;
  }
}
