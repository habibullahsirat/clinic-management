import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { requirePatientClinicAccess } from "@/lib/patients/authorization";
import type { ClinicAccess } from "@/lib/auth/authorization";
import { notFound, redirect } from "next/navigation";
import type { SafeUser } from "@/types/auth";

export type DoctorPermission = "read" | "manage";
export type DoctorClinicContext = { access: ClinicAccess; user: SafeUser };

export async function requireDoctorClinicAccess(clinicId: string, permission: DoctorPermission = "read"): Promise<DoctorClinicContext> {
  const context = await requirePatientClinicAccess(clinicId);
  if (permission === "manage" && context.access.role !== "OWNER" && context.access.role !== "MANAGER") {
    throw new AuthError("FORBIDDEN");
  }
  return context;
}

export async function requireDoctorClinicPageAccess(clinicId: string, permission: DoctorPermission = "read") {
  try {
    return await requireDoctorClinicAccess(clinicId, permission);
  } catch (error) {
    if (error instanceof AuthError && error.code === "UNAUTHENTICATED") {
      redirect("/login");
    }
    if (error instanceof AuthError && error.code === "FORBIDDEN") notFound();
    throw error;
  }
}
