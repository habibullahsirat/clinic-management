import "server-only";

import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { DoctorModel } from "@/lib/models/Doctor";
import { PatientSequenceModel } from "@/lib/models/PatientSequence";
import { MembershipModel } from "@/lib/models/membership";
import { UserModel } from "@/lib/models/user";
import { DoctorConflictError, DoctorInputError, type DoctorInput, type DoctorUpdateInput } from "@/lib/doctors/validation";

export const doctorPageSize = 20;
export type DoctorListFilters = { clinicId: string; page: number; search: string; status: "all" | "active" | "inactive" };

export function escapeDoctorSearch(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function nextDoctorNumber(clinicId: string): Promise<string> {
  await connectToDatabase();
  const clinic = new Types.ObjectId(clinicId);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const sequence = await PatientSequenceModel.findOneAndUpdate(
        { clinic, key: "doctorNumber" },
        { $inc: { value: 1 } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      ).lean();
      if (!sequence) throw new Error("Doctor sequence could not be allocated.");
      return `DR-${String(sequence.value).padStart(6, "0")}`;
    } catch (error) {
      if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000 || attempt === 2) throw error;
    }
  }
  throw new Error("Doctor sequence could not be allocated.");
}

async function resolveDoctorUser(clinicId: string, email: string | null | undefined, excludingDoctorId?: string) {
  if (!email) return null;
  if (excludingDoctorId) {
    const currentDoctor = await DoctorModel.findOne({ _id: excludingDoctorId, clinic: clinicId }).select("user").lean();
    if (currentDoctor?.user && await UserModel.exists({ _id: currentDoctor.user, email })) return currentDoctor.user;
  }
  const user = await UserModel.findOne({ email, isActive: true }).select("_id").lean();
  if (!user || !await MembershipModel.exists({ user: user._id, clinic: clinicId, role: "DOCTOR", status: "ACTIVE" })) {
    throw new DoctorInputError("Link only an existing active doctor account in this clinic.");
  }
  const duplicateFilter: Record<string, unknown> = { clinic: clinicId, user: user._id };
  if (excludingDoctorId) duplicateFilter._id = { $ne: new Types.ObjectId(excludingDoctorId) };
  if (await DoctorModel.exists(duplicateFilter)) throw new DoctorConflictError();
  return user._id;
}

export async function listDoctors(filters: DoctorListFilters) {
  await connectToDatabase();
  const query: Record<string, unknown> = { clinic: new Types.ObjectId(filters.clinicId) };
  if (filters.status !== "all") query.status = filters.status === "active" ? "ACTIVE" : "INACTIVE";
  if (filters.search) {
    const terms = filters.search.split(/\s+/).filter(Boolean).map((term) => new RegExp(escapeDoctorSearch(term), "i"));
    query.$or = [
      ...terms.flatMap((term) => [{ doctorNumber: term }, { specialization: term }, { email: term }]),
      { $and: terms.map((term) => ({ $or: [{ firstName: term }, { lastName: term }] })) },
    ];
  }
  const total = await DoctorModel.countDocuments(query);
  const totalPages = Math.ceil(total / doctorPageSize);
  const page = totalPages ? Math.min(filters.page, totalPages) : 1;
  const rows = await DoctorModel.find(query)
    .select("_id doctorNumber firstName lastName email phone specialization qualifications experienceYears status createdAt")
    .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * doctorPageSize).limit(doctorPageSize).lean();
  return {
    items: rows.map((doctor) => ({
      id: doctor._id.toString(), doctorNumber: doctor.doctorNumber, firstName: doctor.firstName,
      lastName: doctor.lastName, email: doctor.email, phone: doctor.phone,
      specialization: doctor.specialization, qualifications: doctor.qualifications,
      experienceYears: doctor.experienceYears, status: doctor.status,
      createdAt: doctor.createdAt?.toISOString() ?? "",
    })),
    total, totalPages, page, pageSize: doctorPageSize,
  };
}

export async function getDoctor(clinicId: string, doctorId: string) {
  await connectToDatabase();
  const doctor = await DoctorModel.findOne({ _id: doctorId, clinic: clinicId }).select("-__v").lean();
  if (!doctor) return null;
  let linkedUser: { active: boolean } | null = null;
  if (doctor.user) {
    const user = await UserModel.findById(doctor.user).select("isActive").lean();
    const membership = await MembershipModel.exists({ user: doctor.user, clinic: doctor.clinic, role: "DOCTOR", status: "ACTIVE" });
    linkedUser = { active: Boolean(user?.isActive && membership) };
  }
  return {
    id: doctor._id.toString(), doctorNumber: doctor.doctorNumber, firstName: doctor.firstName,
    lastName: doctor.lastName, email: doctor.email, phone: doctor.phone, specialization: doctor.specialization,
    qualifications: doctor.qualifications, licenseNumber: doctor.licenseNumber ?? "",
    experienceYears: doctor.experienceYears, professionalBio: doctor.professionalBio ?? "",
    status: doctor.status, createdAt: doctor.createdAt?.toISOString() ?? "", linkedUser,
  };
}

export async function getDoctorLinkedUserEmail(clinicId: string, doctorId: string): Promise<string> {
  await connectToDatabase();
  const doctor = await DoctorModel.findOne({ _id: doctorId, clinic: clinicId }).select("user").lean();
  if (!doctor?.user) return "";
  const user = await UserModel.findById(doctor.user).select("email").lean();
  return user?.email ?? "";
}

export async function createDoctor(clinicId: string, userId: string, input: DoctorInput) {
  const doctorNumber = await nextDoctorNumber(clinicId);
  const linkedUser = await resolveDoctorUser(clinicId, input.userEmail);
  const fields = {
    firstName: input.firstName, lastName: input.lastName, email: input.email, phone: input.phone,
    specialization: input.specialization, qualifications: input.qualifications,
    experienceYears: input.experienceYears,
    ...(input.licenseNumber ? { licenseNumber: input.licenseNumber } : {}),
    ...(input.professionalBio ? { professionalBio: input.professionalBio } : {}),
  };
  return DoctorModel.create({
    ...fields, clinic: new Types.ObjectId(clinicId), doctorNumber,
    ...(linkedUser ? { user: linkedUser } : {}), status: "ACTIVE",
    createdBy: new Types.ObjectId(userId), updatedBy: new Types.ObjectId(userId),
  });
}

export async function updateDoctor(clinicId: string, doctorId: string, userId: string, input: DoctorUpdateInput) {
  const set: Record<string, unknown> = { updatedBy: new Types.ObjectId(userId) };
  const unset: Record<string, ""> = {};
  for (const key of ["firstName", "lastName", "email", "phone", "specialization", "qualifications", "licenseNumber", "experienceYears", "professionalBio"] as const) {
    if (!Object.hasOwn(input, key)) continue;
    const value = input[key];
    if (value === undefined) unset[key] = "";
    else set[key] = value;
  }
  if (Object.hasOwn(input, "userEmail")) {
    const userIdToLink = await resolveDoctorUser(clinicId, input.userEmail, doctorId);
    if (userIdToLink) set.user = userIdToLink;
    else unset.user = "";
  }
  return DoctorModel.findOneAndUpdate(
    { _id: doctorId, clinic: clinicId },
    { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
    { new: true, runValidators: true },
  ).select("_id doctorNumber").lean();
}

export async function setDoctorStatus(clinicId: string, doctorId: string, userId: string, status: "ACTIVE" | "INACTIVE") {
  return DoctorModel.updateOne({ _id: doctorId, clinic: clinicId }, { $set: { status, updatedBy: new Types.ObjectId(userId) } });
}
