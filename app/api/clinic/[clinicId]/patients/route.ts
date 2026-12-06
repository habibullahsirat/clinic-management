import { connection } from "next/server";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { authJson } from "@/lib/auth/http";
import { isObjectId } from "@/lib/utils/object-id";
import { requirePatientClinicAccess } from "@/lib/patients/authorization";
import { createPatient, listPatients } from "@/lib/patients/data";
import { patientErrorResponse, readPatientJson } from "@/lib/patients/http";
import { validatePatientInput } from "@/lib/patients/validation";

type Context = { params: Promise<{ clinicId: string }> };

export async function GET(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId } = await params;
    if (!isObjectId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    await requirePatientClinicAccess(clinicId);
    const url = new URL(request.url);
    const pageText = url.searchParams.get("page") ?? "1";
    const statusText = url.searchParams.get("status") ?? "all";
    const search = (url.searchParams.get("q") ?? "").trim();
    if (!/^\d{1,7}$/.test(pageText) || !["all", "active", "inactive"].includes(statusText) || search.length > 100) {
      return authJson({ error: "Invalid patient filters." }, 400);
    }
    const result = await listPatients({ clinicId, page: Math.max(1, Number(pageText)), status: statusText as "all" | "active" | "inactive", search });
    return authJson(result);
  } catch (error) { return patientErrorResponse(error); }
}

export async function POST(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId } = await params;
    if (!isObjectId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    const { user } = await requirePatientClinicAccess(clinicId);
    const input = validatePatientInput(await readPatientJson(request));
    const patient = await createPatient(clinicId, user.id, input);
    return authJson({ patientId: patient._id.toString(), patientNumber: patient.patientNumber }, 201);
  } catch (error) { return patientErrorResponse(error); }
}
