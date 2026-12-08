import "server-only";

import { createHash, randomBytes } from "node:crypto";
import mongoose, { Types } from "mongoose";
import { hashPassword } from "@/lib/auth/password";
import { validateNewPassword } from "@/lib/auth/validation";
import { EmailJSConfigurationError, EmailJSDeliveryError, sendOwnerInvitationTemplate } from "@/lib/email/emailjs";
import { ClinicInvitationModel } from "@/lib/models/ClinicInvitation";
import { ClinicModel } from "@/lib/models/clinic";
import { MembershipModel } from "@/lib/models/membership";
import { UserModel } from "@/lib/models/user";
import { connectToDatabase } from "@/lib/mongodb";
import { ClinicInputError, validateInvitationEmail } from "@/lib/clinics/validation";
import type { SafeUser } from "@/types/auth";

const invitationLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const invitationTokenPattern = /^[A-Za-z0-9_-]{43}$/;

async function lockActiveClinic(clinicId: Types.ObjectId, session: mongoose.ClientSession): Promise<void> {
  // Writing the clinic in the transaction serializes provisioning/acceptance against deactivation.
  const result = await ClinicModel.updateOne(
    { _id: clinicId, isActive: true },
    { $inc: { __v: 1 } },
    { session },
  );
  if (result.matchedCount !== 1) throw new InvitationOperationError("INACTIVE_CLINIC");
}

export type InvitationFailureCode = "NOT_FOUND" | "INACTIVE_CLINIC" | "EXISTING_OWNER" | "EXISTING_MEMBERSHIP" | "EXISTING_ACCOUNT" | "ALREADY_USED";

export class InvitationOperationError extends Error {
  constructor(readonly code: InvitationFailureCode) {
    super("The clinic invitation could not be completed.");
    this.name = "InvitationOperationError";
  }
}

export class InvitationDeliveryError extends Error {
  constructor() {
    super("Invitation email could not be sent.");
    this.name = "InvitationDeliveryError";
  }
}

export interface CreatedOwnerInvitation {
  invitationId: string;
  clinicId: string;
  email: string;
  clinicName: string;
  token: string;
  expiresAt: Date;
}

export function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function formatInvitationExpiration(expiresAt: Date): string {
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(expiresAt);
}

function createInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function createClinicWithOwnerInvitation(input: {
  clinic: Omit<Parameters<typeof ClinicModel.create>[0], "_id">;
  createdBy: string;
  ownerEmail: string;
}): Promise<{ clinicId: string; invitation: CreatedOwnerInvitation }> {
  await connectToDatabase();
  const email = validateInvitationEmail(input.ownerEmail);
  const token = createInvitationToken();
  const expiresAt = new Date(Date.now() + invitationLifetimeMs);
  const session = await mongoose.startSession();
  let result: { clinicId: string; invitationId: string; clinicName: string } | undefined;
  try {
    await session.withTransaction(async () => {
      const [clinic] = await ClinicModel.create([input.clinic], { session });
      const [invitation] = await ClinicInvitationModel.create([{
        clinic: clinic._id,
        email,
        role: "OWNER",
        tokenHash: hashInvitationToken(token),
        expiresAt,
        status: "PENDING",
        deliveryStatus: "PENDING",
        createdBy: new Types.ObjectId(input.createdBy),
      }], { session });
      result = { clinicId: clinic._id.toString(), invitationId: invitation._id.toString(), clinicName: clinic.name };
    });
  } finally {
    await session.endSession();
  }
  if (!result) throw new Error("Clinic provisioning transaction returned no result.");
  return {
    clinicId: result.clinicId,
    invitation: { ...result, email, token, expiresAt },
  };
}

export async function createOwnerInvitation(input: {
  clinicId: string;
  email: string;
  createdBy: string;
  replaceExisting: boolean;
}): Promise<CreatedOwnerInvitation> {
  await connectToDatabase();
  const email = validateInvitationEmail(input.email);
  const clinicObjectId = new Types.ObjectId(input.clinicId);
  const token = createInvitationToken();
  const expiresAt = new Date(Date.now() + invitationLifetimeMs);
  const session = await mongoose.startSession();
  let result: Omit<CreatedOwnerInvitation, "token" | "expiresAt"> | undefined;
  try {
    await session.withTransaction(async () => {
      const clinic = await ClinicModel.findById(clinicObjectId).session(session);
      if (!clinic) throw new InvitationOperationError("NOT_FOUND");
      if (!clinic.isActive) throw new InvitationOperationError("INACTIVE_CLINIC");
      await lockActiveClinic(clinicObjectId, session);

      if (await MembershipModel.exists({ clinic: clinicObjectId, role: "OWNER" }).session(session)) {
        throw new InvitationOperationError("EXISTING_OWNER");
      }

      const pending = await ClinicInvitationModel.findOne({ clinic: clinicObjectId, status: "PENDING" }).session(session);
      if (pending && pending.expiresAt.getTime() > Date.now() && !input.replaceExisting) {
        throw new InvitationOperationError("ALREADY_USED");
      }
      if (pending) {
        pending.status = "REVOKED";
        pending.revokedAt = new Date();
        await pending.save({ session });
      }

      const [invitation] = await ClinicInvitationModel.create([{
        clinic: clinic._id,
        email,
        role: "OWNER",
        tokenHash: hashInvitationToken(token),
        expiresAt,
        status: "PENDING",
        deliveryStatus: "PENDING",
        createdBy: new Types.ObjectId(input.createdBy),
      }], { session });
      result = { invitationId: invitation._id.toString(), clinicId: clinic._id.toString(), email, clinicName: clinic.name };
    });
  } finally {
    await session.endSession();
  }
  if (!result) throw new Error("Owner invitation transaction returned no result.");
  return { ...result, token, expiresAt };
}

export async function deliverOwnerInvitation(invitation: CreatedOwnerInvitation): Promise<boolean> {
  let delivered = false;
  try {
    const storedInvitation = await ClinicInvitationModel.findOne({
      _id: invitation.invitationId,
      status: "PENDING",
      expiresAt: { $gt: new Date() },
    }).select("+tokenHash clinic email expiresAt").lean();
    if (!storedInvitation) {
      console.warn("Owner invitation email delivery skipped:", { category: "invitation_not_pending_or_expired" });
      return false;
    }
    if (storedInvitation.tokenHash !== hashInvitationToken(invitation.token)) {
      console.error("Owner invitation email delivery skipped:", { category: "invitation_token_verification_failed" });
      return false;
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (!appUrl) throw new InvitationDeliveryError();
    const origin = new URL(appUrl).origin;
    const acceptanceUrl = `${origin}/accept-invitation?token=${encodeURIComponent(invitation.token)}`;
    const clinic = await ClinicModel.findOne({ _id: storedInvitation.clinic, isActive: true }).select("name").lean();
    if (!clinic) {
      console.warn("Owner invitation email delivery skipped:", { category: "clinic_inactive_or_missing" });
      return false;
    }
    const existingUser = await UserModel.findOne({ email: storedInvitation.email }).select("firstName lastName").lean();
    const ownerName = existingUser ? `${existingUser.firstName} ${existingUser.lastName}`.trim() : "Clinic owner";
    const expiration = formatInvitationExpiration(storedInvitation.expiresAt);
    await sendOwnerInvitationTemplate({
      to_email: storedInvitation.email,
      owner_name: ownerName || "Clinic owner",
      clinic_name: clinic.name,
      invitation_url: acceptanceUrl,
      expires_at: expiration,
      platform_name: "MediFlow",
    });
    delivered = true;
  } catch (error) {
    if (error instanceof EmailJSConfigurationError) {
      console.error("Owner invitation email delivery failed:", { category: "emailjs_configuration_missing" });
    } else if (error instanceof EmailJSDeliveryError) {
      console.error("Owner invitation email delivery failed:", { category: `emailjs_${error.category}`, ...(error.status ? { status: error.status } : {}) });
    } else if (error instanceof InvitationDeliveryError) {
      console.error("Owner invitation email delivery failed:", { category: "application_url_configuration_missing" });
    } else {
      // Do not log the error object: it may contain private provider or invitation data.
      console.error("Owner invitation email delivery failed:", { category: "unexpected_delivery_error" });
    }
    await ClinicInvitationModel.updateOne(
      { _id: invitation.invitationId, status: "PENDING" },
      { $set: { deliveryStatus: "FAILED" } },
    );
    return false;
  }

  if (delivered) {
    const result = await ClinicInvitationModel.updateOne(
      { _id: invitation.invitationId, status: "PENDING", expiresAt: { $gt: new Date() } },
      { $set: { deliveryStatus: "SENT", sentAt: new Date() } },
    );
    return result.modifiedCount === 1;
  }
  return delivered;
}

export async function getPublicInvitation(token: string) {
  if (!invitationTokenPattern.test(token)) return null;
  await connectToDatabase();
  const now = new Date();
  const invitation = await ClinicInvitationModel.findOne({
    tokenHash: hashInvitationToken(token), status: "PENDING", expiresAt: { $gt: now },
  }).select("clinic email expiresAt");
  if (!invitation) return null;
  const clinic = await ClinicModel.findOne({ _id: invitation.clinic, isActive: true }).select("name");
  if (!clinic) return null;
  const accountExists = Boolean(await UserModel.exists({ email: invitation.email }));
  return {
    clinicName: clinic.name,
    email: invitation.email,
    expiresAt: invitation.expiresAt.toISOString(),
    accountExists,
  };
}

export async function acceptOwnerInvitation(input: {
  token: string;
  currentUser: SafeUser | null;
  firstName?: unknown;
  lastName?: unknown;
  password?: unknown;
}): Promise<{ clinicId: string; clinicName: string; email: string }> {
  if (!invitationTokenPattern.test(input.token)) throw new InvitationOperationError("NOT_FOUND");
  await connectToDatabase();
  const tokenHash = hashInvitationToken(input.token);
  const now = new Date();
  const snapshot = await ClinicInvitationModel.findOne({ tokenHash, status: "PENDING", expiresAt: { $gt: now } }).select("email");
  if (!snapshot) throw new InvitationOperationError("NOT_FOUND");

  let userId: Types.ObjectId;
  let newUserInput: { firstName: string; lastName: string; email: string; passwordHash: string } | undefined;
  if (input.currentUser) {
    if (input.currentUser.email !== snapshot.email) throw new InvitationOperationError("EXISTING_ACCOUNT");
    userId = new Types.ObjectId(input.currentUser.id);
  } else {
    if (await UserModel.exists({ email: snapshot.email })) throw new InvitationOperationError("EXISTING_ACCOUNT");
    const firstName = typeof input.firstName === "string" ? input.firstName.trim() : "";
    const lastName = typeof input.lastName === "string" ? input.lastName.trim() : "";
    if (!firstName || firstName.length > 100 || !lastName || lastName.length > 100) throw new ClinicInputError("Enter your first and last name.");
    const password = validateNewPassword(input.password);
    newUserInput = { firstName, lastName, email: snapshot.email, passwordHash: await hashPassword(password) };
    userId = new Types.ObjectId();
  }

  const session = await mongoose.startSession();
  let accepted: { clinicId: string; clinicName: string; email: string } | undefined;
  try {
    await session.withTransaction(async () => {
      const invitation = await ClinicInvitationModel.findOne({ tokenHash, status: "PENDING", expiresAt: { $gt: now } }).session(session);
      if (!invitation) throw new InvitationOperationError("ALREADY_USED");
      const clinic = await ClinicModel.findOne({ _id: invitation.clinic, isActive: true }).session(session);
      if (!clinic) throw new InvitationOperationError("INACTIVE_CLINIC");
      await lockActiveClinic(clinic._id, session);
      if (await MembershipModel.exists({ clinic: clinic._id, role: "OWNER" }).session(session)) {
        throw new InvitationOperationError("EXISTING_OWNER");
      }

      if (newUserInput) {
        const [user] = await UserModel.create([{
          ...newUserInput,
          _id: userId,
          platformRole: "USER",
          isActive: true,
        }], { session });
        userId = user._id;
      } else {
        const existingMembership = await MembershipModel.exists({ user: userId, clinic: clinic._id }).session(session);
        if (existingMembership) throw new InvitationOperationError("EXISTING_MEMBERSHIP");
      }

      await MembershipModel.create([{
        user: userId,
        clinic: clinic._id,
        role: "OWNER",
        status: "ACTIVE",
        joinedAt: now,
      }], { session });
      const update = await ClinicInvitationModel.updateOne(
        { _id: invitation._id, status: "PENDING", expiresAt: { $gt: now } },
        { $set: { status: "ACCEPTED", acceptedAt: now } },
        { session },
      );
      if (update.modifiedCount !== 1) throw new InvitationOperationError("ALREADY_USED");
      accepted = { clinicId: clinic._id.toString(), clinicName: clinic.name, email: invitation.email };
    });
  } finally {
    await session.endSession();
  }
  if (!accepted) throw new InvitationOperationError("ALREADY_USED");
  return accepted;
}

export async function revokeOwnerInvitation(clinicId: string, invitationId: string): Promise<boolean> {
  await connectToDatabase();
  const now = new Date();
  const result = await ClinicInvitationModel.updateOne(
    { _id: invitationId, clinic: clinicId, status: "PENDING" },
    { $set: { status: "REVOKED", revokedAt: now } },
  );
  return result.modifiedCount === 1;
}
