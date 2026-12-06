import { connection } from "next/server";
import { APPOINTMENT_STATUSES } from "@/lib/models/Appointment";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { requireAppointmentAccess } from "@/lib/appointments/authorization";
import { appointmentErrorResponse, readAppointmentJson } from "@/lib/appointments/http";
import { createAppointment, listAppointments } from "@/lib/appointments/data";
import { validateAppointmentInput } from "@/lib/appointments/validation";
import { isObjectId } from "@/lib/utils/object-id";

type Context = { params: Promise<{ clinicId: string }> };

export async function GET(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId } = await params;
    if (!isObjectId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    const access = await requireAppointmentAccess(clinicId, "read");
    const url = new URL(request.url);
    const pageText = url.searchParams.get("page") ?? "1";
    const search = url.searchParams.get("q")?.trim() ?? "";
    const status = url.searchParams.get("status") ?? "all";
    const fromText = url.searchParams.get("from"); const toText = url.searchParams.get("to");
    if (!/^\d{1,7}$/.test(pageText) || search.length > 100 || (status !== "all" && !APPOINTMENT_STATUSES.includes(status as (typeof APPOINTMENT_STATUSES)[number]))) return authJson({ error: "Invalid appointment filters." }, 400);
    const from = fromText ? new Date(fromText) : undefined; const to = toText ? new Date(toText) : undefined;
    if ((fromText && Number.isNaN(from?.getTime())) || (toText && Number.isNaN(to?.getTime())) || (from && to && from >= to)) return authJson({ error: "Invalid appointment date range." }, 400);
    const result = await listAppointments({ clinicId, page: Math.max(1, Number(pageText)), search, status, from, to, doctorScopeId: access.doctorScopeId });
    return authJson(result);
  } catch (error) { return appointmentErrorResponse(error); }
}

export async function POST(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId } = await params;
    if (!isObjectId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    const { user } = await requireAppointmentAccess(clinicId, "manage");
    const input = validateAppointmentInput(await readAppointmentJson(request));
    const appointmentId = await createAppointment(clinicId, user.id, input);
    return authJson({ appointmentId }, 201);
  } catch (error) { return appointmentErrorResponse(error); }
}

