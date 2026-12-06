import { connection } from "next/server";
import { AuthError } from "@/lib/auth/errors";
import { authErrorResponse, authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { requireAssignmentAccess } from "@/lib/assignments/authorization";
import { AssignmentConflictError, createPatientDoctorAssignment, listPatientAssignments } from "@/lib/assignments/data";
import { toDatabaseError } from "@/lib/database-errors";
import { isObjectId } from "@/lib/utils/object-id";
import { readPatientJson } from "@/lib/patients/http";
import { PatientInputError } from "@/lib/patients/validation";

type Context = { params: Promise<{ clinicId: string; patientId: string }> };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId, patientId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(patientId)) return authJson({ error: "Patient not found." }, 404);
    const { doctorScopeId } = await requireAssignmentAccess(clinicId, "read");
    const assignments = await listPatientAssignments(clinicId, patientId, doctorScopeId);
    return assignments ? authJson({ assignments }) : authJson({ error: "Patient not found." }, 404);
  } catch (error) {
    if (error instanceof AuthError) return authErrorResponse(error);
    const databaseError = toDatabaseError(error);
    if (databaseError.code === "DATABASE_UNAVAILABLE") return authJson({ error: "Assignments are temporarily unavailable." }, 503);
    console.error("Patient assignment listing failed:", databaseError.code);
    return authJson({ error: "Assignments could not be loaded." }, 500);
  }
}

export async function POST(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId, patientId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(patientId)) return authJson({ error: "Patient not found." }, 404);
    const { user } = await requireAssignmentAccess(clinicId, "manage");
    const body = await readPatientJson(request);
    if (typeof body !== "object" || body === null || Array.isArray(body) || Object.keys(body).length !== 1 || !isObjectId((body as { doctorId?: unknown }).doctorId)) {
      throw new PatientInputError("Choose a valid doctor.");
    }
    const assignmentId = await createPatientDoctorAssignment(clinicId, patientId, (body as { doctorId: string }).doctorId, user.id);
    return assignmentId ? authJson({ assignmentId }, 201) : authJson({ error: "An active patient and doctor in this clinic are required." }, 409);
  } catch (error) {
    if (error instanceof AuthError) return authErrorResponse(error);
    if (error instanceof PatientInputError) return authJson({ error: error.message }, 400);
    if (error instanceof AssignmentConflictError) return authJson({ error: error.message }, 409);
    const databaseError = toDatabaseError(error);
    if (databaseError.code === "DUPLICATE_KEY") return authJson({ error: "This doctor is already assigned to the patient." }, 409);
    if (databaseError.code === "DATABASE_UNAVAILABLE") return authJson({ error: "Assignments are temporarily unavailable." }, 503);
    console.error("Patient assignment creation failed:", databaseError.code);
    return authJson({ error: "The assignment could not be created." }, 500);
  }
}
