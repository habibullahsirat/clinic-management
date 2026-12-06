import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { DoctorModel } from "@/lib/models/Doctor";
import { requirePatientClinicAccess } from "@/lib/patients/authorization";

export type AppointmentPermission = "read" | "manage";

export async function requireAppointmentAccess(clinicId: string, permission: AppointmentPermission) {
  const context = await requirePatientClinicAccess(clinicId);
  const manager = context.access.role === "OWNER" || context.access.role === "MANAGER";
  const receptionist = context.access.role === "RECEPTIONIST";
  if (permission === "manage" && !manager && !receptionist) throw new AuthError("FORBIDDEN");
  let doctorScopeId: string | null = null;
  if (!manager && !receptionist && context.access.role === "DOCTOR") {
    const ownDoctor = await DoctorModel.findOne({ clinic: clinicId, user: context.user.id }).select("_id").lean();
    if (!ownDoctor) throw new AuthError("FORBIDDEN");
    doctorScopeId = ownDoctor._id.toString();
  }
  return { ...context, doctorScopeId, canManageAvailability: manager, canManageAppointments: manager || receptionist };
}
