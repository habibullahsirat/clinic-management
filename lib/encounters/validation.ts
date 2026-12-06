import "server-only";

import { isObjectId } from "@/lib/utils/object-id";
import type { EncounterVitalSigns } from "@/lib/models/Encounter";

export class EncounterInputError extends Error {
  constructor(message = "Enter valid clinical encounter information.") { super(message); this.name = "EncounterInputError"; }
}
export class EncounterConflictError extends Error {
  constructor(message = "The encounter could not be created or updated.") { super(message); this.name = "EncounterConflictError"; }
}

export interface EncounterContentInput {
  chiefComplaint: string;
  symptoms: string[];
  medicalHistory?: string;
  examinationFindings?: string;
  vitalSigns?: EncounterVitalSigns;
  diagnoses: string[];
  assessment?: string;
  treatmentPlan?: string;
  clinicalNotes?: string;
}
export type EncounterCreateInput = EncounterContentInput & ({ appointmentId: string; patientId?: never } | { patientId: string; appointmentId?: never });
export type EncounterUpdateInput = EncounterContentInput & { status?: "DRAFT" | "IN_PROGRESS" };

function normalizedText(value: unknown, label: string, maxLength: number, required = false): string | undefined {
  if (value === undefined || value === null || value === "") {
    if (required) throw new EncounterInputError(`${label} is required.`);
    return undefined;
  }
  if (typeof value !== "string" || value.includes("\0")) throw new EncounterInputError(`${label} must be text.`);
  const text = value.trim();
  if (!text && required) throw new EncounterInputError(`${label} is required.`);
  if (text.length > maxLength) throw new EncounterInputError(`${label} must be at most ${maxLength} characters.`);
  return text || undefined;
}

function stringList(value: unknown, label: string, maxItems: number, maxLength: number): string[] {
  const items = typeof value === "string" ? value.split(/\r?\n/) : Array.isArray(value) ? value : value === undefined ? [] : null;
  if (!items || items.length > maxItems) throw new EncounterInputError(`${label} has too many entries.`);
  return items.map((item) => {
    if (typeof item !== "string" || item.includes("\0")) throw new EncounterInputError(`${label} entries must be text.`);
    const normalized = item.trim();
    if (normalized.length > maxLength) throw new EncounterInputError(`Each ${label.toLowerCase()} entry must be at most ${maxLength} characters.`);
    return normalized;
  }).filter(Boolean);
}

function vitalValue(value: unknown, label: string, min: number, max: number): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const numberValue = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  if (!Number.isFinite(numberValue) || numberValue < min || numberValue > max) throw new EncounterInputError(`${label} must be between ${min} and ${max}.`);
  return numberValue;
}

function vitalSigns(value: unknown): EncounterVitalSigns | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "object" || Array.isArray(value)) throw new EncounterInputError("Vital signs must be a structured object.");
  const fields = value as Record<string, unknown>;
  const ranges: Record<keyof EncounterVitalSigns, [number, number]> = {
    systolicBloodPressure: [40, 300], diastolicBloodPressure: [20, 200], heartRateBpm: [20, 300],
    temperatureCelsius: [25, 45], respiratoryRatePerMinute: [4, 80], oxygenSaturationPercent: [50, 100],
    heightCentimeters: [20, 250], weightKilograms: [0.2, 500],
  };
  if (Object.keys(fields).some((key) => !Object.hasOwn(ranges, key))) throw new EncounterInputError("Vital signs include an unsupported field.");
  const result: EncounterVitalSigns = {};
  for (const [key, [min, max]] of Object.entries(ranges) as Array<[keyof EncounterVitalSigns, [number, number]]>) {
    const number = vitalValue(fields[key], key, min, max);
    if (number !== undefined) result[key] = number;
  }
  const systolic = result.systolicBloodPressure; const diastolic = result.diastolicBloodPressure;
  if ((systolic === undefined) !== (diastolic === undefined)) throw new EncounterInputError("Enter both systolic and diastolic blood pressure.");
  if (systolic !== undefined && diastolic !== undefined && systolic <= diastolic) throw new EncounterInputError("Systolic blood pressure must exceed diastolic pressure.");
  return Object.keys(result).length ? result : undefined;
}

function content(fields: Record<string, unknown>): EncounterContentInput {
  const allowed = ["chiefComplaint", "symptoms", "medicalHistory", "examinationFindings", "vitalSigns", "diagnoses", "assessment", "treatmentPlan", "clinicalNotes"];
  if (Object.keys(fields).some((key) => !allowed.includes(key))) throw new EncounterInputError("The encounter contains unsupported fields.");
  return {
    chiefComplaint: normalizedText(fields.chiefComplaint, "Chief complaint", 1000, true)!,
    symptoms: stringList(fields.symptoms, "Symptoms", 30, 160),
    medicalHistory: normalizedText(fields.medicalHistory, "Relevant history", 3000),
    examinationFindings: normalizedText(fields.examinationFindings, "Examination findings", 5000),
    vitalSigns: vitalSigns(fields.vitalSigns),
    diagnoses: stringList(fields.diagnoses, "Diagnoses", 20, 300),
    assessment: normalizedText(fields.assessment, "Assessment", 5000),
    treatmentPlan: normalizedText(fields.treatmentPlan, "Treatment plan", 5000),
    clinicalNotes: normalizedText(fields.clinicalNotes, "Clinical notes", 8000),
  };
}

export function validateEncounterCreateInput(value: unknown): EncounterCreateInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new EncounterInputError();
  const fields = value as Record<string, unknown>;
  if (isObjectId(fields.appointmentId) && fields.patientId === undefined) return { appointmentId: fields.appointmentId, ...content(Object.fromEntries(Object.entries(fields).filter(([key]) => key !== "appointmentId"))) };
  if (isObjectId(fields.patientId) && fields.appointmentId === undefined) return { patientId: fields.patientId, ...content(Object.fromEntries(Object.entries(fields).filter(([key]) => key !== "patientId"))) };
  throw new EncounterInputError("Select either an appointment or a patient for this encounter.");
}

export function validateEncounterUpdateInput(value: unknown): EncounterContentInput & { status?: "DRAFT" | "IN_PROGRESS" } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new EncounterInputError();
  const fields = value as Record<string, unknown>;
  const status = fields.status;
  if (status !== undefined && status !== "DRAFT" && status !== "IN_PROGRESS") throw new EncounterInputError("Encounter status cannot be finalized through an ordinary update.");
  const result = content(Object.fromEntries(Object.entries(fields).filter(([key]) => key !== "status")));
  return { ...result, ...(status ? { status } : {}) };
}
