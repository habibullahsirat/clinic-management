import mongoose, { Schema, Types, type Model } from "mongoose";

export interface Session {
  user: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  lastActivityAt: Date;
  userAgent?: string;
  ipHash?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const sessionSchema = new Schema<Session>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tokenHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true },
    lastActivityAt: { type: Date, required: true },
    userAgent: { type: String, trim: true, maxlength: 512 },
    ipHash: { type: String, select: false, maxlength: 64 },
  },
  { timestamps: true },
);

function omitSessionSecrets(_document: unknown, serialized: Session) {
  Reflect.deleteProperty(serialized, "tokenHash");
  Reflect.deleteProperty(serialized, "ipHash");
  return serialized;
}

sessionSchema.set("toJSON", { transform: omitSessionSecrets });
sessionSchema.set("toObject", { transform: omitSessionSecrets });

sessionSchema.index({ tokenHash: 1 }, { unique: true, name: "session_token_hash_unique" });
sessionSchema.index({ user: 1 }, { name: "session_user_lookup" });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "session_expiration_ttl" });

export const SessionModel: Model<Session> =
  (mongoose.models.Session as Model<Session> | undefined) ?? mongoose.model<Session>("Session", sessionSchema);
