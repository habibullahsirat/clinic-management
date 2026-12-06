import { connection } from "next/server";
import { AuthError } from "@/lib/auth/errors";
import { authErrorResponse, authJson } from "@/lib/auth/http";
import { requireAssignmentAccess } from "@/lib/assignments/authorization";
import { listDoctorAssignments } from "@/lib/assignments/data";
import { toDatabaseError } from "@/lib/database-errors";
import { isObjectId } from "@/lib/utils/object-id";

type Context = { params: Promise<{ clinicId: string; doctorId: string }> };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId, doctorId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(doctorId)) return authJson({ error: "Doctor not found." }, 404);
    const { doctorScopeId } = await requireAssignmentAccess(clinicId, "read");
    const assignments = await listDoctorAssignments(clinicId, doctorId, doctorScopeId);
    return assignments ? authJson({ assignments }) : authJson({ error: "Doctor not found." }, 404);
  } catch (error) {
    if (error instanceof AuthError) return authErrorResponse(error);
    const databaseError = toDatabaseError(error);
    if (databaseError.code === "DATABASE_UNAVAILABLE") return authJson({ error: "Assignments are temporarily unavailable." }, 503);
    console.error("Doctor assignment listing failed:", databaseError.code);
    return authJson({ error: "Assignments could not be loaded." }, 500);
  }
}
