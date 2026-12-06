import "server-only";

import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { AppointmentModel } from "@/lib/models/Appointment";
import { DoctorModel } from "@/lib/models/Doctor";
import { EncounterModel } from "@/lib/models/Encounter";
import { PatientDoctorAssignmentModel } from "@/lib/models/PatientDoctorAssignment";
import { PatientModel } from "@/lib/models/Patient";
import { PatientSequenceModel } from "@/lib/models/PatientSequence";
import { EncounterConflictError, EncounterInputError } from "@/lib/encounters/validation";
import type { EncounterContentInput, EncounterCreateInput, EncounterUpdateInput } from "@/lib/encounters/validation";

const pageSize = 25;

async function nextEncounterNumber(clinic: Types.ObjectId) {
  await connectToDatabase();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const counter = await PatientSequenceModel.findOneAndUpdate(
        { clinic, key: "encounterNumber" }, { $inc: { value: 1 } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      ).lean();
      if (!counter) throw new Error("Encounter number could not be allocated.");
      return `EN-${String(counter.value).padStart(6, "0")}`;
    } catch (error) {
      if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000 || attempt === 2) throw error;
    }
  }
  throw new Error("Encounter number could not be allocated.");
}

export async function createEncounter(clinicId: string, doctorId: string, userId: string, input: EncounterCreateInput) {
  await connectToDatabase();
  const clinic = new Types.ObjectId(clinicId); const doctorObjectId = new Types.ObjectId(doctorId); const actor = new Types.ObjectId(userId);
  const doctor = await DoctorModel.findOne({ _id: doctorObjectId, clinic, status: "ACTIVE" }).select("_id").lean();
  if (!doctor) return null;
  let patientId: string;
  let appointmentId: Types.ObjectId | undefined;
  if ("appointmentId" in input) {
    const appointment = await AppointmentModel.findOne({ _id: input.appointmentId, clinic, doctor: doctorObjectId, status: { $in: ["CONFIRMED", "COMPLETED"] } }).select("patient doctor status").lean();
    if (!appointment) return null;
    const [patient, sameClinicDoctor] = await Promise.all([
      PatientModel.findOne({ _id: appointment.patient, clinic, status: "ACTIVE" }).select("_id").lean(),
      DoctorModel.findOne({ _id: appointment.doctor, clinic, status: "ACTIVE" }).select("_id").lean(),
    ]);
    if (!patient || !sameClinicDoctor) return null;
    patientId = patient._id.toString();
    appointmentId = new Types.ObjectId(input.appointmentId);
  } else {
    const patient = await PatientModel.findOne({ _id: input.patientId, clinic, status: "ACTIVE" }).select("_id").lean();
    if (!patient) return null;
    const assignment = await PatientDoctorAssignmentModel.exists({ clinic, patient: patient._id, doctor: doctorObjectId, status: "ACTIVE" });
    if (!assignment) throw new EncounterInputError("An active patient-doctor assignment is required for a walk-in encounter.");
    patientId = patient._id.toString();
  }
  const encounterNumber = await nextEncounterNumber(clinic);
  try {
    const encounter = await EncounterModel.create({
      clinic, patient: new Types.ObjectId(patientId), doctor: doctorObjectId, ...(appointmentId ? { appointment: appointmentId } : {}),
      encounterNumber, encounterDate: new Date(), ...contentFields(input), status: "DRAFT", createdBy: actor, updatedBy: actor,
    });
    return encounter._id.toString();
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) throw new EncounterConflictError("An encounter already exists for this appointment.");
    throw error;
  }
}

function contentFields(input: EncounterContentInput) {
  return {
    chiefComplaint: input.chiefComplaint, symptoms: input.symptoms, medicalHistory: input.medicalHistory,
    examinationFindings: input.examinationFindings, vitalSigns: input.vitalSigns, diagnoses: input.diagnoses,
    assessment: input.assessment, treatmentPlan: input.treatmentPlan, clinicalNotes: input.clinicalNotes,
  };
}

export async function updateEncounter(clinicId: string, encounterId: string, doctorId: string, userId: string, input: EncounterUpdateInput) {
  await connectToDatabase();
  const existing = await EncounterModel.findOne({ _id: encounterId, clinic: clinicId, doctor: doctorId }).select("status").lean();
  if (!existing) return null;
  if (existing.status === "FINALIZED") throw new EncounterConflictError("Finalized encounters cannot be edited.");
  if (input.status === "DRAFT" && existing.status !== "DRAFT") throw new EncounterConflictError("An encounter cannot move back to draft.");
  const status = input.status ?? existing.status;
  const content = contentFields(input);
  const set: Record<string, unknown> = { chiefComplaint: content.chiefComplaint, symptoms: content.symptoms, diagnoses: content.diagnoses, status, updatedBy: new Types.ObjectId(userId) };
  const unset: Record<string, ""> = {};
  for (const key of ["medicalHistory", "examinationFindings", "vitalSigns", "assessment", "treatmentPlan", "clinicalNotes"] as const) {
    const value = content[key];
    if (value === undefined) unset[key] = "";
    else set[key] = value;
  }
  return EncounterModel.findOneAndUpdate(
    { _id: encounterId, clinic: clinicId, doctor: doctorId, status: { $in: ["DRAFT", "IN_PROGRESS"] } },
    { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
    { new: true, runValidators: true },
  ).select("_id status updatedAt").lean();
}

export async function finalizeEncounter(clinicId: string, encounterId: string, doctorId: string, userId: string) {
  await connectToDatabase();
  return EncounterModel.findOneAndUpdate(
    { _id: encounterId, clinic: clinicId, doctor: doctorId, status: "IN_PROGRESS" },
    { $set: { status: "FINALIZED", finalizedBy: new Types.ObjectId(userId), finalizedAt: new Date(), updatedBy: new Types.ObjectId(userId) } },
    { new: true },
  ).select("_id status finalizedAt").lean();
}

export async function getEncounter(clinicId: string, encounterId: string, doctorId: string | null) {
  await connectToDatabase();
  const filter: Record<string, unknown> = { _id: encounterId, clinic: clinicId };
  if (doctorId) filter.doctor = doctorId;
  const row = await EncounterModel.findOne(filter).select("-__v").lean();
  if (!row) return null;
  const [patient, doctor] = await Promise.all([
    PatientModel.findOne({ _id: row.patient, clinic: clinicId }).select("patientNumber firstName lastName").lean(),
    DoctorModel.findOne({ _id: row.doctor, clinic: clinicId }).select("doctorNumber firstName lastName specialization").lean(),
  ]);
  return {
    id: row._id.toString(), encounterNumber: row.encounterNumber,
    patient: patient ? { id: patient._id.toString(), patientNumber: patient.patientNumber, name: `${patient.firstName} ${patient.lastName}` } : null,
    doctor: doctor ? { id: doctor._id.toString(), doctorNumber: doctor.doctorNumber, name: `${doctor.firstName} ${doctor.lastName}`, specialization: doctor.specialization } : null,
    appointmentId: row.appointment?.toString() ?? null, encounterDate: row.encounterDate.toISOString(),
    chiefComplaint: row.chiefComplaint, symptoms: row.symptoms, medicalHistory: row.medicalHistory ?? "",
    examinationFindings: row.examinationFindings ?? "", vitalSigns: row.vitalSigns ?? {}, diagnoses: row.diagnoses,
    assessment: row.assessment ?? "", treatmentPlan: row.treatmentPlan ?? "", clinicalNotes: row.clinicalNotes ?? "",
    status: row.status, finalizedAt: row.finalizedAt?.toISOString() ?? null, createdAt: row.createdAt?.toISOString() ?? "",
  };
}

async function listEncounters(query: Record<string, unknown>, clinicId: string, page: number) {
  const total = await EncounterModel.countDocuments(query);
  const totalPages = Math.ceil(total / pageSize);
  const currentPage = totalPages ? Math.min(page, totalPages) : 1;
  const rows = await EncounterModel.find(query).sort({ encounterDate: -1, _id: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize).select("patient doctor encounterNumber encounterDate chiefComplaint status").lean();
  const [patients, doctors] = await Promise.all([
    PatientModel.find({ clinic: clinicId, _id: { $in: rows.map((row) => row.patient) } }).select("patientNumber firstName lastName").lean(),
    DoctorModel.find({ clinic: clinicId, _id: { $in: rows.map((row) => row.doctor) } }).select("doctorNumber firstName lastName").lean(),
  ]);
  const patientMap = new Map(patients.map((item) => [item._id.toString(), item]));
  const doctorMap = new Map(doctors.map((item) => [item._id.toString(), item]));
  return {
    items: rows.map((row) => {
      const patient = patientMap.get(row.patient.toString()); const doctor = doctorMap.get(row.doctor.toString());
      return { id: row._id.toString(), encounterNumber: row.encounterNumber, encounterDate: row.encounterDate.toISOString(), chiefComplaint: row.chiefComplaint, status: row.status, patientName: patient ? `${patient.patientNumber} · ${patient.firstName} ${patient.lastName}` : "Patient unavailable", doctorName: doctor ? `${doctor.doctorNumber} · ${doctor.firstName} ${doctor.lastName}` : "Doctor unavailable" };
    }), total, page: currentPage, totalPages, pageSize,
  };
}

export async function listClinicEncounters(clinicId: string, page: number, doctorId: string | null, search = "") {
  await connectToDatabase();
  const query: Record<string, unknown> = { clinic: new Types.ObjectId(clinicId) };
  if (doctorId) query.doctor = new Types.ObjectId(doctorId);
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); const regex = new RegExp(escaped, "i");
    const [patients, doctors] = await Promise.all([
      PatientModel.find({ clinic: clinicId, $or: [{ patientNumber: regex }, { firstName: regex }, { lastName: regex }] }).select("_id").limit(100).lean(),
      DoctorModel.find({ clinic: clinicId, $or: [{ doctorNumber: regex }, { firstName: regex }, { lastName: regex }] }).select("_id").limit(100).lean(),
    ]);
    query.$or = [{ encounterNumber: regex }, { chiefComplaint: regex }, { patient: { $in: patients.map((item) => item._id) } }, { doctor: { $in: doctors.map((item) => item._id) } }];
  }
  return listEncounters(query, clinicId, page);
}

export async function listPatientEncounterHistory(clinicId: string, patientId: string, doctorId: string | null) {
  await connectToDatabase();
  const query: Record<string, unknown> = { clinic: clinicId, patient: patientId };
  if (doctorId) query.doctor = doctorId;
  return listEncounters(query, clinicId, 1);
}

export async function getEligibleAppointmentEncounterContext(clinicId: string, appointmentId: string, doctorId: string) {
  await connectToDatabase();
  const appointment = await AppointmentModel.findOne({ _id: appointmentId, clinic: clinicId, doctor: doctorId, status: { $in: ["CONFIRMED", "COMPLETED"] } }).select("patient doctor appointmentNumber startAt status").lean();
  if (!appointment) return null;
  const [patient, existing] = await Promise.all([
    PatientModel.findOne({ _id: appointment.patient, clinic: clinicId, status: "ACTIVE" }).select("patientNumber firstName lastName").lean(),
    EncounterModel.exists({ clinic: clinicId, appointment: appointment._id }),
  ]);
  if (!patient) return null;
  return { appointmentId: appointment._id.toString(), patientId: patient._id.toString(), patientName: `${patient.patientNumber} · ${patient.firstName} ${patient.lastName}`, appointmentNumber: appointment.appointmentNumber, status: appointment.status, alreadyHasEncounter: Boolean(existing) };
}
