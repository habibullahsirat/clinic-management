import mongoose, { Schema, type Model } from "mongoose";

export interface ClinicAddress {
  line1: string;
  line2?: string;
  city: string;
  region?: string;
  postalCode: string;
  country: string;
}

export interface ClinicSettings {
  locale?: string;
  dateFormat?: string;
  timeFormat?: "12h" | "24h";
}

export interface Clinic {
  name: string;
  slug: string;
  email: string;
  phone: string;
  address: ClinicAddress;
  logo?: string;
  timezone: string;
  currency: string;
  isActive: boolean;
  settings: ClinicSettings;
  createdAt?: Date;
  updatedAt?: Date;
}

const addressSchema = new Schema<ClinicAddress>(
  {
    line1: { type: String, required: true, trim: true, maxlength: 200 },
    line2: { type: String, trim: true, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 120 },
    region: { type: String, trim: true, maxlength: 120 },
    postalCode: { type: String, required: true, trim: true, maxlength: 24 },
    country: { type: String, required: true, trim: true, maxlength: 120 },
  },
  { _id: false },
);

const settingsSchema = new Schema<ClinicSettings>(
  {
    locale: { type: String, trim: true, maxlength: 35 },
    dateFormat: { type: String, trim: true, maxlength: 40 },
    timeFormat: { type: String, enum: ["12h", "24h"] },
  },
  { _id: false },
);

const clinicSchema = new Schema<Clinic>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      maxlength: 100,
    },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    address: { type: addressSchema, required: true },
    logo: { type: String, trim: true, maxlength: 2048 },
    timezone: { type: String, required: true, trim: true, maxlength: 100 },
    currency: { type: String, required: true, trim: true, uppercase: true, minlength: 3, maxlength: 3 },
    isActive: { type: Boolean, required: true, default: true },
    settings: { type: settingsSchema, default: () => ({}) },
  },
  { timestamps: true },
);

clinicSchema.index({ slug: 1 }, { unique: true, name: "clinic_slug_unique" });
clinicSchema.index({ name: "text", slug: "text" }, { name: "clinic_name_slug_search" });
clinicSchema.index({ isActive: 1, createdAt: -1 }, { name: "clinic_status_created_lookup" });
clinicSchema.index({ createdAt: -1, _id: -1 }, { name: "clinic_created_pagination" });

export const ClinicModel: Model<Clinic> =
  (mongoose.models.Clinic as Model<Clinic> | undefined) ?? mongoose.model<Clinic>("Clinic", clinicSchema);
