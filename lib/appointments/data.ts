import "server-only";

import mongoose, { Types, type ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { ClinicModel } from "@/lib/models/clinic";
import { PatientModel } from "@/lib/models/Patient";
import { DoctorModel } from "@/lib/models/Doctor";
import { PatientDoctorAssignmentModel } from "@/lib/models/PatientDoctorAssignment";
import { PatientSequenceModel } from "@/lib/models/PatientSequence";
import { AppointmentModel, type AppointmentStatus } from "@/lib/models/Appointment";
import { AppointmentSlotModel } from "@/lib/models/AppointmentSlot";
import { DoctorAvailabilityModel, type DoctorAvailability } from "@/lib/models/DoctorAvailability";
import { AppointmentInputError, resolveClinicLocalTime } from "@/lib/appointments/timezone";
import type { AppointmentInput } from "@/lib/appointments/validation";
import type { AvailabilityInput } from "@/lib/appointments/validation";

const slotMilliseconds = 5 * 60_000;
const appointmentPageSize = 25;

export class AppointmentConflictError extends Error {
  constructor(message = "That patient or doctor already has an appointment during this time.") { super(message); this.name = "AppointmentConflictError"; }
}
export class AppointmentNotFoundError extends Error {
  constructor() { super("Appointment not found."); this.name = "AppointmentNotFoundError"; }
}

async function nextAppointmentNumber(clinic: Types.ObjectId): Promise<string> {
  await connectToDatabase();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const sequence = await PatientSequenceModel.findOneAndUpdate(
        { clinic, key: "appointmentNumber" }, { $inc: { value: 1 } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      ).lean();
      if (!sequence) throw new Error("Appointment number could not be allocated.");
      return `AP-${String(sequence.value).padStart(6, "0")}`;
    } catch (error) {
      if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000 || attempt === 2) throw error;
    }
  }
  throw new Error("Appointment number could not be allocated.");
}

function intervals(startAt: Date, endAt: Date): Date[] {
  if (startAt.getTime() % slotMilliseconds !== 0 || endAt.getTime() % slotMilliseconds !== 0 || endAt <= startAt) {
    throw new AppointmentInputError("Appointment times must use five-minute boundaries and have a positive duration.");
  }
  const slots: Date[] = [];
  for (let instant = startAt.getTime(); instant < endAt.getTime(); instant += slotMilliseconds) slots.push(new Date(instant));
  return slots;
}

async function resolveSchedule(clinicId: Types.ObjectId, input: AppointmentInput, session: ClientSession) {
  const clinic = await ClinicModel.findOne({ _id: clinicId, isActive: true }).select("timezone").session(session).lean();
  if (!clinic) throw new AppointmentNotFoundError();
  const startAt = resolveClinicLocalTime(input.date, input.startTime, clinic.timezone);
  const endAt = resolveClinicLocalTime(input.date, input.endTime, clinic.timezone);
  if (endAt <= startAt) throw new AppointmentInputError("End time must be later than start time.");
  const startSlots = intervals(startAt, endAt);
  const patient = await PatientModel.findOne({ _id: input.patientId, clinic: clinicId, status: "ACTIVE" }).select("_id").session(session).lean();
  const doctor = await DoctorModel.findOne({ _id: input.doctorId, clinic: clinicId, status: "ACTIVE" }).select("_id").session(session).lean();
  const assignment = await PatientDoctorAssignmentModel.findOne({ clinic: clinicId, patient: input.patientId, doctor: input.doctorId, status: "ACTIVE" }).select("_id").session(session).lean();
  const availability = await DoctorAvailabilityModel.findOne({ clinic: clinicId, doctor: input.doctorId }).session(session).lean();
  if (!patient || !doctor || !assignment) throw new AppointmentInputError("Choose an active patient and doctor with an active assignment in this clinic.");
  if (!availability) throw new AppointmentInputError("Configure this doctor's weekly availability before booking.");
  if (availability.unavailableDays.some((day) => day.date === input.date)) throw new AppointmentInputError("The doctor is unavailable on this date.");
  const weekday = new Date(`${input.date}T00:00:00Z`).getUTCDay();
  const hours = availability.weeklyHours.find((row) => row.dayOfWeek === weekday);
  if (!hours || input.startTime < hours.startTime || input.endTime > hours.endTime) throw new AppointmentInputError("The appointment must fit within the doctor's working hours.");
  return { timezone: clinic.timezone, startAt, endAt, slots: startSlots };
}

async function reserveSlots(options: {
  clinic: Types.ObjectId; appointment: Types.ObjectId; patient: Types.ObjectId; doctor: Types.ObjectId; slots: Date[]; session: ClientSession;
}) {
  const resources = [
    { resourceType: "DOCTOR" as const, resourceId: options.doctor },
    { resourceType: "PATIENT" as const, resourceId: options.patient },
  ];
  const reservations = resources.flatMap((resource) => options.slots.map((slotAt) => ({
    clinic: options.clinic, appointment: options.appointment, resourceType: resource.resourceType,
    resourceId: resource.resourceId, slotAt, active: true,
  })));
  await AppointmentSlotModel.insertMany(reservations, { session: options.session, ordered: true });
}

function isDuplicateKey(error: unknown): boolean {
  return error instanceof mongoose.mongo.MongoServerError && error.code === 11000;
}

export async function createAppointment(clinicId: string, actorId: string, input: AppointmentInput): Promise<string> {
  await connectToDatabase();
  const clinic = new Types.ObjectId(clinicId);
  const actor = new Types.ObjectId(actorId);
  const appointmentNumber = await nextAppointmentNumber(clinic);
  const session = await mongoose.startSession();
  let createdId = "";
  try {
    await session.withTransaction(async () => {
      const schedule = await resolveSchedule(clinic, input, session);
      const appointmentId = new Types.ObjectId();
      await AppointmentModel.create([{
        _id: appointmentId, clinic, patient: new Types.ObjectId(input.patientId), doctor: new Types.ObjectId(input.doctorId),
        appointmentNumber, reason: input.reason, notes: input.notes, startAt: schedule.startAt, endAt: schedule.endAt,
        timezone: schedule.timezone, status: "SCHEDULED", createdBy: actor, updatedBy: actor,
      }], { session });
      await reserveSlots({ clinic, appointment: appointmentId, patient: new Types.ObjectId(input.patientId), doctor: new Types.ObjectId(input.doctorId), slots: schedule.slots, session });
      createdId = appointmentId.toString();
    });
    return createdId;
  } catch (error) {
    if (isDuplicateKey(error)) throw new AppointmentConflictError();
    throw error;
  } finally { await session.endSession(); }
}

const allowedTransitions: Record<"SCHEDULED" | "CONFIRMED", AppointmentStatus[]> = {
  SCHEDULED: ["CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"],
  CONFIRMED: ["COMPLETED", "CANCELLED", "NO_SHOW"],
};

export async function transitionAppointment(clinicId: string, appointmentId: string, actorId: string, status: AppointmentStatus, cancellationReason?: string) {
  await connectToDatabase();
  const session = await mongoose.startSession();
  try {
    let result: { id: string; status: AppointmentStatus } | null = null;
    await session.withTransaction(async () => {
      const appointment = await AppointmentModel.findOne({ _id: appointmentId, clinic: clinicId }).session(session);
      if (!appointment) throw new AppointmentNotFoundError();
      if (!allowedTransitions[appointment.status as keyof typeof allowedTransitions]?.includes(status)) throw new AppointmentInputError("This appointment status change is not allowed.");
      appointment.status = status;
      appointment.updatedBy = new Types.ObjectId(actorId);
      if (status === "CANCELLED") {
        appointment.cancelledBy = new Types.ObjectId(actorId);
        appointment.cancelledAt = new Date();
        appointment.cancellationReason = cancellationReason;
      }
      if (status === "CANCELLED" || status === "COMPLETED" || status === "NO_SHOW") {
        await AppointmentSlotModel.updateMany({ clinic: clinicId, appointment: appointment._id, active: true }, { $set: { active: false } }, { session });
      }
      await appointment.save({ session });
      result = { id: appointment._id.toString(), status };
    });
    if (!result) throw new AppointmentNotFoundError();
    return result;
  } finally { await session.endSession(); }
}

export async function rescheduleAppointment(clinicId: string, appointmentId: string, actorId: string, input: AppointmentInput) {
  await connectToDatabase();
  const clinic = new Types.ObjectId(clinicId);
  const session = await mongoose.startSession();
  try {
    let result: { id: string; appointmentNumber: string } | null = null;
    await session.withTransaction(async () => {
      const appointment = await AppointmentModel.findOne({ _id: appointmentId, clinic }).session(session);
      if (!appointment) throw new AppointmentNotFoundError();
      if (appointment.status !== "SCHEDULED" && appointment.status !== "CONFIRMED") throw new AppointmentInputError("Only scheduled or confirmed appointments can be rescheduled.");
      const schedule = await resolveSchedule(clinic, input, session);
      await AppointmentSlotModel.updateMany({ clinic, appointment: appointment._id, active: true }, { $set: { active: false } }, { session });
      appointment.patient = new Types.ObjectId(input.patientId);
      appointment.doctor = new Types.ObjectId(input.doctorId);
      appointment.startAt = schedule.startAt;
      appointment.endAt = schedule.endAt;
      appointment.timezone = schedule.timezone;
      appointment.reason = input.reason;
      appointment.notes = input.notes;
      appointment.updatedBy = new Types.ObjectId(actorId);
      await reserveSlots({ clinic, appointment: appointment._id, patient: appointment.patient, doctor: appointment.doctor, slots: schedule.slots, session });
      await appointment.save({ session });
      result = { id: appointment._id.toString(), appointmentNumber: appointment.appointmentNumber };
    });
    if (!result) throw new AppointmentNotFoundError();
    return result;
  } catch (error) {
    if (isDuplicateKey(error)) throw new AppointmentConflictError();
    throw error;
  } finally { await session.endSession(); }
}

export async function getAppointment(clinicId: string, appointmentId: string, doctorScopeId?: string | null) {
  await connectToDatabase();
  const filter: Record<string, unknown> = { _id: appointmentId, clinic: clinicId };
  if (doctorScopeId) filter.doctor = doctorScopeId;
  const appointment = await AppointmentModel.findOne(filter).lean();
  if (!appointment) return null;
  const [patient, doctor] = await Promise.all([
    PatientModel.findOne({ _id: appointment.patient, clinic: clinicId }).select("patientNumber firstName lastName contactPhone").lean(),
    DoctorModel.findOne({ _id: appointment.doctor, clinic: clinicId }).select("doctorNumber firstName lastName specialization").lean(),
  ]);
  return {
    id: appointment._id.toString(), appointmentNumber: appointment.appointmentNumber,
    patient: patient ? { id: patient._id.toString(), patientNumber: patient.patientNumber, name: `${patient.firstName} ${patient.lastName}`, contactPhone: patient.contactPhone } : null,
    doctor: doctor ? { id: doctor._id.toString(), doctorNumber: doctor.doctorNumber, name: `${doctor.firstName} ${doctor.lastName}`, specialization: doctor.specialization } : null,
    reason: appointment.reason ?? "", notes: appointment.notes ?? "", startAt: appointment.startAt.toISOString(), endAt: appointment.endAt.toISOString(),
    timezone: appointment.timezone, status: appointment.status, cancellationReason: appointment.cancellationReason ?? "",
    cancelledAt: appointment.cancelledAt?.toISOString() ?? null, createdAt: appointment.createdAt?.toISOString() ?? "",
  };
}

export async function listAppointments(options: { clinicId: string; page: number; search: string; status: string; from?: Date; to?: Date; doctorScopeId?: string | null; pageSize?: number }) {
  await connectToDatabase();
  const query: Record<string, unknown> = { clinic: new Types.ObjectId(options.clinicId) };
  if (options.doctorScopeId) query.doctor = new Types.ObjectId(options.doctorScopeId);
  if (options.status !== "all") query.status = options.status;
  if (options.from || options.to) query.startAt = { ...(options.from ? { $gte: options.from } : {}), ...(options.to ? { $lt: options.to } : {}) };
  if (options.search) {
    const expression = new RegExp(options.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const [patients, doctors] = await Promise.all([
      PatientModel.find({ clinic: options.clinicId, $or: [{ firstName: expression }, { lastName: expression }, { patientNumber: expression }] }).select("_id").limit(100).lean(),
      DoctorModel.find({ clinic: options.clinicId, $or: [{ firstName: expression }, { lastName: expression }, { doctorNumber: expression }] }).select("_id").limit(100).lean(),
    ]);
    query.$or = [{ appointmentNumber: expression }, { patient: { $in: patients.map((item) => item._id) } }, { doctor: { $in: doctors.map((item) => item._id) } }];
  }
  const total = await AppointmentModel.countDocuments(query);
  const pageSize = Math.max(1, Math.min(200, options.pageSize ?? appointmentPageSize));
  const totalPages = Math.ceil(total / pageSize);
  const page = totalPages ? Math.min(options.page, totalPages) : 1;
  const rows = await AppointmentModel.find(query).sort({ startAt: 1, _id: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean();
  const [patients, doctors] = await Promise.all([
    PatientModel.find({ clinic: options.clinicId, _id: { $in: rows.map((row) => row.patient) } }).select("patientNumber firstName lastName").lean(),
    DoctorModel.find({ clinic: options.clinicId, _id: { $in: rows.map((row) => row.doctor) } }).select("doctorNumber firstName lastName").lean(),
  ]);
  const patientMap = new Map(patients.map((item) => [item._id.toString(), item]));
  const doctorMap = new Map(doctors.map((item) => [item._id.toString(), item]));
  return {
    items: rows.map((row) => {
      const patient = patientMap.get(row.patient.toString()); const doctor = doctorMap.get(row.doctor.toString());
      return {
        id: row._id.toString(), appointmentNumber: row.appointmentNumber,
        patientName: patient ? `${patient.patientNumber} · ${patient.firstName} ${patient.lastName}` : "Patient unavailable",
        doctorName: doctor ? `${doctor.doctorNumber} · ${doctor.firstName} ${doctor.lastName}` : "Doctor unavailable",
        startAt: row.startAt.toISOString(), endAt: row.endAt.toISOString(), timezone: row.timezone, status: row.status,
      };
    }), total, page, totalPages, pageSize,
  };
}

export async function listActiveAppointmentOptions(clinicId: string) {
  await connectToDatabase();
  const [patients, doctors] = await Promise.all([
    PatientModel.find({ clinic: clinicId, status: "ACTIVE" }).select("_id patientNumber firstName lastName").sort({ lastName: 1, firstName: 1 }).limit(200).lean(),
    DoctorModel.find({ clinic: clinicId, status: "ACTIVE" }).select("_id doctorNumber firstName lastName specialization").sort({ lastName: 1, firstName: 1 }).limit(200).lean(),
  ]);
  return {
    patients: patients.map((item) => ({ id: item._id.toString(), label: `${item.patientNumber} · ${item.firstName} ${item.lastName}` })),
    doctors: doctors.map((item) => ({ id: item._id.toString(), label: `${item.doctorNumber} · ${item.firstName} ${item.lastName}`, specialization: item.specialization })),
  };
}

export async function getDoctorAvailability(clinicId: string, doctorId: string): Promise<DoctorAvailability | null> {
  await connectToDatabase();
  const [doctor, availability] = await Promise.all([
    DoctorModel.findOne({ _id: doctorId, clinic: clinicId }).select("_id").lean(),
    DoctorAvailabilityModel.findOne({ clinic: clinicId, doctor: doctorId }).lean(),
  ]);
  return doctor ? availability : null;
}

export async function saveDoctorAvailability(clinicId: string, doctorId: string, actorId: string, input: AvailabilityInput) {
  await connectToDatabase();
  const doctor = await DoctorModel.exists({ _id: doctorId, clinic: clinicId });
  if (!doctor) return null;
  return DoctorAvailabilityModel.findOneAndUpdate(
    { clinic: clinicId, doctor: doctorId },
    { $set: { weeklyHours: input.weeklyHours, unavailableDays: input.unavailableDays, updatedBy: new Types.ObjectId(actorId) }, $setOnInsert: { clinic: new Types.ObjectId(clinicId), doctor: new Types.ObjectId(doctorId) } },
    { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
  ).lean();
}

export async function getClinicTimezone(clinicId: string) {
  await connectToDatabase();
  return ClinicModel.findOne({ _id: clinicId, isActive: true }).select("timezone").lean();
}
