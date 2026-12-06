import mongoose, { Schema, Types, type Model } from "mongoose";

export const DOCTOR_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type DoctorStatus = (typeof DOCTOR_STATUSES)[number];

export interface Doctor {
  clinic: Types.ObjectId;
  doctorNumber: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  specialization: string;
  qualifications: string[];
  licenseNumber?: string;
  experienceYears: number;
  professionalBio?: string;
  user?: Types.ObjectId;
  status: DoctorStatus;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const doctorSchema = new Schema<Doctor>({
  clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true, immutable: true },
  doctorNumber: { type: String, required: true, trim: true, immutable: true, maxlength: 32 },
  firstName: { type: String, required: true, trim: true, maxlength: 100 },
  lastName: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, required: true, trim: true, maxlength: 40 },
  specialization: { type: String, required: true, trim: true, maxlength: 120 },
  qualifications: {
    type: [{ type: String, trim: true, maxlength: 120 }], required: true, default: undefined,
    validate: { validator: (value: string[]) => Array.isArray(value) && value.length > 0, message: "At least one qualification is required." },
  },
  licenseNumber: { type: String, trim: true, maxlength: 40 },
  experienceYears: { type: Number, required: true, min: 0, max: 80, validate: { validator: Number.isInteger, message: "Experience years must be an integer." } },
  professionalBio: { type: String, trim: true, maxlength: 3000 },
  user: { type: Schema.Types.ObjectId, ref: "User" },
  status: { type: String, required: true, enum: DOCTOR_STATUSES, default: "ACTIVE" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

doctorSchema.index({ clinic: 1, doctorNumber: 1 }, { unique: true, name: "doctor_clinic_number_unique" });
doctorSchema.index({ clinic: 1, status: 1, createdAt: -1, _id: -1 }, { name: "doctor_clinic_status_created_id" });
doctorSchema.index({ clinic: 1, createdAt: -1, _id: -1 }, { name: "doctor_clinic_created" });
doctorSchema.index({ clinic: 1, firstName: 1, lastName: 1 }, { name: "doctor_clinic_name_lookup" });
doctorSchema.index({ clinic: 1, specialization: 1 }, { name: "doctor_clinic_specialization_lookup" });
doctorSchema.index({ clinic: 1, email: 1 }, { name: "doctor_clinic_email_lookup" });
doctorSchema.index(
  { clinic: 1, user: 1 },
  { unique: true, name: "doctor_clinic_user_unique", partialFilterExpression: { user: { $type: "objectId" } } },
);

export const DoctorModel: Model<Doctor> =
  (mongoose.models.Doctor as Model<Doctor> | undefined) ?? mongoose.model<Doctor>("Doctor", doctorSchema);
