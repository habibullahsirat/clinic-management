import { connection } from "next/server";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { doctorErrorResponse, readDoctorJson } from "@/lib/doctors/http";
import { createDoctor, listDoctors } from "@/lib/doctors/data";
import { requireDoctorClinicAccess } from "@/lib/doctors/authorization";
import { validateDoctorInput } from "@/lib/doctors/validation";
import { isObjectId } from "@/lib/utils/object-id";

type Context = { params: Promise<{ clinicId: string }> };

export async function GET(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId } = await params;
    if (!isObjectId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    await requireDoctorClinicAccess(clinicId, "read");
    const url = new URL(request.url);
    const pageText = url.searchParams.get("page") ?? "1";
    const status = url.searchParams.get("status") ?? "all";
    const search = (url.searchParams.get("q") ?? "").trim();
    if (!/^\d{1,7}$/.test(pageText) || !["all", "active", "inactive"].includes(status) || search.length > 100) return authJson({ error: "Invalid doctor filters." }, 400);
    return authJson(await listDoctors({ clinicId, page: Math.max(1, Number(pageText)), status: status as "all" | "active" | "inactive", search }));
  } catch (error) { return doctorErrorResponse(error); }
}

export async function POST(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId } = await params;
    if (!isObjectId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    const { user } = await requireDoctorClinicAccess(clinicId, "manage");
    const input = validateDoctorInput(await readDoctorJson(request));
    const doctor = await createDoctor(clinicId, user.id, input);
    return authJson({ doctorId: doctor._id.toString(), doctorNumber: doctor.doctorNumber }, 201);
  } catch (error) { return doctorErrorResponse(error); }
}
