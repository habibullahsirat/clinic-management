import mongoose, { Schema, Types, type Model } from "mongoose";

export const ENCOUNTER_STATUSES = ["DRAFT", "IN_PROGRESS", "FINALIZED"] as const;
export type EncounterStatus = (typeof ENCOUNTER_STATUSES)[number];

export interface EncounterVitalSigns {
  systolicBloodPressure?: number;
  diastolicBloodPressure?: number;
  heartRateBpm?: number;
  temperatureCelsius?: number;
  respiratoryRatePerMinute?: number;
  oxygenSaturationPercent?: number;
  heightCentimeters?: number;
  weightKilograms?: number;
}

export interface Encounter {
  clinic: Types.ObjectId;
  patient: Types.ObjectId;
  doctor: Types.ObjectId;
  appointment?: Types.ObjectId;
  encounterNumber: string;
  encounterDate: Date;
  chiefComplaint: string;
  symptoms: string[];
  medicalHistory?: string;
  examinationFindings?: string;
  vitalSigns?: EncounterVitalSigns;
  diagnoses: string[];
  assessment?: string;
  treatmentPlan?: string;
  clinicalNotes?: string;
  status: EncounterStatus;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  finalizedBy?: Types.ObjectId;
  finalizedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const vitalSignsSchema = new Schema<EncounterVitalSigns>({
  systolicBloodPressure: { type: Number, min: 40, max: 300 },
  diastolicBloodPressure: { type: Number, min: 20, max: 200 },
  heartRateBpm: { type: Number, min: 20, max: 300 },
  temperatureCelsius: { type: Number, min: 25, max: 45 },
  respiratoryRatePerMinute: { type: Number, min: 4, max: 80 },
  oxygenSaturationPercent: { type: Number, min: 50, max: 100 },
  heightCentimeters: { type: Number, min: 20, max: 250 },
  weightKilograms: { type: Number, min: 0.2, max: 500 },
}, { _id: false });

const encounterSchema = new Schema<Encounter>({
  clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true, immutable: true },
  patient: { type: Schema.Types.ObjectId, ref: "Patient", required: true, immutable: true },
  doctor: { type: Schema.Types.ObjectId, ref: "Doctor", required: true, immutable: true },
  appointment: { type: Schema.Types.ObjectId, ref: "Appointment", immutable: true },
  encounterNumber: { type: String, required: true, trim: true, immutable: true, maxlength: 32 },
  encounterDate: { type: Date, required: true, immutable: true },
  chiefComplaint: { type: String, required: true, trim: true, maxlength: 1000 },
  symptoms: { type: [{ type: String, trim: true, maxlength: 160 }], default: [] },
  medicalHistory: { type: String, trim: true, maxlength: 3000 },
  examinationFindings: { type: String, trim: true, maxlength: 5000 },
  vitalSigns: { type: vitalSignsSchema },
  diagnoses: { type: [{ type: String, trim: true, maxlength: 300 }], default: [] },
  assessment: { type: String, trim: true, maxlength: 5000 },
  treatmentPlan: { type: String, trim: true, maxlength: 5000 },
  clinicalNotes: { type: String, trim: true, maxlength: 8000 },
  status: { type: String, required: true, enum: ENCOUNTER_STATUSES, default: "DRAFT" },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  finalizedBy: { type: Schema.Types.ObjectId, ref: "User" },
  finalizedAt: { type: Date },
}, { timestamps: true });

encounterSchema.index({ clinic: 1, encounterNumber: 1 }, { unique: true, name: "encounter_clinic_number_unique" });
encounterSchema.index({ clinic: 1, patient: 1, encounterDate: -1, _id: -1 }, { name: "encounter_patient_date" });
encounterSchema.index({ clinic: 1, doctor: 1, encounterDate: -1, _id: -1 }, { name: "encounter_doctor_date" });
encounterSchema.index({ clinic: 1, appointment: 1 }, { unique: true, name: "encounter_appointment_unique", partialFilterExpression: { appointment: { $type: "objectId" } } });
encounterSchema.index({ clinic: 1, status: 1, encounterDate: -1 }, { name: "encounter_status_date" });

export const EncounterModel: Model<Encounter> =
  (mongoose.models.Encounter as Model<Encounter> | undefined) ?? mongoose.model<Encounter>("Encounter", encounterSchema);
