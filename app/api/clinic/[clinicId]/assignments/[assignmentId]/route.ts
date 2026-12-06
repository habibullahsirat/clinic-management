import { connection } from "next/server";
import { AuthError } from "@/lib/auth/errors";
import { authErrorResponse, authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { deactivatePatientDoctorAssignment } from "@/lib/assignments/data";
import { requireAssignmentAccess } from "@/lib/assignments/authorization";
import { toDatabaseError } from "@/lib/database-errors";
import { isObjectId } from "@/lib/utils/object-id";
import { PatientInputError } from "@/lib/patients/validation";
import { readPatientJson } from "@/lib/patients/http";

type Context = { params: Promise<{ clinicId: string; assignmentId: string }> };

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId, assignmentId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(assignmentId)) return authJson({ error: "Assignment not found." }, 404);
    const { user } = await requireAssignmentAccess(clinicId, "manage");
    const body = await readPatientJson(request);
    if (typeof body !== "object" || body === null || Array.isArray(body) || Object.keys(body).length !== 1 || (body as { status?: unknown }).status !== "INACTIVE") {
      throw new PatientInputError("Only active assignments can be deactivated.");
    }
    const result = await deactivatePatientDoctorAssignment(clinicId, assignmentId, user.id);
    return result ? authJson({ status: result.status, deactivatedAt: result.deactivatedAt?.toISOString() ?? null }) : authJson({ error: "Active assignment not found." }, 404);
  } catch (error) {
    if (error instanceof AuthError) return authErrorResponse(error);
    if (error instanceof PatientInputError) return authJson({ error: error.message }, 400);
    const databaseError = toDatabaseError(error);
    if (databaseError.code === "DATABASE_UNAVAILABLE") return authJson({ error: "Assignments are temporarily unavailable." }, 503);
    console.error("Assignment deactivation failed:", databaseError.code);
    return authJson({ error: "The assignment could not be updated." }, 500);
  }
}
