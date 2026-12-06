import mongoose, { Schema, Types, type Model } from "mongoose";

export const APPOINTMENT_STATUSES = ["SCHEDULED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export interface Appointment {
  clinic: Types.ObjectId;
  patient: Types.ObjectId;
  doctor: Types.ObjectId;
  appointmentNumber: string;
  reason?: string;
  notes?: string;
  startAt: Date;
  endAt: Date;
  timezone: string;
  status: AppointmentStatus;
  cancellationReason?: string;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  cancelledBy?: Types.ObjectId;
  cancelledAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const appointmentSchema = new Schema<Appointment>({
  clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true, immutable: true },
  patient: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
  doctor: { type: Schema.Types.ObjectId, ref: "Doctor", required: true },
  appointmentNumber: { type: String, required: true, trim: true, immutable: true, maxlength: 32 },
  reason: { type: String, trim: true, maxlength: 160 },
  notes: { type: String, trim: true, maxlength: 3000 },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  timezone: { type: String, required: true, trim: true, maxlength: 100 },
  status: { type: String, required: true, enum: APPOINTMENT_STATUSES, default: "SCHEDULED" },
  cancellationReason: { type: String, trim: true, maxlength: 500 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  cancelledBy: { type: Schema.Types.ObjectId, ref: "User" },
  cancelledAt: { type: Date },
}, { timestamps: true });

appointmentSchema.pre("validate", function () {
  if (this.startAt && this.endAt && this.endAt <= this.startAt) this.invalidate("endAt", "Appointment end must be after start.");
});

appointmentSchema.index({ clinic: 1, appointmentNumber: 1 }, { unique: true, name: "appointment_clinic_number_unique" });
appointmentSchema.index({ clinic: 1, startAt: 1, _id: 1 }, { name: "appointment_clinic_start" });
appointmentSchema.index({ clinic: 1, doctor: 1, startAt: 1 }, { name: "appointment_doctor_start" });
appointmentSchema.index({ clinic: 1, patient: 1, startAt: 1 }, { name: "appointment_patient_start" });
appointmentSchema.index({ clinic: 1, status: 1, startAt: 1 }, { name: "appointment_status_start" });

export const AppointmentModel: Model<Appointment> =
  (mongoose.models.Appointment as Model<Appointment> | undefined) ?? mongoose.model<Appointment>("Appointment", appointmentSchema);
