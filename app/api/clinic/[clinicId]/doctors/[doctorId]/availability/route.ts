import { connection } from "next/server";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { requireAppointmentAccess } from "@/lib/appointments/authorization";
import { appointmentErrorResponse, readAppointmentJson } from "@/lib/appointments/http";
import { getDoctorAvailability, saveDoctorAvailability } from "@/lib/appointments/data";
import { validateAvailabilityInput } from "@/lib/appointments/validation";
import { isObjectId } from "@/lib/utils/object-id";

type Context = { params: Promise<{ clinicId: string; doctorId: string }> };
function availabilityDto(value: NonNullable<Awaited<ReturnType<typeof getDoctorAvailability>>>) {
  return {
    weeklyHours: value.weeklyHours.map((item) => ({ dayOfWeek: item.dayOfWeek, startTime: item.startTime, endTime: item.endTime })),
    unavailableDays: value.unavailableDays.map((item) => ({ date: item.date, reason: item.reason ?? "" })),
    updatedAt: value.updatedAt?.toISOString() ?? "",
  };
}

export async function GET(_request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    const { clinicId, doctorId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(doctorId)) return authJson({ error: "Doctor not found." }, 404);
    const access = await requireAppointmentAccess(clinicId, "read");
    if (access.doctorScopeId && access.doctorScopeId !== doctorId) return authJson({ error: "Doctor not found." }, 404);
    const availability = await getDoctorAvailability(clinicId, doctorId);
    return availability ? authJson({ availability: availabilityDto(availability) }) : authJson({ error: "Doctor not found." }, 404);
  } catch (error) { return appointmentErrorResponse(error); }
}

export async function PUT(request: Request, { params }: Context): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const { clinicId, doctorId } = await params;
    if (!isObjectId(clinicId) || !isObjectId(doctorId)) return authJson({ error: "Doctor not found." }, 404);
    const access = await requireAppointmentAccess(clinicId, "manage");
    if (!access.canManageAvailability) return authJson({ error: "You cannot manage doctor availability." }, 403);
    const availability = await saveDoctorAvailability(clinicId, doctorId, access.user.id, validateAvailabilityInput(await readAppointmentJson(request)));
    return availability ? authJson({ availability: availabilityDto(availability) }) : authJson({ error: "Doctor not found." }, 404);
  } catch (error) { return appointmentErrorResponse(error); }
}
