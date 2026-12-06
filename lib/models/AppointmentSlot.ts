import mongoose, { Schema, Types, type Model } from "mongoose";

export const APPOINTMENT_RESOURCE_TYPES = ["DOCTOR", "PATIENT"] as const;
export type AppointmentResourceType = (typeof APPOINTMENT_RESOURCE_TYPES)[number];
export interface AppointmentSlot {
  clinic: Types.ObjectId;
  appointment: Types.ObjectId;
  resourceType: AppointmentResourceType;
  resourceId: Types.ObjectId;
  slotAt: Date;
  active: boolean;
}
const appointmentSlotSchema = new Schema<AppointmentSlot>({
  clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true, immutable: true },
  appointment: { type: Schema.Types.ObjectId, ref: "Appointment", required: true, immutable: true },
  resourceType: { type: String, required: true, enum: APPOINTMENT_RESOURCE_TYPES, immutable: true },
  resourceId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  slotAt: { type: Date, required: true, immutable: true },
  active: { type: Boolean, required: true, default: true },
});
appointmentSlotSchema.index(
  { clinic: 1, resourceType: 1, resourceId: 1, slotAt: 1 },
  { unique: true, name: "appointment_resource_slot_active_unique", partialFilterExpression: { active: true } },
);
appointmentSlotSchema.index({ appointment: 1, active: 1 }, { name: "appointment_slots_by_appointment" });
export const AppointmentSlotModel: Model<AppointmentSlot> =
  (mongoose.models.AppointmentSlot as Model<AppointmentSlot> | undefined) ?? mongoose.model<AppointmentSlot>("AppointmentSlot", appointmentSlotSchema);
