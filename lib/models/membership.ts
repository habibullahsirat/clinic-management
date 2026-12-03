import mongoose, { Schema, Types, type Model } from "mongoose";

export const MEMBERSHIP_ROLES = ["OWNER", "MANAGER", "DOCTOR", "RECEPTIONIST", "STAFF"] as const;
export const MEMBERSHIP_STATUSES = ["ACTIVE", "INVITED", "SUSPENDED"] as const;

export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export interface Membership {
  user: Types.ObjectId;
  clinic: Types.ObjectId;
  role: MembershipRole;
  status: MembershipStatus;
  joinedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const membershipSchema = new Schema<Membership>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    clinic: { type: Schema.Types.ObjectId, ref: "Clinic", required: true },
    role: { type: String, required: true, enum: MEMBERSHIP_ROLES },
    status: { type: String, required: true, enum: MEMBERSHIP_STATUSES },
    joinedAt: { type: Date },
  },
  { timestamps: true },
);

membershipSchema.index({ user: 1, clinic: 1 }, { unique: true, name: "membership_user_clinic_unique" });
membershipSchema.index({ clinic: 1, status: 1 }, { name: "membership_clinic_status_lookup" });
membershipSchema.index({ user: 1, status: 1 }, { name: "membership_user_status_lookup" });

export const MembershipModel: Model<Membership> =
  (mongoose.models.Membership as Model<Membership> | undefined) ??
  mongoose.model<Membership>("Membership", membershipSchema);
