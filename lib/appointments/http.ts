import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { authErrorResponse, authJson } from "@/lib/auth/http";
import { toDatabaseError } from "@/lib/database-errors";
import { AppointmentConflictError, AppointmentNotFoundError } from "@/lib/appointments/data";
import { AppointmentInputError } from "@/lib/appointments/timezone";

export async function readAppointmentJson(request: Request): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") throw new AppointmentInputError("Send appointment details as JSON.");
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 16_384) throw new AppointmentInputError("The request is too large.");
  try { return await request.json() as unknown; }
  catch { throw new AppointmentInputError("Enter valid JSON appointment details."); }
}

export function appointmentErrorResponse(error: unknown): Response {
  if (error instanceof AuthError) return authErrorResponse(error);
  if (error instanceof AppointmentInputError) return authJson({ error: error.message }, 400);
  if (error instanceof AppointmentNotFoundError) return authJson({ error: "Appointment or clinic record not found." }, 404);
  if (error instanceof AppointmentConflictError) return authJson({ error: error.message }, 409);
  const databaseError = toDatabaseError(error);
  if (databaseError.code === "DUPLICATE_KEY") return authJson({ error: "That appointment time is no longer available." }, 409);
  if (databaseError.code === "VALIDATION_FAILED") return authJson({ error: "Check the appointment details and try again." }, 400);
  if (databaseError.code === "DATABASE_UNAVAILABLE" || databaseError.code === "MISSING_CONFIGURATION") return authJson({ error: "Appointment scheduling is temporarily unavailable." }, 503);
  console.error("Appointment request failed:", databaseError.code);
  return authJson({ error: "The appointment request could not be completed." }, 500);
}
