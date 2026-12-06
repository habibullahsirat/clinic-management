import { loadEnvConfig } from "@next/env";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import net from "node:net";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { hashPassword } from "@/lib/auth/password";
import { createOwnerInvitation, hashInvitationToken, revokeOwnerInvitation } from "@/lib/clinics/invitations";
import { ClinicInvitationModel } from "@/lib/models/ClinicInvitation";
import { ClinicModel } from "@/lib/models/clinic";
import { DoctorModel } from "@/lib/models/Doctor";
import { LoginAttemptModel } from "@/lib/models/LoginAttempt";
import { MembershipModel } from "@/lib/models/membership";
import { PatientModel } from "@/lib/models/Patient";
import { PatientSequenceModel } from "@/lib/models/PatientSequence";
import { PatientDoctorAssignmentModel } from "@/lib/models/PatientDoctorAssignment";
import { AppointmentModel } from "@/lib/models/Appointment";
import { AppointmentSlotModel } from "@/lib/models/AppointmentSlot";
import { EncounterModel } from "@/lib/models/Encounter";
import { DoctorAvailabilityModel } from "@/lib/models/DoctorAvailability";
import { SessionModel } from "@/lib/models/Session";
import { UserModel } from "@/lib/models/user";
import { connectToDatabase } from "@/lib/mongodb";

loadEnvConfig(process.cwd());

const testDatabaseName = "mediflow_test";
const testUri = process.env.MONGODB_TEST_URI;
if (!testUri) throw new Error("MONGODB_TEST_URI is required; clinic integration tests never fall back to MONGODB_URI.");
const devUri = process.env.MONGODB_URI;
if (!devUri || decodeURIComponent(new URL(devUri).pathname.slice(1).split("/")[0] ?? "") !== "mediflow_dev") {
  throw new Error("MONGODB_URI must remain explicitly configured for mediflow_dev while MONGODB_TEST_URI targets mediflow_test.");
}
if (decodeURIComponent(new URL(testUri).pathname.slice(1).split("/")[0] ?? "") !== testDatabaseName || testUri === devUri) {
  throw new Error("Clinic integration tests require a distinct URI targeting exactly mediflow_test.");
}
if (process.env.NODE_ENV === "production") throw new Error("Clinic integration tests are disabled in production.");

process.env.MONGODB_URI = testUri;
process.env.AUTH_SECRET = randomBytes(32).toString("base64url");
process.env.EMAILJS_SERVICE_ID = "";
process.env.EMAILJS_TEMPLATE_ID = "";
process.env.EMAILJS_PUBLIC_KEY = "";
process.env.EMAILJS_PRIVATE_KEY = "";

const appOrigin = process.env.NEXT_PUBLIC_APP_URL;
if (!appOrigin) throw new Error("NEXT_PUBLIC_APP_URL is required for clinic integration tests.");
const appUrl = new URL(appOrigin);
if (appUrl.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(appUrl.hostname)) {
  throw new Error("Clinic integration tests require a local HTTP application origin.");
}
const port = Number(appUrl.port || "80");
const baseUrl = appUrl.origin;
const prefix = `clinic-it-${randomUUID()}`;
const testPassword = "Clinic-Integration-Passphrase-2026!";
const userIds: mongoose.Types.ObjectId[] = [];
const clinicIds: mongoose.Types.ObjectId[] = [];
const invitationIds: mongoose.Types.ObjectId[] = [];
let server: ChildProcess | undefined;
let serverOutput = "";
let adminCookie = "";
let regularCookie = "";
const adminEmail = `${prefix}-admin@example.test`;
const regularEmail = `${prefix}-regular@example.test`;

function assertDatabaseName(uri: string, expected: string): void {
  assert.equal(decodeURIComponent(new URL(uri).pathname.slice(1).split("/")[0] ?? ""), expected);
}

async function ensurePortIsFree(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", () => reject(new Error(`Port ${port} is already in use; refusing to test against an unknown application server.`)));
    probe.listen(port, "127.0.0.1", () => probe.close((error) => error ? reject(error) : resolve()));
  });
}

async function startApplication(): Promise<void> {
  await ensurePortIsFree();
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      MONGODB_URI: testUri,
      AUTH_SECRET: process.env.AUTH_SECRET,
      EMAILJS_SERVICE_ID: "",
      EMAILJS_TEMPLATE_ID: "",
      EMAILJS_PUBLIC_KEY: "",
      EMAILJS_PRIVATE_KEY: "",
      NEXT_PUBLIC_APP_URL: appUrl.origin,
      NODE_ENV: "production",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout?.on("data", (chunk: Buffer) => { serverOutput = `${serverOutput}${chunk.toString("utf8")}`.slice(-6000); });
  server.stderr?.on("data", (chunk: Buffer) => { serverOutput = `${serverOutput}${chunk.toString("utf8")}`.slice(-6000); });
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next.js clinic test server exited early. ${serverOutput}`);
    try {
      const response = await fetch(`${baseUrl}/login`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  throw new Error(`Next.js clinic test server did not become ready. ${serverOutput}`);
}

async function stopApplication(): Promise<void> {
  if (!server || server.exitCode !== null) return;
  server.kill();
  await Promise.race([once(server, "exit"), new Promise((resolve) => setTimeout(resolve, 5_000))]);
}

async function signIn(email: string): Promise<string> {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json", origin: appUrl.origin }, body: JSON.stringify({ email, password: testPassword }),
  });
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie")?.split(";", 1)[0];
  assert.ok(cookie);
  return cookie;
}

async function createFixtureClinic(label: string, email = `${prefix}-${label}@example.test`) {
  const clinic = await ClinicModel.create({
    name: `${prefix} ${label}`,
    slug: `${prefix}-${label}`,
    email,
    phone: "555-0199",
    address: { line1: "10 Test Street", city: "Test City", postalCode: "12345", country: "US" },
    timezone: "UTC",
    currency: "USD",
  });
  clinicIds.push(clinic._id);
  return clinic;
}

async function createFixtureInvitation(clinicId: string, email: string) {
  const invitation = await createOwnerInvitation({ clinicId, email, createdBy: userIds[0]!.toString(), replaceExisting: false });
  invitationIds.push(new mongoose.Types.ObjectId(invitation.invitationId));
  return invitation;
}

async function testDoctorManagement(): Promise<void> {
  const clinicA = await createFixtureClinic("doctors-a");
  const clinicB = await createFixtureClinic("doctors-b");
  const regularId = userIds[1]!;
  const linkedUser = await UserModel.create({ firstName: "Linked", lastName: "Doctor", email: `${prefix}-linked-doctor@example.test`, passwordHash: await hashPassword(testPassword), platformRole: "USER", isActive: true });
  userIds.push(linkedUser._id);
  const secondManager = await UserModel.create({ firstName: "Clinic", lastName: "Manager", email: `${prefix}-manager-b@example.test`, passwordHash: await hashPassword(testPassword), platformRole: "USER", isActive: true });
  userIds.push(secondManager._id);
  await MembershipModel.create([
    { user: regularId, clinic: clinicA._id, role: "MANAGER", status: "ACTIVE" },
    { user: regularId, clinic: clinicB._id, role: "DOCTOR", status: "ACTIVE" },
    { user: linkedUser._id, clinic: clinicA._id, role: "DOCTOR", status: "ACTIVE" },
    { user: linkedUser._id, clinic: clinicB._id, role: "DOCTOR", status: "ACTIVE" },
    { user: secondManager._id, clinic: clinicB._id, role: "MANAGER", status: "ACTIVE" },
  ]);
  const doctorCookie = await signIn(linkedUser.email);
  const managerBCookie = await signIn(secondManager.email);
  const patientResponse = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/patients`, {
    method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" },
    body: JSON.stringify({ firstName: "Sequence", lastName: "Check", contactPhone: "555-555-0191" }),
  });
  assert.equal(patientResponse.status, 201);
  assert.equal((await patientResponse.json() as { patientNumber: string }).patientNumber, "PT-000001");

  const payload = { clinicId: clinicB._id.toString(), doctorNumber: "FORGED-000", userId: new mongoose.Types.ObjectId().toString(), status: "INACTIVE", firstName: "Jordan", lastName: "Care", email: `${prefix}-doctor@example.test`, phone: "+1 206 555 0180", specialization: "Family Medicine", qualifications: ["MD", "Board Certification"], experienceYears: 8, licenseNumber: "WA-MD-008", userEmail: linkedUser.email };
  const unauthorised = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/doctors`, { method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify(payload) });
  assert.equal(unauthorised.status, 403);
  const doctorRoleCreate = await fetch(`${baseUrl}/api/clinic/${clinicB._id}/doctors`, { method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify(payload) });
  assert.equal(doctorRoleCreate.status, 403);

  const createdResponse = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/doctors`, { method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify(payload) });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json() as { doctorId: string; doctorNumber: string };
  assert.equal(created.doctorNumber, "DR-000001");
  const doctor = await DoctorModel.findById(created.doctorId);
  assert.equal(doctor?.clinic.toString(), clinicA._id.toString());
  assert.equal(doctor?.doctorNumber, created.doctorNumber);
  assert.equal(doctor?.status, "ACTIVE");
  assert.equal(doctor?.user?.toString(), linkedUser._id.toString());
  assert.equal((await UserModel.findById(linkedUser._id))?.platformRole, "USER");
  assert.equal(await MembershipModel.countDocuments({ user: linkedUser._id }), 2);

  const doctorRead = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/doctors/${created.doctorId}`, { headers: { cookie: doctorCookie } });
  assert.equal(doctorRead.status, 200);
  const doctorWrite = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/doctors/${created.doctorId}`, { method: "PATCH", headers: { origin: appUrl.origin, cookie: doctorCookie, "content-type": "application/json" }, body: JSON.stringify({ firstName: "Changed" }) });
  assert.equal(doctorWrite.status, 403);
  const crossClinicRead = await fetch(`${baseUrl}/api/clinic/${clinicB._id}/doctors/${created.doctorId}`, { headers: { cookie: regularCookie } });
  assert.equal(crossClinicRead.status, 404);
  const duplicateUserLink = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/doctors`, { method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ ...payload, email: `${prefix}-second-doctor@example.test`, userEmail: linkedUser.email }) });
  assert.equal(duplicateUserLink.status, 409);
  await assert.rejects(DoctorModel.create({
    clinic: clinicA._id, doctorNumber: created.doctorNumber, firstName: "Duplicate", lastName: "Doctor",
    email: `${prefix}-duplicate@example.test`, phone: "555-555-0181", specialization: "Family Medicine",
    qualifications: ["MD"], experienceYears: 0, createdBy: regularId, updatedBy: regularId,
  }), (error: unknown) => error instanceof mongoose.mongo.MongoServerError && error.code === 11000);

  const clinicBCreate = await fetch(`${baseUrl}/api/clinic/${clinicB._id}/doctors`, { method: "POST", headers: { origin: appUrl.origin, cookie: managerBCookie, "content-type": "application/json" }, body: JSON.stringify({ ...payload, clinicId: clinicA._id.toString(), userEmail: "", doctorNumber: "FORGED" }) });
  assert.equal(clinicBCreate.status, 201);
  const secondClinicDoctor = await clinicBCreate.json() as { doctorNumber: string };
  assert.equal(secondClinicDoctor.doctorNumber, "DR-000001");
}

async function testEncounterManagement(): Promise<void> {
  const clinic = await createFixtureClinic("encounters");
  const managerId = userIds[1]!;
  const doctorUser = await UserModel.create({ firstName: "Clinical", lastName: "Doctor", email: `${prefix}-clinical-doctor@example.test`, passwordHash: await hashPassword(testPassword), platformRole: "USER", isActive: true });
  userIds.push(doctorUser._id);
  await MembershipModel.create([
    { user: managerId, clinic: clinic._id, role: "MANAGER", status: "ACTIVE" },
    { user: doctorUser._id, clinic: clinic._id, role: "DOCTOR", status: "ACTIVE" },
  ]);
  const doctorCookie = await signIn(doctorUser.email);
  const patient = await PatientModel.create({ clinic: clinic._id, patientNumber: "PT-ENC-1", firstName: "Clinical", lastName: "Patient", contactPhone: "555-0131", status: "ACTIVE", createdBy: managerId, updatedBy: managerId });
  const doctor = await DoctorModel.create({ clinic: clinic._id, doctorNumber: "DR-ENC-1", firstName: "Clinical", lastName: "Doctor", email: doctorUser.email, phone: "555-0132", specialization: "Family Medicine", qualifications: ["MD"], experienceYears: 4, user: doctorUser._id, status: "ACTIVE", createdBy: managerId, updatedBy: managerId });
  await PatientDoctorAssignmentModel.create({ clinic: clinic._id, patient: patient._id, doctor: doctor._id, status: "ACTIVE", assignedBy: managerId });
  const appointment = await AppointmentModel.create({ clinic: clinic._id, patient: patient._id, doctor: doctor._id, appointmentNumber: "AP-ENC-1", startAt: new Date("2099-02-03T17:00:00Z"), endAt: new Date("2099-02-03T17:30:00Z"), timezone: "UTC", status: "CONFIRMED", createdBy: managerId, updatedBy: managerId });
  const endpoint = `${baseUrl}/api/clinic/${clinic._id}/encounters`;
  const payload = { appointmentId: appointment._id.toString(), chiefComplaint: "Persistent cough", symptoms: ["cough"], diagnoses: ["Acute cough"], vitalSigns: { systolicBloodPressure: 120, diastolicBloodPressure: 80 } };
  assert.equal((await fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify(payload) })).status, 403);
  const response = await fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: doctorCookie, "content-type": "application/json" }, body: JSON.stringify(payload) });
  assert.equal(response.status, 201);
  const { encounterId } = await response.json() as { encounterId: string };
  const record = await EncounterModel.findById(encounterId).lean();
  assert.ok(record);
  assert.equal(record.clinic.toString(), clinic._id.toString());
  assert.equal(record.doctor.toString(), doctor._id.toString());
  assert.match(record.encounterNumber, /^EN-\d{6,}$/);
  assert.equal(record.status, "DRAFT");
  assert.equal(record.vitalSigns?.systolicBloodPressure, 120);
  assert.equal((await fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: doctorCookie, "content-type": "application/json" }, body: JSON.stringify(payload) })).status, 409);
  const walkIn = await fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: doctorCookie, "content-type": "application/json" }, body: JSON.stringify({ patientId: patient._id.toString(), chiefComplaint: "Walk-in review" }) });
  assert.equal(walkIn.status, 201);
  const unassignedPatient = await PatientModel.create({ clinic: clinic._id, patientNumber: "PT-ENC-2", firstName: "Unassigned", lastName: "Patient", contactPhone: "555-0133", status: "ACTIVE", createdBy: managerId, updatedBy: managerId });
  assert.equal((await fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: doctorCookie, "content-type": "application/json" }, body: JSON.stringify({ patientId: unassignedPatient._id.toString(), chiefComplaint: "Not assigned" }) })).status, 400);
  const foreignClinic = await createFixtureClinic("encounters-foreign");
  const foreignPatient = await PatientModel.create({ clinic: foreignClinic._id, patientNumber: "PT-ENC-X", firstName: "Foreign", lastName: "Patient", contactPhone: "555-0134", status: "ACTIVE", createdBy: managerId, updatedBy: managerId });
  assert.equal((await fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: doctorCookie, "content-type": "application/json" }, body: JSON.stringify({ patientId: foreignPatient._id.toString(), chiefComplaint: "Cross-clinic attempt" }) })).status, 404);
  const managerDetail = await fetch(`${endpoint}/${encounterId}`, { headers: { cookie: regularCookie } });
  assert.equal(managerDetail.status, 200);
  const update = await fetch(`${endpoint}/${encounterId}`, { method: "PATCH", headers: { origin: appUrl.origin, cookie: doctorCookie, "content-type": "application/json" }, body: JSON.stringify({ chiefComplaint: "Persistent cough", symptoms: ["cough"], diagnoses: ["Acute cough"], status: "IN_PROGRESS" }) });
  assert.equal(update.status, 200);
  assert.equal((await fetch(`${endpoint}/${encounterId}/finalize`, { method: "POST", headers: { origin: appUrl.origin, cookie: doctorCookie } })).status, 200);
  assert.equal((await EncounterModel.findById(encounterId))?.status, "FINALIZED");
  assert.equal((await fetch(`${endpoint}/${encounterId}`, { method: "PATCH", headers: { origin: appUrl.origin, cookie: doctorCookie, "content-type": "application/json" }, body: JSON.stringify({ chiefComplaint: "Changed", symptoms: [], diagnoses: [] }) })).status, 409);
}

before(async () => {
  assertDatabaseName(testUri, testDatabaseName);
  assertDatabaseName(devUri, "mediflow_dev");
  await connectToDatabase();
  assert.equal(mongoose.connection.db?.databaseName, testDatabaseName);
  await mongoose.connection.db?.admin().ping();
  for (const model of [UserModel, ClinicModel, MembershipModel, SessionModel, LoginAttemptModel, ClinicInvitationModel, PatientSequenceModel, PatientModel, DoctorModel, PatientDoctorAssignmentModel, DoctorAvailabilityModel, AppointmentModel, AppointmentSlotModel, EncounterModel]) {
    await model.createIndexes();
  }

  const admin = await UserModel.create({ firstName: "Clinic", lastName: "Tester", email: adminEmail, passwordHash: await hashPassword(testPassword), platformRole: "PLATFORM_ADMIN", isActive: true });
  userIds.push(admin._id);
  const regular = await UserModel.create({ firstName: "Ordinary", lastName: "Tester", email: regularEmail, passwordHash: await hashPassword(testPassword), platformRole: "USER", isActive: true });
  userIds.push(regular._id);
  await startApplication();
  adminCookie = await signIn(adminEmail);
  regularCookie = await signIn(regularEmail);
});

after(async () => {
  await stopApplication();
  try {
    if (mongoose.connection.readyState !== 1 && testUri) await mongoose.connect(testUri, { autoIndex: false, serverSelectionTimeoutMS: 15_000 });
    if (mongoose.connection.db?.databaseName === testDatabaseName) {
      const prefixUsers = await UserModel.find({ email: { $regex: `^${prefix}-` } }).select("_id");
      const prefixClinics = await ClinicModel.find({ slug: { $regex: `^${prefix}-` } }).select("_id");
      const cleanupUserIds = [...new Map([...userIds, ...prefixUsers.map((user) => user._id)].map((id) => [id.toString(), id])).values()];
      const cleanupClinicIds = [...new Map([...clinicIds, ...prefixClinics.map((clinic) => clinic._id)].map((id) => [id.toString(), id])).values()];
      if (invitationIds.length || cleanupClinicIds.length) {
        await ClinicInvitationModel.deleteMany({ $or: [
          ...(invitationIds.length ? [{ _id: { $in: invitationIds } }] : []),
          ...(cleanupClinicIds.length ? [{ clinic: { $in: cleanupClinicIds } }] : []),
        ] });
      }
      if (cleanupUserIds.length) await SessionModel.deleteMany({ user: { $in: cleanupUserIds } });
      if (cleanupUserIds.length || cleanupClinicIds.length) {
        await MembershipModel.deleteMany({ $or: [
          ...(cleanupUserIds.length ? [{ user: { $in: cleanupUserIds } }] : []),
          ...(cleanupClinicIds.length ? [{ clinic: { $in: cleanupClinicIds } }] : []),
        ] });
      }
      if (cleanupClinicIds.length) {
        await AppointmentSlotModel.deleteMany({ clinic: { $in: cleanupClinicIds } });
        await EncounterModel.deleteMany({ clinic: { $in: cleanupClinicIds } });
        await AppointmentModel.deleteMany({ clinic: { $in: cleanupClinicIds } });
        await DoctorAvailabilityModel.deleteMany({ clinic: { $in: cleanupClinicIds } });
        await PatientDoctorAssignmentModel.deleteMany({ clinic: { $in: cleanupClinicIds } });
        await DoctorModel.deleteMany({ clinic: { $in: cleanupClinicIds } });
        await PatientModel.deleteMany({ clinic: { $in: cleanupClinicIds } });
        await PatientSequenceModel.deleteMany({ clinic: { $in: cleanupClinicIds } });
        assert.equal(await DoctorModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
        assert.equal(await PatientModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
        assert.equal(await PatientSequenceModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
      }
      if (cleanupClinicIds.length) await ClinicModel.deleteMany({ _id: { $in: cleanupClinicIds } });
      if (cleanupUserIds.length) await UserModel.deleteMany({ _id: { $in: cleanupUserIds } });
      assert.equal(await UserModel.countDocuments({ email: { $regex: `^${prefix}-` } }), 0);
      assert.equal(await ClinicModel.countDocuments({ slug: { $regex: `^${prefix}-` } }), 0);
      if (cleanupClinicIds.length) {
        assert.equal(await PatientDoctorAssignmentModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
        assert.equal(await AppointmentSlotModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
        assert.equal(await EncounterModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
        assert.equal(await AppointmentModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
        assert.equal(await DoctorAvailabilityModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
        assert.equal(await ClinicInvitationModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
        assert.equal(await MembershipModel.countDocuments({ clinic: { $in: cleanupClinicIds } }), 0);
      }
      if (cleanupUserIds.length) assert.equal(await SessionModel.countDocuments({ user: { $in: cleanupUserIds } }), 0);
    }
  } finally {
    await mongoose.disconnect();
  }
});

test("clinic administration and initial owner invitations are isolated to mediflow_test", async (t) => {
  const createPayload = {
    name: `${prefix} single`, slug: `${prefix}-single`, email: `${prefix}-contact@example.test`, phone: "555-0123",
    address: { line1: "1 Clinic Way", city: "Testville", region: "WA", postalCode: "98000", country: "US" },
    timezone: "America/Los_Angeles", currency: "USD", settings: { locale: "en-US", timeFormat: "12h" }, ownerEmail: `${prefix}-initial-owner@example.test`,
  };

  await t.test("unauthenticated and ordinary users cannot manage clinics", async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/admin/clinics`, { method: "POST", headers: { origin: appUrl.origin, "content-type": "application/json" }, body: JSON.stringify(createPayload) });
    assert.equal(unauthenticated.status, 401);
    const regular = await fetch(`${baseUrl}/api/admin/clinics`, { method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify(createPayload) });
    assert.equal(regular.status, 403);
    const csrf = await fetch(`${baseUrl}/api/admin/clinics`, { method: "POST", headers: { origin: "https://attacker.invalid", cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify(createPayload) });
    assert.equal(csrf.status, 403);
  });

  let clinicId = "";
  await t.test("platform administrator provisions a clinic with a hash-only pending owner invitation", async () => {
    const response = await fetch(`${baseUrl}/api/admin/clinics`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify(createPayload),
    });
    assert.equal(response.status, 201);
    const payload = await response.json() as { clinicId: string; emailDelivery: string; message: string };
    clinicId = payload.clinicId;
    clinicIds.push(new mongoose.Types.ObjectId(clinicId));
    assert.equal(payload.emailDelivery, "failed");
    assert.match(payload.message, /email was not sent/i);
    assert.equal(JSON.stringify(payload).includes("token"), false);
    assert.equal(JSON.stringify(payload).includes("accept-invitation"), false);
    assert.equal(serverOutput.includes("accept-invitation?token="), false);

    const invitation = await ClinicInvitationModel.findOne({ clinic: clinicId, email: createPayload.ownerEmail }).select("+tokenHash");
    assert.ok(invitation);
    invitationIds.push(invitation._id);
    assert.match(invitation.tokenHash, /^[a-f0-9]{64}$/);
    assert.equal(invitation.toJSON().tokenHash, undefined);
    assert.equal(invitation.status, "PENDING");
    assert.equal(invitation.deliveryStatus, "FAILED");
  });

  await t.test("server-rendered listing uses search and details return only clinic and owner data", async () => {
    const listing = await fetch(`${baseUrl}/admin/clinics?q=${encodeURIComponent("single")}`, { headers: { cookie: adminCookie } });
    assert.equal(listing.status, 200);
    const listingHtml = await listing.text();
    assert.match(listingHtml, new RegExp(createPayload.slug));
    const detail = await fetch(`${baseUrl}/admin/clinics/${clinicId}`, { headers: { cookie: adminCookie } });
    assert.equal(detail.status, 200);
    const detailHtml = await detail.text();
    assert.match(detailHtml, new RegExp(createPayload.slug));
    assert.equal(detailHtml.includes("passwordHash"), false);
    assert.equal(detailHtml.includes("tokenHash"), false);
  });

  await t.test("duplicate slugs and unauthorized status or invitation mutations are rejected", async () => {
    const duplicate = await fetch(`${baseUrl}/api/admin/clinics`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify(createPayload),
    });
    assert.equal(duplicate.status, 409);
    const status = await fetch(`${baseUrl}/api/admin/clinics/${clinicId}`, {
      method: "PATCH", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ isActive: false }),
    });
    assert.equal(status.status, 403);
    const invite = await fetch(`${baseUrl}/api/admin/clinics/${clinicId}/invitations`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ email: "other@example.test" }),
    });
    assert.equal(invite.status, 403);
  });

  await t.test("deactivated clinics reject owner invitations and can be safely reactivated", async () => {
    const setStatus = (isActive: boolean) => fetch(`${baseUrl}/api/admin/clinics/${clinicId}`, {
      method: "PATCH", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify({ isActive }),
    });
    assert.equal((await setStatus(false)).status, 200);
    const deactivatedInvitation = await ClinicInvitationModel.findOne({ clinic: clinicId }).sort({ createdAt: -1 });
    assert.equal(deactivatedInvitation?.status, "REVOKED");
    const blocked = await fetch(`${baseUrl}/api/admin/clinics/${clinicId}/invitations`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify({ email: `${prefix}-other-owner@example.test` }),
    });
    assert.equal(blocked.status, 409);
    assert.equal((await setStatus(true)).status, 200);
    assert.equal((await ClinicInvitationModel.findOne({ clinic: clinicId }).sort({ createdAt: -1 }))?.status, "REVOKED");
    const freshInvitation = await fetch(`${baseUrl}/api/admin/clinics/${clinicId}/invitations`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ email: createPayload.ownerEmail }),
    });
    assert.equal(freshInvitation.status, 201);
  });

  await t.test("patient API derives clinic ownership from the authorized route and blocks cross-clinic reads and writes", async () => {
    const clinicA = await createFixtureClinic("patients-a");
    const clinicB = await createFixtureClinic("patients-b");
    const regularId = userIds[1]!;
    await MembershipModel.create([
      { user: regularId, clinic: clinicA._id, role: "MANAGER", status: "ACTIVE" },
      { user: regularId, clinic: clinicB._id, role: "DOCTOR", status: "ACTIVE" },
    ]);
    const clinicPicker = await fetch(`${baseUrl}/clinic`, { headers: { cookie: regularCookie } });
    assert.equal(clinicPicker.status, 200);
    assert.match(await clinicPicker.text(), new RegExp(`${prefix}-patients-a`));
    const anonymousPicker = await fetch(`${baseUrl}/clinic`, { redirect: "manual" });
    const anonymousBody = await anonymousPicker.text();
    assert.ok(anonymousPicker.status === 307 || /\/login/.test(anonymousBody));
    const unauthorized = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/patients`, { method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify({ firstName: "No", lastName: "Access", contactPhone: "555-555-1212" }) });
    assert.equal(unauthorized.status, 403);

    const create = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/patients`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" },
      body: JSON.stringify({ clinicId: clinicB._id.toString(), patientNumber: "ATTACKER-CHOSEN", status: "INACTIVE", firstName: "Jamie", lastName: "Patient", contactPhone: "+1 206 555 0111" }),
    });
    assert.equal(create.status, 201);
    const created = await create.json() as { patientId: string; patientNumber: string };
    assert.match(created.patientNumber, /^PT-\d{6,}$/);
    const persisted = await PatientModel.findById(created.patientId);
    assert.equal(persisted?.clinic.toString(), clinicA._id.toString());
    assert.equal(persisted?.patientNumber, created.patientNumber);
    assert.equal(persisted?.status, "ACTIVE");
    await assert.rejects(PatientModel.create({
      clinic: clinicA._id, patientNumber: created.patientNumber, firstName: "Another", lastName: "Patient",
      contactPhone: "555-555-0112", createdBy: regularId, updatedBy: regularId,
    }), (error: unknown) => error instanceof mongoose.mongo.MongoServerError && error.code === 11000);
    const otherClinicCreate = await fetch(`${baseUrl}/api/clinic/${clinicB._id}/patients`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" },
      body: JSON.stringify({ firstName: "Taylor", lastName: "Other", contactPhone: "555-555-0113" }),
    });
    assert.equal(otherClinicCreate.status, 201);
    assert.equal((await otherClinicCreate.json() as { patientNumber: string }).patientNumber, created.patientNumber);

    const ownRecord = await fetch(`${baseUrl}/api/clinic/${clinicA._id}/patients/${created.patientId}`, { headers: { cookie: regularCookie } });
    assert.equal(ownRecord.status, 200);
    const crossClinicRead = await fetch(`${baseUrl}/api/clinic/${clinicB._id}/patients/${created.patientId}`, { headers: { cookie: regularCookie } });
    assert.equal(crossClinicRead.status, 404);
    const crossClinicWrite = await fetch(`${baseUrl}/api/clinic/${clinicB._id}/patients/${created.patientId}`, {
      method: "PATCH", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" },
      body: JSON.stringify({ firstName: "Changed" }),
    });
    assert.equal(crossClinicWrite.status, 404);
  });

  await t.test("re-inviting atomically revokes the previous pending invite without exposing either token", async () => {
    const old = await ClinicInvitationModel.findOne({ clinic: clinicId, status: "PENDING" });
    assert.ok(old);
    const response = await fetch(`${baseUrl}/api/admin/clinics/${clinicId}/invitations`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ email: createPayload.ownerEmail, replaceExisting: true }),
    });
    assert.equal(response.status, 201);
    const result = await response.json() as Record<string, unknown>;
    assert.equal(result.emailDelivery, "failed");
    assert.equal("token" in result, false);
    assert.equal((await ClinicInvitationModel.findById(old._id))?.status, "REVOKED");
    const pending = await ClinicInvitationModel.find({ clinic: clinicId, status: "PENDING" }).select("+tokenHash");
    assert.equal(pending.length, 1);
    invitationIds.push(pending[0]!._id);
    assert.notEqual(pending[0]!.tokenHash, hashInvitationToken("not-a-real-token"));
  });

  await t.test("new owner acceptance creates a USER account and one ACTIVE OWNER membership atomically", async () => {
    const clinic = await createFixtureClinic("new-owner");
    const invitation = await createFixtureInvitation(clinic._id.toString(), `${prefix}-new-owner@example.test`);
    const page = await fetch(`${baseUrl}/accept-invitation?token=${invitation.token}`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), new RegExp(`${prefix}-new-owner@example\\.test`));
    const response = await fetch(`${baseUrl}/api/invitations/accept`, {
      method: "POST", headers: { origin: appUrl.origin, "content-type": "application/json" },
      body: JSON.stringify({ token: invitation.token, firstName: "New", lastName: "Owner", password: testPassword, clinicId: new mongoose.Types.ObjectId().toString(), platformRole: "PLATFORM_ADMIN", role: "PLATFORM_ADMIN" }),
    });
    assert.equal(response.status, 200);
    const body = await response.json() as Record<string, unknown>;
    assert.equal("token" in body, false);
    const user = await UserModel.findOne({ email: `${prefix}-new-owner@example.test` });
    assert.ok(user);
    userIds.push(user._id);
    assert.equal(user.platformRole, "USER");
    assert.equal(user.toJSON().passwordHash, undefined);
    const membership = await MembershipModel.findOne({ user: user._id, clinic: clinic._id });
    assert.ok(membership);
    assert.equal(membership.role, "OWNER");
    assert.equal(membership.status, "ACTIVE");
    assert.equal(await MembershipModel.countDocuments({ clinic: clinic._id, role: "OWNER" }), 1);
    assert.equal((await ClinicInvitationModel.findById(invitation.invitationId))?.status, "ACCEPTED");
    const repeated = await fetch(`${baseUrl}/api/invitations/accept`, {
      method: "POST", headers: { origin: appUrl.origin, "content-type": "application/json" }, body: JSON.stringify({ token: invitation.token }),
    });
    assert.equal(repeated.status, 404);
  });

  await t.test("existing invited users must authenticate as the invited email", async () => {
    const invitedEmail = `${prefix}-existing@example.test`;
    const existingUser = await UserModel.create({ firstName: "Existing", lastName: "Owner", email: invitedEmail, passwordHash: await hashPassword(testPassword), platformRole: "USER", isActive: true });
    userIds.push(existingUser._id);
    const clinic = await createFixtureClinic("existing-owner");
    const invitation = await createFixtureInvitation(clinic._id.toString(), invitedEmail);
    const mismatch = await fetch(`${baseUrl}/api/invitations/accept`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ token: invitation.token }),
    });
    assert.equal(mismatch.status, 409);
    const matchingCookie = await signIn(invitedEmail);
    const response = await fetch(`${baseUrl}/api/invitations/accept`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: matchingCookie, "content-type": "application/json" }, body: JSON.stringify({ token: invitation.token }),
    });
    assert.equal(response.status, 200);
    const membership = await MembershipModel.findOne({ user: existingUser._id, clinic: clinic._id });
    assert.equal(membership?.role, "OWNER");
    assert.equal(membership?.status, "ACTIVE");
  });

  await t.test("expired and revoked invitations cannot be accepted", async () => {
    const expiredClinic = await createFixtureClinic("expired-owner");
    const expired = await createFixtureInvitation(expiredClinic._id.toString(), `${prefix}-expired@example.test`);
    await ClinicInvitationModel.updateOne({ _id: expired.invitationId }, { $set: { expiresAt: new Date(Date.now() - 1_000) } });
    const expiredResponse = await fetch(`${baseUrl}/api/invitations/accept`, {
      method: "POST", headers: { origin: appUrl.origin, "content-type": "application/json" }, body: JSON.stringify({ token: expired.token, firstName: "Expired", lastName: "Owner", password: testPassword }),
    });
    assert.equal(expiredResponse.status, 404);

    const revokedClinic = await createFixtureClinic("revoked-owner");
    const revoked = await createFixtureInvitation(revokedClinic._id.toString(), `${prefix}-revoked@example.test`);
    assert.equal(await revokeOwnerInvitation(revokedClinic._id.toString(), revoked.invitationId), true);
    const revokedResponse = await fetch(`${baseUrl}/api/invitations/accept`, {
      method: "POST", headers: { origin: appUrl.origin, "content-type": "application/json" }, body: JSON.stringify({ token: revoked.token, firstName: "Revoked", lastName: "Owner", password: testPassword }),
    });
    assert.equal(revokedResponse.status, 404);
  });

  await t.test("inactive clinics reject both invitation creation and acceptance", async () => {
    const clinic = await createFixtureClinic("inactive-owner");
    const invitation = await createFixtureInvitation(clinic._id.toString(), `${prefix}-inactive@example.test`);
    await ClinicModel.updateOne({ _id: clinic._id }, { $set: { isActive: false } });
    const inviteResponse = await fetch(`${baseUrl}/api/admin/clinics/${clinic._id}/invitations`, {
      method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify({ email: `${prefix}-another-inactive@example.test` }),
    });
    assert.equal(inviteResponse.status, 409);
    const acceptResponse = await fetch(`${baseUrl}/api/invitations/accept`, {
      method: "POST", headers: { origin: appUrl.origin, "content-type": "application/json" }, body: JSON.stringify({ token: invitation.token, firstName: "Inactive", lastName: "Owner", password: testPassword }),
    });
    assert.equal(acceptResponse.status, 409);
  });
});

test("doctor records use manager permissions, clinic-scoped links, and an independent per-clinic sequence", testDoctorManagement);

test("patient-doctor assignments enforce clinic scope, active-pair uniqueness, permissions, and history", async () => {
  const clinic = await createFixtureClinic("assignments");
  const userId = userIds[1]!;
  await MembershipModel.create({ user: userId, clinic: clinic._id, role: "MANAGER", status: "ACTIVE" });
  const patient = await PatientModel.create({ clinic: clinic._id, patientNumber: "PT-ASSIGN-1", firstName: "Test", lastName: "Patient", contactPhone: "555-0101", status: "ACTIVE", createdBy: userId, updatedBy: userId });
  const doctor = await DoctorModel.create({ clinic: clinic._id, doctorNumber: "DR-ASSIGN-1", firstName: "Test", lastName: "Doctor", email: `${prefix}-doctor@example.test`, phone: "555-0102", specialization: "Family Medicine", qualifications: ["MD"], experienceYears: 2, status: "ACTIVE", createdBy: userId, updatedBy: userId });
  const otherClinic = await createFixtureClinic("assignments-other");
  const otherDoctor = await DoctorModel.create({ clinic: otherClinic._id, doctorNumber: "DR-ASSIGN-2", firstName: "Other", lastName: "Doctor", email: `${prefix}-other-doctor@example.test`, phone: "555-0103", specialization: "Pediatrics", qualifications: ["MD"], experienceYears: 3, status: "ACTIVE", createdBy: userId, updatedBy: userId });
  const endpoint = `${baseUrl}/api/clinic/${clinic._id}/patients/${patient._id}/assignments`;
  const denied = await fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify({ doctorId: doctor._id.toString() }) });
  assert.equal(denied.status, 403);
  const create = () => fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ doctorId: doctor._id.toString() }) });
  const createdResponse = await create();
  assert.equal(createdResponse.status, 201);
  const foreignDoctor = await fetch(endpoint, { method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ doctorId: otherDoctor._id.toString() }) });
  assert.equal(foreignDoctor.status, 409);
  const { assignmentId } = await createdResponse.json() as { assignmentId: string };
  const assignment = await PatientDoctorAssignmentModel.findById(assignmentId);
  assert.ok(assignment);
  assert.equal(assignment.clinic.toString(), clinic._id.toString());
  assert.equal(assignment.assignedBy.toString(), userId.toString());
  assert.equal(assignment.status, "ACTIVE");
  assert.equal((await create()).status, 409);
  const deactivated = await fetch(`${baseUrl}/api/clinic/${clinic._id}/assignments/${assignmentId}`, { method: "PATCH", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ status: "INACTIVE" }) });
  assert.equal(deactivated.status, 200);
  const history = await fetch(endpoint, { headers: { cookie: regularCookie } });
  assert.equal(history.status, 200);
  const rows = (await history.json() as { assignments: Array<{ id: string; status: string; deactivatedAt: string | null }> }).assignments;
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.id, assignmentId);
  assert.equal(rows[0]?.status, "INACTIVE");
  assert.ok(rows[0]?.deactivatedAt);
  assert.equal((await create()).status, 201);
});

test("appointment bookings use clinic assignment, availability, and atomic patient/doctor time reservations", async () => {
  const clinic = await createFixtureClinic("appointments");
  const userId = userIds[1]!;
  await MembershipModel.create({ user: userId, clinic: clinic._id, role: "MANAGER", status: "ACTIVE" });
  const patient = await PatientModel.create({ clinic: clinic._id, patientNumber: "PT-APPT-1", firstName: "App", lastName: "Patient", contactPhone: "555-0151", status: "ACTIVE", createdBy: userId, updatedBy: userId });
  const doctor = await DoctorModel.create({ clinic: clinic._id, doctorNumber: "DR-APPT-1", firstName: "App", lastName: "Doctor", email: `${prefix}-appointment-doctor@example.test`, phone: "555-0152", specialization: "Family Medicine", qualifications: ["MD"], experienceYears: 2, status: "ACTIVE", createdBy: userId, updatedBy: userId });
  const unassignedDoctor = await DoctorModel.create({ clinic: clinic._id, doctorNumber: "DR-APPT-2", firstName: "Unassigned", lastName: "Doctor", email: `${prefix}-unassigned-doctor@example.test`, phone: "555-0153", specialization: "Pediatrics", qualifications: ["MD"], experienceYears: 3, status: "ACTIVE", createdBy: userId, updatedBy: userId });
  await PatientDoctorAssignmentModel.create({ clinic: clinic._id, patient: patient._id, doctor: doctor._id, status: "ACTIVE", assignedBy: userId });
  await DoctorAvailabilityModel.create({ clinic: clinic._id, doctor: doctor._id, weeklyHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startTime: "09:00", endTime: "17:00" })), unavailableDays: [], updatedBy: userId });
  const url = `${baseUrl}/api/clinic/${clinic._id}/appointments`;
  const appointmentPayload = { patientId: patient._id.toString(), doctorId: doctor._id.toString(), date: "2099-01-05", startTime: "09:00", endTime: "09:30", reason: "Follow-up" };
  const denied = await fetch(url, { method: "POST", headers: { origin: appUrl.origin, cookie: adminCookie, "content-type": "application/json" }, body: JSON.stringify(appointmentPayload) });
  assert.equal(denied.status, 403);
  const unassigned = await fetch(url, { method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ ...appointmentPayload, doctorId: unassignedDoctor._id.toString() }) });
  assert.equal(unassigned.status, 400);

  const create = (payload: typeof appointmentPayload) => fetch(url, { method: "POST", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify(payload) });
  const concurrent = await Promise.all([create(appointmentPayload), create(appointmentPayload)]);
  assert.deepEqual(concurrent.map((response) => response.status).sort(), [201, 409]);
  const firstCreated = await concurrent.find((response) => response.status === 201)!.json() as { appointmentId: string };
  const appointment = await AppointmentModel.findById(firstCreated.appointmentId);
  assert.ok(appointment);
  assert.match(appointment.appointmentNumber, /^AP-\d{6,}$/);
  assert.equal(appointment.timezone, "UTC");
  assert.equal(await AppointmentSlotModel.countDocuments({ appointment: appointment._id, active: true }), 12);

  const secondBooking = await create({ ...appointmentPayload, startTime: "10:00", endTime: "10:30" });
  assert.equal(secondBooking.status, 201);
  const secondId = (await secondBooking.json() as { appointmentId: string }).appointmentId;
  const conflictingReschedule = await fetch(`${url}/${secondId}`, { method: "PATCH", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ action: "RESCHEDULE", ...appointmentPayload }) });
  assert.equal(conflictingReschedule.status, 409);
  assert.equal((await AppointmentModel.findById(secondId))?.startAt.toISOString(), "2099-01-05T10:00:00.000Z");
  const successfulReschedule = await fetch(`${url}/${secondId}`, { method: "PATCH", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ action: "RESCHEDULE", ...appointmentPayload, startTime: "11:00", endTime: "11:30" }) });
  assert.equal(successfulReschedule.status, 200);
  assert.equal(await AppointmentSlotModel.countDocuments({ appointment: secondId, active: true }), 12);

  const cancel = await fetch(`${url}/${appointment._id}`, { method: "PATCH", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ action: "STATUS", status: "CANCELLED", cancellationReason: "Clinic request" }) });
  assert.equal(cancel.status, 200);
  assert.equal(await AppointmentSlotModel.countDocuments({ appointment: appointment._id, active: true }), 0);
  assert.equal((await AppointmentModel.findById(appointment._id))?.status, "CANCELLED");
  const invalidTransition = await fetch(`${url}/${appointment._id}`, { method: "PATCH", headers: { origin: appUrl.origin, cookie: regularCookie, "content-type": "application/json" }, body: JSON.stringify({ action: "STATUS", status: "COMPLETED" }) });
  assert.equal(invalidTransition.status, 400);
  assert.equal((await fetch(`${url}/${appointment._id}`, { headers: { cookie: regularCookie } })).status, 200);
  assert.equal((await create(appointmentPayload)).status, 201);

  const crossClinic = await fetch(`${baseUrl}/api/clinic/${new mongoose.Types.ObjectId()}/appointments/${appointment._id}`, { headers: { cookie: regularCookie } });
  assert.equal(crossClinic.status, 403);
});

test("clinical encounters enforce linked-doctor writes, manager reads, appointment uniqueness, and immutable finalization", testEncounterManagement);
