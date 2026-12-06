import { connection } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { setClinicActive } from "@/lib/clinics/data";
import { clinicErrorResponse, readClinicJson } from "@/lib/clinics/http";
import { ClinicInputError, validateClinicId } from "@/lib/clinics/validation";

type RouteContext = { params: Promise<{ clinicId: string }> };

export async function PATCH(request: Request, { params }: RouteContext): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    await requirePlatformAdmin();
    const { clinicId } = await params;
    if (!validateClinicId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    const body = await readClinicJson(request);
    if (typeof body !== "object" || body === null || Array.isArray(body) || typeof Reflect.get(body, "isActive") !== "boolean") {
      throw new ClinicInputError();
    }
    const isActive = Reflect.get(body, "isActive") as boolean;
    const found = await setClinicActive(clinicId, isActive);
    return found ? authJson({ isActive }) : authJson({ error: "Clinic not found." }, 404);
  } catch (error) {
    return clinicErrorResponse(error);
  }
}
