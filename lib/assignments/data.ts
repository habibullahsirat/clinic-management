import "server-only";

import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { PatientDoctorAssignmentModel } from "@/lib/models/PatientDoctorAssignment";
import { PatientModel } from "@/lib/models/Patient";
import { DoctorModel } from "@/lib/models/Doctor";

export class AssignmentConflictError extends Error {
  constructor() { super("This doctor is already assigned to the patient."); this.name = "AssignmentConflictError"; }
}

export async function listActiveDoctorsForAssignment(clinicId: string) {
  await connectToDatabase();
  const doctors = await DoctorModel.find({ clinic: clinicId, status: "ACTIVE" })
    .select("_id doctorNumber firstName lastName specialization").sort({ lastName: 1, firstName: 1, _id: 1 }).limit(200).lean();
  return doctors.map((doctor) => ({ id: doctor._id.toString(), doctorNumber: doctor.doctorNumber, name: `${doctor.firstName} ${doctor.lastName}`, specialization: doctor.specialization }));
}

export async function listPatientAssignments(clinicId: string, patientId: string, doctorScopeId?: string | null) {
  await connectToDatabase();
  const patient = await PatientModel.findOne({ _id: patientId, clinic: clinicId }).select("_id").lean();
  if (!patient) return null;
  const filter: Record<string, unknown> = { clinic: clinicId, patient: patientId };
  if (doctorScopeId) filter.doctor = doctorScopeId;
  const assignments = await PatientDoctorAssignmentModel.find(filter).sort({ assignedAt: -1, _id: -1 }).lean();
  const doctors = await DoctorModel.find({ clinic: clinicId, _id: { $in: assignments.map((item) => item.doctor) } })
    .select("doctorNumber firstName lastName specialization").lean();
  const byId = new Map(doctors.map((doctor) => [doctor._id.toString(), doctor]));
  return assignments.map((item) => {
    const doctor = byId.get(item.doctor.toString());
    return {
      id: item._id.toString(), doctorId: item.doctor.toString(), doctorNumber: doctor?.doctorNumber ?? "Unavailable",
      doctorName: doctor ? `${doctor.firstName} ${doctor.lastName}` : "Doctor record unavailable",
      specialization: doctor?.specialization ?? "", status: item.status,
      assignedAt: item.assignedAt.toISOString(), deactivatedAt: item.deactivatedAt?.toISOString() ?? null,
    };
  });
}

export async function listDoctorAssignments(clinicId: string, doctorId: string, doctorScopeId?: string | null) {
  await connectToDatabase();
  if (doctorScopeId && doctorScopeId !== doctorId) return null;
  const doctor = await DoctorModel.findOne({ _id: doctorId, clinic: clinicId }).select("_id").lean();
  if (!doctor) return null;
  const assignments = await PatientDoctorAssignmentModel.find({ clinic: clinicId, doctor: doctorId }).sort({ assignedAt: -1, _id: -1 }).lean();
  const patients = await PatientModel.find({ clinic: clinicId, _id: { $in: assignments.map((item) => item.patient) } })
    .select("patientNumber firstName lastName status").lean();
  const byId = new Map(patients.map((patient) => [patient._id.toString(), patient]));
  return assignments.map((item) => {
    const patient = byId.get(item.patient.toString());
    return {
      id: item._id.toString(), patientNumber: patient?.patientNumber ?? "Unavailable",
      patientName: patient ? `${patient.firstName} ${patient.lastName}` : "Patient record unavailable",
      status: item.status, assignedAt: item.assignedAt.toISOString(), deactivatedAt: item.deactivatedAt?.toISOString() ?? null,
    };
  });
}

export async function createPatientDoctorAssignment(clinicId: string, patientId: string, doctorId: string, userId: string) {
  await connectToDatabase();
  const [patient, doctor] = await Promise.all([
    PatientModel.exists({ _id: patientId, clinic: clinicId, status: "ACTIVE" }),
    DoctorModel.exists({ _id: doctorId, clinic: clinicId, status: "ACTIVE" }),
  ]);
  if (!patient || !doctor) return false;
  try {
    const assignment = await PatientDoctorAssignmentModel.create({
      clinic: new Types.ObjectId(clinicId), patient: new Types.ObjectId(patientId), doctor: new Types.ObjectId(doctorId),
      status: "ACTIVE", assignedAt: new Date(), assignedBy: new Types.ObjectId(userId),
    });
    return assignment._id.toString();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 11000) throw new AssignmentConflictError();
    throw error;
  }
}

export async function deactivatePatientDoctorAssignment(clinicId: string, assignmentId: string, userId: string) {
  await connectToDatabase();
  return PatientDoctorAssignmentModel.findOneAndUpdate(
    { _id: assignmentId, clinic: clinicId, status: "ACTIVE" },
    { $set: { status: "INACTIVE", deactivatedAt: new Date(), deactivatedBy: new Types.ObjectId(userId) } },
    { returnDocument: "after" },
  ).select("_id status deactivatedAt").lean();
}
