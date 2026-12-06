import "server-only";

import { PATIENT_GENDERS, type PatientGender } from "@/lib/models/Patient";

export class PatientInputError extends Error {
  constructor(message = "Check the patient information and try again.") {
    super(message);
    this.name = "PatientInputError";
  }
}

type PatientAddressInput = { line1?: string; line2?: string; city?: string; region?: string; postalCode?: string; country?: string };
type EmergencyContactInput = { name?: string; relationship?: string; phone?: string };
export interface PatientInput {
  firstName: string;
  lastName: string;
  contactPhone: string;
  email?: string;
  dateOfBirth?: Date;
  gender?: PatientGender;
  address?: PatientAddressInput;
  emergencyContact?: EmergencyContactInput;
}
export type PatientUpdateInput = Partial<PatientInput>;

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new PatientInputError();
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, maxLength: number, required = false): string | undefined {
  if (value === undefined && !required) return undefined;
  if (typeof value !== "string") throw new PatientInputError(`Enter a valid ${label}.`);
  const normalized = value.trim();
  if ((!normalized && required) || normalized.length > maxLength) throw new PatientInputError(`Enter a valid ${label}.`);
  return normalized || undefined;
}

function phone(value: unknown, required: boolean): string | undefined {
  const result = text(value, "phone number", 40, required);
  if (result && (!/^[+\d().\-\s]+$/.test(result) || (result.match(/\d/g)?.length ?? 0) < 7 || (result.match(/\d/g)?.length ?? 0) > 20)) {
    throw new PatientInputError("Enter a valid phone number.");
  }
  return result;
}

function personName(value: unknown, label: string, maxLength: number, required = false): string | undefined {
  return text(value, label, maxLength, required)?.normalize("NFC").replace(/\s+/g, " ");
}

function parseAddress(value: unknown): PatientAddressInput | undefined {
  if (value === undefined) return undefined;
  const input = record(value);
  const address: PatientAddressInput = {};
  for (const [key, limit, label] of [["line1", 200, "address"], ["line2", 200, "address"], ["city", 120, "city"], ["region", 120, "region"], ["postalCode", 24, "postal code"], ["country", 120, "country"]] as const) {
    if (Object.hasOwn(input, key)) address[key] = text(input[key], label, limit);
  }
  return Object.values(address).some(Boolean) ? address : undefined;
}

function parseEmergency(value: unknown): EmergencyContactInput | undefined {
  if (value === undefined) return undefined;
  const input = record(value);
  const emergency: EmergencyContactInput = {};
  if (Object.hasOwn(input, "name")) emergency.name = text(input.name, "emergency contact name", 160);
  if (Object.hasOwn(input, "relationship")) emergency.relationship = text(input.relationship, "relationship", 80);
  if (Object.hasOwn(input, "phone")) emergency.phone = phone(input.phone, false);
  return Object.values(emergency).some(Boolean) ? emergency : undefined;
}

function parse(input: Record<string, unknown>, partial: boolean): PatientUpdateInput {
  const firstName = personName(input.firstName, "first name", 100, !partial);
  const lastName = personName(input.lastName, "last name", 100, !partial);
  const contactPhone = phone(input.contactPhone, !partial);
  const email = text(input.email, "email address", 254)?.toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new PatientInputError("Enter a valid email address.");

  let dateOfBirth: Date | undefined;
  if (input.dateOfBirth !== undefined && input.dateOfBirth !== "") {
    if (typeof input.dateOfBirth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.dateOfBirth)) throw new PatientInputError("Enter a valid date of birth.");
    const [year, month, day] = input.dateOfBirth.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day || parsed.getTime() > Date.now()) {
      throw new PatientInputError("Date of birth must be a valid date in the past.");
    }
    dateOfBirth = parsed;
  }

  let gender: PatientGender | undefined;
  if (input.gender !== undefined && input.gender !== "") {
    if (typeof input.gender !== "string" || !PATIENT_GENDERS.includes(input.gender as PatientGender)) throw new PatientInputError("Choose a valid gender option.");
    gender = input.gender as PatientGender;
  }

  return {
    ...(firstName !== undefined ? { firstName } : {}),
    ...(lastName !== undefined ? { lastName } : {}),
    ...(contactPhone !== undefined ? { contactPhone } : {}),
    ...(Object.hasOwn(input, "email") ? { email } : {}),
    ...(Object.hasOwn(input, "dateOfBirth") ? { dateOfBirth } : {}),
    ...(Object.hasOwn(input, "gender") ? { gender } : {}),
    ...(Object.hasOwn(input, "address") ? { address: parseAddress(input.address) } : {}),
    ...(Object.hasOwn(input, "emergencyContact") ? { emergencyContact: parseEmergency(input.emergencyContact) } : {}),
  };
}

export function validatePatientInput(value: unknown): PatientInput {
  const result = parse(record(value), false);
  if (!result.firstName || !result.lastName || !result.contactPhone) throw new PatientInputError();
  return {
    firstName: result.firstName,
    lastName: result.lastName,
    contactPhone: result.contactPhone,
    ...(result.email !== undefined ? { email: result.email } : {}),
    ...(result.dateOfBirth !== undefined ? { dateOfBirth: result.dateOfBirth } : {}),
    ...(result.gender !== undefined ? { gender: result.gender } : {}),
    ...(result.address !== undefined ? { address: result.address } : {}),
    ...(result.emergencyContact !== undefined ? { emergencyContact: result.emergencyContact } : {}),
  };
}

export function validatePatientUpdate(value: unknown): PatientUpdateInput {
  const input = record(value);
  const allowed = new Set(["firstName", "lastName", "contactPhone", "email", "dateOfBirth", "gender", "address", "emergencyContact"]);
  if (Object.keys(input).length === 0 || Object.keys(input).some((key) => !allowed.has(key))) throw new PatientInputError();
  return parse(input, true);
}
