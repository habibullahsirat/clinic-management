import { test } from "node:test";
import assert from "node:assert/strict";
import { AppointmentModel } from "@/lib/models/Appointment";
import { AppointmentSlotModel } from "@/lib/models/AppointmentSlot";
import { DoctorAvailabilityModel } from "@/lib/models/DoctorAvailability";
import { AppointmentInputError, resolveClinicLocalTime } from "@/lib/appointments/timezone";
import { validateAppointmentInput, validateAvailabilityInput } from "@/lib/appointments/validation";

test("clinic-local times resolve uniquely and reject daylight-saving gaps and repeated times", () => {
  assert.equal(resolveClinicLocalTime("2026-01-15", "09:00", "America/Los_Angeles").toISOString(), "2026-01-15T17:00:00.000Z");
  assert.throws(() => resolveClinicLocalTime("2026-03-08", "02:30", "America/Los_Angeles"), AppointmentInputError);
  assert.throws(() => resolveClinicLocalTime("2026-11-01", "01:30", "America/Los_Angeles"), AppointmentInputError);
  assert.throws(() => resolveClinicLocalTime("2026-01-15", "09:02", "UTC"), AppointmentInputError);
});

test("appointment and availability validation applies schedule bounds and weekly rules", () => {
  const patientId = "507f1f77bcf86cd799439011"; const doctorId = "507f1f77bcf86cd799439012";
  assert.equal(validateAppointmentInput({ patientId, doctorId, date: "2026-05-20", startTime: "09:00", endTime: "09:30" }).endTime, "09:30");
  assert.throws(() => validateAppointmentInput({ patientId, doctorId, date: "2026-05-20", startTime: "10:00", endTime: "09:30" }), AppointmentInputError);
  assert.throws(() => validateAvailabilityInput({ weeklyHours: [{ dayOfWeek: 1, startTime: "09:00", endTime: "17:00" }, { dayOfWeek: 1, startTime: "10:00", endTime: "11:00" }], unavailableDays: [] }), AppointmentInputError);
  assert.deepEqual(validateAvailabilityInput({ weeklyHours: [{ dayOfWeek: 1, startTime: "09:00", endTime: "17:00" }], unavailableDays: [{ date: "2026-05-21" }] }).weeklyHours.length, 1);
});

test("appointment and reservation schemas declare clinic indexes and active slot uniqueness", () => {
  assert.ok(AppointmentModel.schema.indexes().some(([fields, options]) => fields.clinic === 1 && fields.appointmentNumber === 1 && options?.unique === true));
  assert.ok(AppointmentModel.schema.indexes().some(([fields]) => fields.clinic === 1 && fields.doctor === 1 && fields.startAt === 1));
  const slotUnique = AppointmentSlotModel.schema.indexes().find(([fields, options]) => fields.clinic === 1 && fields.resourceType === 1 && fields.resourceId === 1 && fields.slotAt === 1 && options?.unique === true);
  assert.ok(slotUnique);
  assert.deepEqual(slotUnique[1]?.partialFilterExpression, { active: true });
  assert.ok(DoctorAvailabilityModel.schema.indexes().some(([fields, options]) => fields.clinic === 1 && fields.doctor === 1 && options?.unique === true));
});
