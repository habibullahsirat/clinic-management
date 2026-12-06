import mongoose, { Schema, Types, type Model } from "mongoose";

export const ASSIGNMENT_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export interface PatientDoctorAssignment {
  clinic: Types.ObjectId;
  patient: Types.ObjectId;
  doctor: Types.ObjectId;
  status: AssignmentStatus;
  assignedAt: Date;
  assignedBy: Types.ObjectId;
  deactivatedAt?: Date;
  deactivatedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const assignmentSchema = new Schema<PatientDoctorAssignment>({
  clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true, immutable: true },
  patient: { type: Schema.Types.ObjectId, ref: "Patient", required: true, immutable: true },
  doctor: { type: Schema.Types.ObjectId, ref: "Doctor", required: true, immutable: true },
  status: { type: String, required: true, enum: ASSIGNMENT_STATUSES, default: "ACTIVE" },
  assignedAt: { type: Date, required: true, default: Date.now, immutable: true },
  assignedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  deactivatedAt: { type: Date },
  deactivatedBy: { type: Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

assignmentSchema.index(
  { clinic: 1, patient: 1, doctor: 1 },
  { unique: true, name: "assignment_active_patient_doctor_unique", partialFilterExpression: { status: "ACTIVE" } },
);
assignmentSchema.index({ clinic: 1, patient: 1, assignedAt: -1, _id: -1 }, { name: "assignment_patient_history" });
assignmentSchema.index({ clinic: 1, doctor: 1, assignedAt: -1, _id: -1 }, { name: "assignment_doctor_history" });

export const PatientDoctorAssignmentModel: Model<PatientDoctorAssignment> =
  (mongoose.models.PatientDoctorAssignment as Model<PatientDoctorAssignment> | undefined) ??
  mongoose.model<PatientDoctorAssignment>("PatientDoctorAssignment", assignmentSchema);
