import "server-only";

import { isObjectId } from "@/lib/utils/object-id";
import { AppointmentInputError, validateLocalDate, validateLocalTime } from "@/lib/appointments/timezone";

export interface AppointmentInput {
  patientId: string; doctorId: string; date: string; startTime: string; endTime: string; reason?: string; notes?: string;
}
function text(value: unknown, label: string, max: number, optional = false): string | undefined {
  if (value === undefined && optional) return undefined;
  if (typeof value !== "string") throw new AppointmentInputError(`${label} must be text.`);
  const normalized = value.trim();
  if (!normalized && optional) return undefined;
  if (!normalized || normalized.length > max) throw new AppointmentInputError(`${label} is required and must be at most ${max} characters.`);
  return normalized;
}

export function validateAppointmentInput(value: unknown): AppointmentInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new AppointmentInputError("Enter valid appointment details.");
  const fields = value as Record<string, unknown>;
  if (!isObjectId(fields.patientId) || !isObjectId(fields.doctorId)) throw new AppointmentInputError("Select a valid patient and doctor.");
  const date = validateLocalDate(fields.date);
  const startTime = validateLocalTime(fields.startTime);
  const endTime = validateLocalTime(fields.endTime);
  if (endTime <= startTime) throw new AppointmentInputError("End time must be later than start time on the same day.");
  if (Number(endTime.slice(0, 2)) * 60 + Number(endTime.slice(3)) - Number(startTime.slice(0, 2)) * 60 - Number(startTime.slice(3)) > 12 * 60) {
    throw new AppointmentInputError("Appointments cannot be longer than 12 hours.");
  }
  const keys = ["patientId", "doctorId", "date", "startTime", "endTime", "reason", "notes"];
  if (Object.keys(fields).some((key) => !keys.includes(key))) throw new AppointmentInputError("The appointment includes unsupported fields.");
  return {
    patientId: fields.patientId, doctorId: fields.doctorId, date, startTime, endTime,
    reason: text(fields.reason, "Reason", 160, true), notes: text(fields.notes, "Notes", 3000, true),
  };
}

export interface AvailabilityInput { weeklyHours: Array<{ dayOfWeek: number; startTime: string; endTime: string }>; unavailableDays: Array<{ date: string; reason?: string }> }
export function validateAvailabilityInput(value: unknown): AvailabilityInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new AppointmentInputError("Enter valid availability.");
  const fields = value as Record<string, unknown>;
  if (Object.keys(fields).some((key) => key !== "weeklyHours" && key !== "unavailableDays")) throw new AppointmentInputError("Availability contains unsupported fields.");
  if (!Array.isArray(fields.weeklyHours) || fields.weeklyHours.length > 7 || !Array.isArray(fields.unavailableDays) || fields.unavailableDays.length > 100) throw new AppointmentInputError("Enter valid weekly hours and days off.");
  const seen = new Set<number>();
  const weeklyHours = fields.weeklyHours.map((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) throw new AppointmentInputError("Enter valid weekly hours.");
    const row = item as Record<string, unknown>;
    const day = row.dayOfWeek;
    if (typeof day !== "number" || !Number.isInteger(day) || day < 0 || day > 6 || seen.has(day)) throw new AppointmentInputError("Each weekday can have only one working-hours range.");
    seen.add(day);
    const startTime = validateLocalTime(row.startTime);
    const endTime = validateLocalTime(row.endTime);
    if (endTime <= startTime) throw new AppointmentInputError("Working-hours end must be later than start.");
    return { dayOfWeek: day, startTime, endTime };
  });
  const days = new Set<string>();
  const unavailableDays = fields.unavailableDays.map((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) throw new AppointmentInputError("Enter valid unavailable dates.");
    const row = item as Record<string, unknown>;
    const date = validateLocalDate(row.date);
    if (days.has(date)) throw new AppointmentInputError("A date may be listed only once.");
    days.add(date);
    return { date, reason: text(row.reason, "Day-off note", 120, true) };
  });
  return { weeklyHours: weeklyHours.sort((a, b) => a.dayOfWeek - b.dayOfWeek), unavailableDays: unavailableDays.sort((a, b) => a.date.localeCompare(b.date)) };
}
