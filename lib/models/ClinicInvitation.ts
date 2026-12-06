import mongoose, { Schema, Types, type Model } from "mongoose";

export const CLINIC_INVITATION_STATUSES = ["PENDING", "ACCEPTED", "REVOKED"] as const;
export const CLINIC_INVITATION_DELIVERY_STATUSES = ["PENDING", "SENT", "FAILED"] as const;

export type ClinicInvitationStatus = (typeof CLINIC_INVITATION_STATUSES)[number];
export type ClinicInvitationDeliveryStatus = (typeof CLINIC_INVITATION_DELIVERY_STATUSES)[number];

export interface ClinicInvitation {
  clinic: Types.ObjectId;
  email: string;
  role: "OWNER";
  tokenHash: string;
  expiresAt: Date;
  status: ClinicInvitationStatus;
  deliveryStatus: ClinicInvitationDeliveryStatus;
  sentAt?: Date;
  acceptedAt?: Date;
  revokedAt?: Date;
  createdBy: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const clinicInvitationSchema = new Schema<ClinicInvitation>(
  {
    clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    role: { type: String, required: true, enum: ["OWNER"], default: "OWNER" },
    tokenHash: { type: String, required: true, select: false, match: /^[a-f0-9]{64}$/ },
    expiresAt: { type: Date, required: true },
    status: { type: String, required: true, enum: CLINIC_INVITATION_STATUSES, default: "PENDING" },
    deliveryStatus: { type: String, required: true, enum: CLINIC_INVITATION_DELIVERY_STATUSES, default: "PENDING" },
    sentAt: { type: Date },
    acceptedAt: { type: Date },
    revokedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

clinicInvitationSchema.index({ tokenHash: 1 }, { unique: true, name: "clinic_invitation_token_hash_unique" });
clinicInvitationSchema.index(
  { clinic: 1, status: 1 },
  {
    unique: true,
    name: "clinic_invitation_single_pending_per_clinic",
    partialFilterExpression: { status: "PENDING" },
  },
);
clinicInvitationSchema.index({ clinic: 1, email: 1, status: 1 }, { name: "clinic_invitation_clinic_email_status_lookup" });
clinicInvitationSchema.index({ clinic: 1, status: 1, expiresAt: 1 }, { name: "clinic_invitation_clinic_status_expiry" });
clinicInvitationSchema.index({ email: 1, status: 1, expiresAt: 1 }, { name: "clinic_invitation_email_status_expiry" });

const omitTokenHash = (_document: unknown, serialized: ClinicInvitation) => {
  Reflect.deleteProperty(serialized, "tokenHash");
  return serialized;
};
clinicInvitationSchema.set("toJSON", { transform: omitTokenHash });
clinicInvitationSchema.set("toObject", { transform: omitTokenHash });

export const ClinicInvitationModel: Model<ClinicInvitation> =
  (mongoose.models.ClinicInvitation as Model<ClinicInvitation> | undefined) ??
  mongoose.model<ClinicInvitation>("ClinicInvitation", clinicInvitationSchema);
