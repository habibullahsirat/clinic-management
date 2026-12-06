import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { DoctorModel } from "@/lib/models/Doctor";
import { requirePatientClinicAccess } from "@/lib/patients/authorization";

export async function requireAssignmentAccess(clinicId: string, permission: "read" | "manage") {
  const context = await requirePatientClinicAccess(clinicId);
  const canManage = context.access.role === "OWNER" || context.access.role === "MANAGER";
  if (permission === "manage" && !canManage) throw new AuthError("FORBIDDEN");

  let doctorScopeId: string | null = null;
  if (!canManage && context.access.role === "DOCTOR") {
    const ownDoctor = await DoctorModel.findOne({ clinic: clinicId, user: context.user.id }).select("_id").lean();
    if (!ownDoctor) throw new AuthError("FORBIDDEN");
    doctorScopeId = ownDoctor._id.toString();
  }
  return { ...context, doctorScopeId, canManage };
}
