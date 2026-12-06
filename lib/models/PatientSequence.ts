import mongoose, { Schema, Types, type Model } from "mongoose";

export interface PatientSequence {
  clinic: Types.ObjectId;
  key: "patientNumber" | "doctorNumber" | "appointmentNumber" | "encounterNumber";
  value: number;
}

const patientSequenceSchema = new Schema<PatientSequence>(
  {
    clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true },
    key: { type: String, required: true, enum: ["patientNumber", "doctorNumber", "appointmentNumber", "encounterNumber"] },
    value: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

patientSequenceSchema.index({ clinic: 1, key: 1 }, { unique: true, name: "patient_sequence_clinic_key_unique" });

export const PatientSequenceModel: Model<PatientSequence> =
  (mongoose.models.PatientSequence as Model<PatientSequence> | undefined) ??
  mongoose.model<PatientSequence>("PatientSequence", patientSequenceSchema);
