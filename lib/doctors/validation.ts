import "server-only";

export class DoctorInputError extends Error {
  constructor(message = "Check the doctor information and try again.") {
    super(message);
    this.name = "DoctorInputError";
  }
}

export class DoctorConflictError extends Error {
  constructor() {
    super("This clinic user is already linked to a doctor record.");
    this.name = "DoctorConflictError";
  }
}

export interface DoctorInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  specialization: string;
  qualifications: string[];
  licenseNumber?: string;
  experienceYears: number;
  professionalBio?: string;
  userEmail?: string | null;
}
export type DoctorUpdateInput = Partial<DoctorInput>;

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new DoctorInputError();
  return value as Record<string, unknown>;
}

function string(value: unknown, label: string, maximum: number, required = false): string | undefined {
  if (value === undefined && !required) return undefined;
  if (typeof value !== "string") throw new DoctorInputError(`Enter a valid ${label}.`);
  const result = value.trim();
  if ((required && !result) || result.length > maximum) throw new DoctorInputError(`Enter a valid ${label}.`);
  return result || undefined;
}

function personName(value: unknown, label: string, required: boolean): string | undefined {
  return string(value, label, 100, required)?.normalize("NFC").replace(/\s+/g, " ");
}

function phone(value: unknown, required: boolean): string | undefined {
  const result = string(value, "phone number", 40, required);
  const digits = result?.match(/\d/g)?.length ?? 0;
  if (result && (!/^[+\d().\-\s]+$/.test(result) || digits < 7 || digits > 20)) throw new DoctorInputError("Enter a valid phone number.");
  return result;
}

function email(value: unknown, label: string, required: boolean): string | undefined {
  const result = string(value, label, 254, required)?.toLowerCase();
  if (result && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw new DoctorInputError(`Enter a valid ${label}.`);
  return result;
}

function qualifications(value: unknown): string[] {
  const values = typeof value === "string" ? value.split(/[\n,]/) : value;
  if (!Array.isArray(values)) throw new DoctorInputError("Add at least one qualification.");
  const result = [...new Set(values.map((item) => string(item, "qualification", 120, true)!).filter(Boolean))];
  if (result.length < 1 || result.length > 20) throw new DoctorInputError("Add between 1 and 20 qualifications.");
  return result;
}

function experience(value: unknown, required: boolean): number | undefined {
  if (value === undefined && !required) return undefined;
  const result = typeof value === "number" ? value : typeof value === "string" && /^\d{1,2}$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isInteger(result) || result < 0 || result > 80) throw new DoctorInputError("Experience must be a whole number from 0 to 80.");
  return result;
}

function license(value: unknown): string | undefined {
  const result = string(value, "license number", 40);
  if (result && !/^[A-Za-z0-9][A-Za-z0-9./ -]{1,39}$/.test(result)) throw new DoctorInputError("Enter a valid license number.");
  return result;
}

function parse(input: Record<string, unknown>, partial: boolean): DoctorUpdateInput {
  const firstName = personName(input.firstName, "first name", !partial || Object.hasOwn(input, "firstName"));
  const lastName = personName(input.lastName, "last name", !partial || Object.hasOwn(input, "lastName"));
  const normalizedEmail = email(input.email, "email address", !partial || Object.hasOwn(input, "email"));
  const normalizedPhone = phone(input.phone, !partial || Object.hasOwn(input, "phone"));
  const specialization = string(input.specialization, "specialization", 120, !partial || Object.hasOwn(input, "specialization"));
  const professionalBio = string(input.professionalBio, "professional biography", 3000);
  const years = experience(input.experienceYears, !partial || Object.hasOwn(input, "experienceYears"));
  const parsedQualifications = input.qualifications === undefined && partial ? undefined : qualifications(input.qualifications);
  const licenseNumber = license(input.licenseNumber);
  const userEmail = input.userEmail === undefined && partial
    ? undefined
    : input.userEmail === null || input.userEmail === ""
      ? null
      : email(input.userEmail, "linked account email", false) ?? null;
  if (typeof input.userEmail === "string" && input.userEmail.trim() && !userEmail) throw new DoctorInputError("Enter a valid linked account email.");

  return {
    ...(firstName !== undefined ? { firstName } : {}),
    ...(lastName !== undefined ? { lastName } : {}),
    ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
    ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
    ...(specialization !== undefined ? { specialization } : {}),
    ...(parsedQualifications !== undefined ? { qualifications: parsedQualifications } : {}),
    ...(Object.hasOwn(input, "licenseNumber") ? { licenseNumber } : {}),
    ...(years !== undefined ? { experienceYears: years } : {}),
    ...(Object.hasOwn(input, "professionalBio") ? { professionalBio } : {}),
    ...(Object.hasOwn(input, "userEmail") ? { userEmail } : {}),
  };
}

export function validateDoctorInput(value: unknown): DoctorInput {
  const parsed = parse(object(value), false);
  if (!parsed.firstName || !parsed.lastName || !parsed.email || !parsed.phone || !parsed.specialization || !parsed.qualifications || parsed.experienceYears === undefined) throw new DoctorInputError();
  return {
    firstName: parsed.firstName, lastName: parsed.lastName, email: parsed.email, phone: parsed.phone,
    specialization: parsed.specialization, qualifications: parsed.qualifications, experienceYears: parsed.experienceYears,
    ...(parsed.licenseNumber !== undefined ? { licenseNumber: parsed.licenseNumber } : {}),
    ...(parsed.professionalBio !== undefined ? { professionalBio: parsed.professionalBio } : {}),
    ...(parsed.userEmail !== undefined ? { userEmail: parsed.userEmail } : {}),
  };
}

export function validateDoctorUpdate(value: unknown): DoctorUpdateInput {
  const input = object(value);
  const allowed = new Set(["firstName", "lastName", "email", "phone", "specialization", "qualifications", "licenseNumber", "experienceYears", "professionalBio", "userEmail"]);
  if (Object.keys(input).length === 0 || Object.keys(input).some((key) => !allowed.has(key))) throw new DoctorInputError();
  return parse(input, true);
}
