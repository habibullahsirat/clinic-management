import { connection } from "next/server";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { getDoctor, setDoctorStatus, updateDoctor } from "@/lib/doctors/data";
import { doctorErrorResponse, readDoctorJson } from "@/lib/doctors/http";
import { requireDoctorClinicAccess } from "@/lib/doctors/authorization";
import { validateDoctorUpdate } from "@/lib/doctors/validation";
import { isObjectId } from "@/lib/utils/object-id";

type Context = { params: Promise<{ clinicId: string; doctorId: string }> };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId, doctorId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(doctorId)) return authJson({ error: "Doctor not found." }, 404);
    await requireDoctorClinicAccess(clinicId, "read");
    const doctor = await getDoctor(clinicId, doctorId);
    return doctor ? authJson({ doctor }) : authJson({ error: "Doctor not found." }, 404);
  } catch (error) { return doctorErrorResponse(error); }
}

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId, doctorId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(doctorId)) return authJson({ error: "Doctor not found." }, 404);
    const { user } = await requireDoctorClinicAccess(clinicId, "manage");
    const body = await readDoctorJson(request);
    if (typeof body === "object" && body !== null && !Array.isArray(body) && Object.keys(body).length === 1 && "status" in body) {
      const status = (body as { status?: unknown }).status;
      if (status !== "ACTIVE" && status !== "INACTIVE") return authJson({ error: "Choose a valid doctor status." }, 400);
      const result = await setDoctorStatus(clinicId, doctorId, user.id, status);
      return result.matchedCount ? authJson({ status }) : authJson({ error: "Doctor not found." }, 404);
    }
    const input = validateDoctorUpdate(body);
    const doctor = await updateDoctor(clinicId, doctorId, user.id, input);
    return doctor ? authJson({ doctorId: doctor._id.toString(), doctorNumber: doctor.doctorNumber }) : authJson({ error: "Doctor not found." }, 404);
  } catch (error) { return doctorErrorResponse(error); }
}
