import { connection } from "next/server";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { authJson } from "@/lib/auth/http";
import { isObjectId } from "@/lib/utils/object-id";
import { requirePatientClinicAccess } from "@/lib/patients/authorization";
import { getPatient, patientUpdateDocument } from "@/lib/patients/data";
import { patientErrorResponse, readPatientJson } from "@/lib/patients/http";
import { validatePatientUpdate } from "@/lib/patients/validation";
import { PatientModel } from "@/lib/models/Patient";

type Context = { params: Promise<{ clinicId: string; patientId: string }> };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId, patientId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(patientId)) return authJson({ error: "Patient not found." }, 404);
    await requirePatientClinicAccess(clinicId);
    const patient = await getPatient(clinicId, patientId);
    if (!patient) return authJson({ error: "Patient not found." }, 404);
    return authJson({ patient: {
      id: patient._id.toString(), patientNumber: patient.patientNumber,
      firstName: patient.firstName, lastName: patient.lastName, contactPhone: patient.contactPhone,
      email: patient.email ?? "", dateOfBirth: patient.dateOfBirth?.toISOString().slice(0, 10) ?? "",
      gender: patient.gender ?? "", address: patient.address ?? {}, emergencyContact: patient.emergencyContact ?? {},
      status: patient.status, createdAt: patient.createdAt?.toISOString() ?? "",
    } });
  } catch (error) { return patientErrorResponse(error); }
}

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId, patientId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(patientId)) return authJson({ error: "Patient not found." }, 404);
    const { user } = await requirePatientClinicAccess(clinicId);
    const body = await readPatientJson(request);
    if (typeof body === "object" && body !== null && Object.keys(body).length === 1 && "status" in body) {
      const status = (body as { status?: unknown }).status;
      if (status !== "ACTIVE" && status !== "INACTIVE") return authJson({ error: "Choose a valid patient status." }, 400);
      const result = await PatientModel.updateOne({ _id: patientId, clinic: clinicId }, { $set: { status, updatedBy: user.id } });
      return result.matchedCount ? authJson({ status }) : authJson({ error: "Patient not found." }, 404);
    }
    const input = validatePatientUpdate(body);
    const update = patientUpdateDocument(input, user.id);
    const patient = await PatientModel.findOneAndUpdate({ _id: patientId, clinic: clinicId }, update, { new: true, runValidators: true }).select("_id patientNumber").lean();
    if (!patient) return authJson({ error: "Patient not found." }, 404);
    return authJson({ patientId: patient._id.toString(), patientNumber: patient.patientNumber });
  } catch (error) { return patientErrorResponse(error); }
}
