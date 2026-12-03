import mongoose, { Schema, type Model } from "mongoose";

export type LoginAttemptScope = "EMAIL" | "IP";

export interface LoginAttempt {
  bucketHash: string;
  scope: LoginAttemptScope;
  windowStartedAt: Date;
  failureCount: number;
  lastFailureAt: Date;
  blockedUntil?: Date;
  expiresAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const loginAttemptSchema = new Schema<LoginAttempt>(
  {
    bucketHash: { type: String, required: true, select: false, maxlength: 64 },
    scope: { type: String, required: true, enum: ["EMAIL", "IP"] },
    windowStartedAt: { type: Date, required: true },
    failureCount: { type: Number, required: true, min: 0, default: 0 },
    lastFailureAt: { type: Date, required: true },
    blockedUntil: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

loginAttemptSchema.index({ bucketHash: 1 }, { unique: true, name: "login_attempt_bucket_unique" });
loginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "login_attempt_expiration_ttl" });

export const LoginAttemptModel: Model<LoginAttempt> =
  (mongoose.models.LoginAttempt as Model<LoginAttempt> | undefined) ??
  mongoose.model<LoginAttempt>("LoginAttempt", loginAttemptSchema);
