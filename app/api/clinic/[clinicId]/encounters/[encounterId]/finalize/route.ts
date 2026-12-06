import { connection } from "next/server";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { requireClinicalAccess } from "@/lib/encounters/authorization";
import { encounterErrorResponse } from "@/lib/encounters/http";
import { finalizeEncounter } from "@/lib/encounters/data";
import { EncounterConflictError } from "@/lib/encounters/validation";
import { isObjectId } from "@/lib/utils/object-id";

type Context = { params: Promise<{ clinicId: string; encounterId: string }> };

export async function POST(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId, encounterId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(encounterId)) return authJson({ error: "Encounter not found." }, 404);
    const { user, doctorId } = await requireClinicalAccess(clinicId, "write");
    if (!doctorId) return authJson({ error: "Only the treating doctor can finalize this encounter." }, 403);
    const result = await finalizeEncounter(clinicId, encounterId, doctorId, user.id);
    if (!result) throw new EncounterConflictError("Only an in-progress encounter can be finalized by its treating doctor.");
    return authJson({ status: result.status, finalizedAt: result.finalizedAt?.toISOString() ?? "" });
  } catch (error) { return encounterErrorResponse(error); }
}
