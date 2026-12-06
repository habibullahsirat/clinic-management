import { connection } from "next/server";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { requireAppointmentAccess } from "@/lib/appointments/authorization";
import { appointmentErrorResponse, readAppointmentJson } from "@/lib/appointments/http";
import { getAppointment, rescheduleAppointment, transitionAppointment } from "@/lib/appointments/data";
import { validateAppointmentInput } from "@/lib/appointments/validation";
import { isObjectId } from "@/lib/utils/object-id";
import { APPOINTMENT_STATUSES, type AppointmentStatus } from "@/lib/models/Appointment";
import { AppointmentInputError } from "@/lib/appointments/timezone";

type Context = { params: Promise<{ clinicId: string; appointmentId: string }> };

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId, appointmentId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(appointmentId)) return authJson({ error: "Appointment not found." }, 404);
    const access = await requireAppointmentAccess(clinicId, "read");
    const appointment = await getAppointment(clinicId, appointmentId, access.doctorScopeId);
    return appointment ? authJson({ appointment }) : authJson({ error: "Appointment not found." }, 404);
  } catch (error) { return appointmentErrorResponse(error); }
}

export async function PATCH(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId, appointmentId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(appointmentId)) return authJson({ error: "Appointment not found." }, 404);
    const { user } = await requireAppointmentAccess(clinicId, "manage");
    const body = await readAppointmentJson(request);
    if (typeof body !== "object" || body === null || Array.isArray(body) || typeof (body as { action?: unknown }).action !== "string") throw new AppointmentInputError("Choose a valid appointment action.");
    const fields = body as Record<string, unknown>;
    if (fields.action === "RESCHEDULE") {
      const reschedule = { ...fields };
      delete reschedule.action;
      const updated = await rescheduleAppointment(clinicId, appointmentId, user.id, validateAppointmentInput(reschedule));
      return authJson(updated);
    }
    if (fields.action === "STATUS") {
      if (Object.keys(fields).some((key) => !["action", "status", "cancellationReason"].includes(key))) throw new AppointmentInputError("Unsupported appointment status fields.");
      const status = fields.status;
      if (typeof status !== "string" || !APPOINTMENT_STATUSES.includes(status as AppointmentStatus) || status === "SCHEDULED") throw new AppointmentInputError("Choose a valid appointment status.");
      const reason = fields.cancellationReason;
      if (reason !== undefined && (typeof reason !== "string" || reason.trim().length > 500)) throw new AppointmentInputError("Cancellation note must be at most 500 characters.");
      return authJson(await transitionAppointment(clinicId, appointmentId, user.id, status as AppointmentStatus, typeof reason === "string" ? reason.trim() : undefined));
    }
    throw new AppointmentInputError("Choose a valid appointment action.");
  } catch (error) { return appointmentErrorResponse(error); }
}
