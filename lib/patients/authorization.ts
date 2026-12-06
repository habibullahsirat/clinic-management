import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { hasClinicRole, findActiveClinicMembership } from "@/lib/auth/authorization";
import type { ClinicAccess } from "@/lib/auth/authorization";
import { requireUser } from "@/lib/auth/auth";
import type { SafeUser } from "@/types/auth";
import { ClinicModel } from "@/lib/models/clinic";
import { notFound, redirect } from "next/navigation";

export const PATIENT_ACCESS_ROLES = ["OWNER", "MANAGER", "DOCTOR", "RECEPTIONIST"] as const;

export async function requirePatientClinicAccess(clinicId: string): Promise<{ access: ClinicAccess; user: SafeUser }> {
  const user = await requireUser();
  const membership = await findActiveClinicMembership(user.id, clinicId);
  if (!membership || !hasClinicRole(membership.role, PATIENT_ACCESS_ROLES)) throw new AuthError("FORBIDDEN");
  const access: ClinicAccess = {
    membershipId: membership._id.toString(), clinicId: membership.clinic.toString(),
    role: membership.role, status: membership.status,
  };
  const clinic = await ClinicModel.exists({ _id: access.clinicId, isActive: true });
  if (!clinic) throw new AuthError("FORBIDDEN");
  return { access, user };
}

export async function requirePatientClinicPageAccess(clinicId: string) {
  try {
    return await requirePatientClinicAccess(clinicId);
  } catch (error) {
    if (error instanceof AuthError && error.code === "UNAUTHENTICATED") redirect("/login");
    if (error instanceof AuthError && error.code === "FORBIDDEN") notFound();
    throw error;
  }
}
