import mongoose, { Schema, type Model } from "mongoose";

export interface User {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  platformRole: "PLATFORM_ADMIN" | "USER";
  lastLoginAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const userSchema = new Schema<User>(
  {
    firstName: { type: String, required: true, trim: true, maxlength: 100 },
    lastName: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, trim: true, maxlength: 40 },
    avatar: { type: String, trim: true, maxlength: 2048 },
    isActive: { type: Boolean, required: true, default: true },
    platformRole: { type: String, required: true, enum: ["PLATFORM_ADMIN", "USER"], default: "USER" },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true, name: "user_email_unique" });
const omitPasswordHash = (_document: unknown, serialized: User) => {
  Reflect.deleteProperty(serialized, "passwordHash");
  return serialized;
};
userSchema.set("toJSON", { transform: omitPasswordHash });
userSchema.set("toObject", { transform: omitPasswordHash });

export const UserModel: Model<User> =
  (mongoose.models.User as Model<User> | undefined) ?? mongoose.model<User>("User", userSchema);
