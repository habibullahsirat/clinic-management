import "server-only";

import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { PatientModel } from "@/lib/models/Patient";
import { PatientSequenceModel } from "@/lib/models/PatientSequence";
import type { PatientInput, PatientUpdateInput } from "@/lib/patients/validation";

export const patientPageSize = 20;
export type PatientListFilters = { clinicId: string; page: number; search: string; status: "all" | "active" | "inactive" };

export function escapePatientSearch(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function nextPatientNumber(clinicId: string): Promise<string> {
  await connectToDatabase();
  const clinic = new Types.ObjectId(clinicId);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const sequence = await PatientSequenceModel.findOneAndUpdate(
        { clinic, key: "patientNumber" },
        { $inc: { value: 1 } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      ).lean();
      if (!sequence) throw new Error("Patient sequence could not be allocated.");
      return `PT-${String(sequence.value).padStart(6, "0")}`;
    } catch (error) {
      if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000 || attempt === 2) throw error;
    }
  }
  throw new Error("Patient sequence could not be allocated.");
}

export async function listPatients(filters: PatientListFilters) {
  await connectToDatabase();
  const query: Record<string, unknown> = { clinic: new Types.ObjectId(filters.clinicId) };
  if (filters.status !== "all") query.status = filters.status === "active" ? "ACTIVE" : "INACTIVE";
  if (filters.search) {
    const terms = filters.search.split(/\s+/).filter(Boolean).map((term) => new RegExp(escapePatientSearch(term), "i"));
    query.$or = [
      ...terms.flatMap((search) => [{ patientNumber: search }, { contactPhone: search }, { email: search }]),
      { $and: terms.map((search) => ({ $or: [{ firstName: search }, { lastName: search }] })) },
    ];
  }
  const total = await PatientModel.countDocuments(query);
  const totalPages = Math.ceil(total / patientPageSize);
  const page = totalPages ? Math.min(filters.page, totalPages) : 1;
  const rows = await PatientModel.find(query)
    .select("_id patientNumber firstName lastName contactPhone email status createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * patientPageSize)
    .limit(patientPageSize)
    .lean();
  return {
    items: rows.map((patient) => ({
      id: patient._id.toString(), patientNumber: patient.patientNumber,
      firstName: patient.firstName, lastName: patient.lastName,
      contactPhone: patient.contactPhone, email: patient.email ?? "",
      status: patient.status, createdAt: patient.createdAt?.toISOString() ?? "",
    })),
    total, totalPages, page, pageSize: patientPageSize,
  };
}

export async function getPatient(clinicId: string, patientId: string) {
  await connectToDatabase();
  return PatientModel.findOne({ _id: patientId, clinic: clinicId }).select("-__v").lean();
}

export async function createPatient(clinicId: string, userId: string, input: PatientInput) {
  const patientNumber = await nextPatientNumber(clinicId);
  return PatientModel.create({
    ...input,
    clinic: new Types.ObjectId(clinicId),
    patientNumber,
    status: "ACTIVE",
    createdBy: new Types.ObjectId(userId),
    updatedBy: new Types.ObjectId(userId),
  });
}

export function patientUpdateDocument(input: PatientUpdateInput, userId: string) {
  const set: Record<string, unknown> = { updatedBy: new Types.ObjectId(userId) };
  const unset: Record<string, ""> = {};
  for (const key of ["firstName", "lastName", "contactPhone", "email", "dateOfBirth", "gender", "address", "emergencyContact"] as const) {
    if (!Object.hasOwn(input, key)) continue;
    const value = input[key];
    if (value === undefined) unset[key] = "";
    else if (key === "address" || key === "emergencyContact") {
      for (const [field, nestedValue] of Object.entries(value)) {
        const path = `${key}.${field}`;
        if (nestedValue === undefined) unset[path] = "";
        else set[path] = nestedValue;
      }
    } else set[key] = value;
  }
  return { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) };
}

