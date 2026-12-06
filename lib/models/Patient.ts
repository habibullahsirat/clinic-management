import mongoose, { Schema, Types, type Model } from "mongoose";

export const PATIENT_GENDERS = ["FEMALE", "MALE", "NON_BINARY", "SELF_DESCRIBED", "PREFER_NOT_TO_SAY"] as const;
export const PATIENT_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type PatientGender = (typeof PATIENT_GENDERS)[number];
export type PatientStatus = (typeof PATIENT_STATUSES)[number];

export interface PatientAddress {
  line1?: string;
  line2?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
}

export interface PatientEmergencyContact {
  name?: string;
  relationship?: string;
  phone?: string;
}

export interface Patient {
  clinic: Types.ObjectId;
  patientNumber: string;
  firstName: string;
  lastName: string;
  contactPhone: string;
  email?: string;
  dateOfBirth?: Date;
  gender?: PatientGender;
  address?: PatientAddress;
  emergencyContact?: PatientEmergencyContact;
  status: PatientStatus;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const addressSchema = new Schema<PatientAddress>({
  line1: { type: String, trim: true, maxlength: 200 },
  line2: { type: String, trim: true, maxlength: 200 },
  city: { type: String, trim: true, maxlength: 120 },
  region: { type: String, trim: true, maxlength: 120 },
  postalCode: { type: String, trim: true, maxlength: 24 },
  country: { type: String, trim: true, maxlength: 120 },
}, { _id: false });

const emergencyContactSchema = new Schema<PatientEmergencyContact>({
  name: { type: String, trim: true, maxlength: 160 },
  relationship: { type: String, trim: true, maxlength: 80 },
  phone: { type: String, trim: true, maxlength: 40 },
}, { _id: false });

const patientSchema = new Schema<Patient>({
  clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true, immutable: true },
  patientNumber: { type: String, required: true, trim: true, immutable: true, maxlength: 32 },
  firstName: { type: String, required: true, trim: true, maxlength: 100 },
  lastName: { type: String, required: true, trim: true, maxlength: 100 },
  contactPhone: { type: String, required: true, trim: true, maxlength: 40 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  dateOfBirth: { type: Date, validate: { validator: (value: Date | undefined) => !value || value.getTime() <= Date.now(), message: "Date of birth cannot be in the future." } },
  gender: { type: String, enum: PATIENT_GENDERS },
  address: { type: addressSchema },
  emergencyContact: { type: emergencyContactSchema },
  status: { type: String, required: true, enum: PATIENT_STATUSES, default: "ACTIVE" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

patientSchema.index({ clinic: 1, patientNumber: 1 }, { unique: true, name: "patient_clinic_number_unique" });
patientSchema.index({ clinic: 1, status: 1, createdAt: -1, _id: -1 }, { name: "patient_clinic_status_created_id" });
patientSchema.index({ clinic: 1, createdAt: -1, _id: -1 }, { name: "patient_clinic_created" });
patientSchema.index({ clinic: 1, firstName: 1, lastName: 1 }, { name: "patient_clinic_name_lookup" });
patientSchema.index({ clinic: 1, contactPhone: 1 }, { name: "patient_clinic_phone_lookup" });
patientSchema.index({ clinic: 1, email: 1 }, { name: "patient_clinic_email_lookup" });

export const PatientModel: Model<Patient> =
  (mongoose.models.Patient as Model<Patient> | undefined) ?? mongoose.model<Patient>("Patient", patientSchema);
