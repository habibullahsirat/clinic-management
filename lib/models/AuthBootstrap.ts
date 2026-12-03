import mongoose, { Schema, Types, type Model } from "mongoose";

export interface AuthBootstrap {
  _id: "INITIAL_PLATFORM_ADMIN";
  user: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const authBootstrapSchema = new Schema<AuthBootstrap>(
  {
    _id: { type: String, required: true, enum: ["INITIAL_PLATFORM_ADMIN"] },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, versionKey: false },
);

export const AuthBootstrapModel: Model<AuthBootstrap> =
  (mongoose.models.AuthBootstrap as Model<AuthBootstrap> | undefined) ??
  mongoose.model<AuthBootstrap>("AuthBootstrap", authBootstrapSchema);
