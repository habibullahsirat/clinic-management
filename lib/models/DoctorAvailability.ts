import mongoose, { Schema, Types, type Model } from "mongoose";

export interface WeeklyHours { dayOfWeek: number; startTime: string; endTime: string }
export interface UnavailableDay { date: string; reason?: string }
export interface DoctorAvailability {
  clinic: Types.ObjectId;
  doctor: Types.ObjectId;
  weeklyHours: WeeklyHours[];
  unavailableDays: UnavailableDay[];
  updatedBy: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const weeklyHoursSchema = new Schema<WeeklyHours>({
  dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
  startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
}, { _id: false });
const unavailableDaySchema = new Schema<UnavailableDay>({
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  reason: { type: String, trim: true, maxlength: 120 },
}, { _id: false });
const availabilitySchema = new Schema<DoctorAvailability>({
  clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true, immutable: true },
  doctor: { type: Schema.Types.ObjectId, ref: "Doctor", required: true, immutable: true },
  weeklyHours: { type: [weeklyHoursSchema], default: [] },
  unavailableDays: { type: [unavailableDaySchema], default: [] },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });
availabilitySchema.index({ clinic: 1, doctor: 1 }, { unique: true, name: "availability_clinic_doctor_unique" });

export const DoctorAvailabilityModel: Model<DoctorAvailability> =
  (mongoose.models.DoctorAvailability as Model<DoctorAvailability> | undefined) ?? mongoose.model<DoctorAvailability>("DoctorAvailability", availabilitySchema);
