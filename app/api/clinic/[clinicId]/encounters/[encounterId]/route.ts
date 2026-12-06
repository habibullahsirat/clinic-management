import { connection } from "next/server";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { requireClinicalAccess } from "@/lib/encounters/authorization";
import { encounterErrorResponse, readEncounterJson } from "@/lib/encounters/http";
import { getEncounter, updateEncounter } from "@/lib/encounters/data";
import { validateEncounterUpdateInput } from "@/lib/encounters/validation";
import { isObjectId } from "@/lib/utils/object-id";

type Context = { params: Promise<{ clinicId: string; encounterId: string }> };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId, encounterId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(encounterId)) return authJson({ error: "Encounter not found." }, 404);
    const access = await requireClinicalAccess(clinicId, "read");
    const encounter = await getEncounter(clinicId, encounterId, access.doctorId);
    return encounter ? authJson({ encounter }) : authJson({ error: "Encounter not found." }, 404);
  } catch (error) { return encounterErrorResponse(error); }
}

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId, encounterId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(encounterId)) return authJson({ error: "Encounter not found." }, 404);
    const { user, doctorId } = await requireClinicalAccess(clinicId, "write");
    if (!doctorId) return authJson({ error: "Encounter editing requires an authorized doctor account." }, 403);
    const input = validateEncounterUpdateInput(await readEncounterJson(request));
    const result = await updateEncounter(clinicId, encounterId, doctorId, user.id, input);
    return result ? authJson({ encounterId: result._id.toString(), status: result.status, updatedAt: result.updatedAt?.toISOString() ?? "" }) : authJson({ error: "Encounter not found or no longer editable." }, 404);
  } catch (error) { return encounterErrorResponse(error); }
}
