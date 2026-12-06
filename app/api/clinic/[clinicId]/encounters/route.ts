import { connection } from "next/server";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { encounterErrorResponse, readEncounterJson } from "@/lib/encounters/http";
import { requireClinicalAccess } from "@/lib/encounters/authorization";
import { createEncounter, listClinicEncounters } from "@/lib/encounters/data";
import { validateEncounterCreateInput } from "@/lib/encounters/validation";
import { isObjectId } from "@/lib/utils/object-id";

type Context = { params: Promise<{ clinicId: string }> };

export async function GET(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId } = await params;
    if (!isObjectId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    const access = await requireClinicalAccess(clinicId, "read");
    const url = new URL(request.url); const pageText = url.searchParams.get("page") ?? "1"; const search = (url.searchParams.get("q") ?? "").trim();
    if (!/^\d{1,7}$/.test(pageText) || search.length > 100) return authJson({ error: "Invalid encounter filters." }, 400);
    return authJson(await listClinicEncounters(clinicId, Math.max(1, Number(pageText)), access.doctorId, search));
  } catch (error) { return encounterErrorResponse(error); }
}

export async function POST(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId } = await params;
    if (!isObjectId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    const { user, doctorId } = await requireClinicalAccess(clinicId, "write");
    if (!doctorId) return authJson({ error: "Encounter creation requires an authorized doctor account." }, 403);
    const input = validateEncounterCreateInput(await readEncounterJson(request));
    const encounterId = await createEncounter(clinicId, doctorId, user.id, input);
    return encounterId ? authJson({ encounterId }, 201) : authJson({ error: "The eligible patient, doctor, or appointment was not found." }, 404);
  } catch (error) { return encounterErrorResponse(error); }
}
