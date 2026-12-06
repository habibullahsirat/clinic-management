import "server-only";

import mongoose, { Types } from "mongoose";
import { ClinicInvitationModel } from "@/lib/models/ClinicInvitation";
import { ClinicModel } from "@/lib/models/clinic";
import { MembershipModel } from "@/lib/models/membership";
import { UserModel } from "@/lib/models/user";
import { connectToDatabase } from "@/lib/mongodb";
import type { ClinicDetail, ClinicInvitationSummary, ClinicListItem, ClinicOwnerSummary } from "@/types/clinic";

export const clinicPageSize = 10;

export interface ClinicListFilters {
  page: number;
  search: string;
  status: "all" | "active" | "inactive";
}

function clinicFilter(filters: ClinicListFilters) {
  const query: Record<string, unknown> = {};
  if (filters.status !== "all") query.isActive = filters.status === "active";
  if (filters.search) {
    // Search is token based and backed by the Clinic text index; user input is never compiled as a regular expression.
    query.$text = { $search: filters.search };
  }
  return query;
}

async function relatedRecords(clinicIds: Types.ObjectId[]) {
  if (clinicIds.length === 0) return { owners: [], invitations: [] };
  const [owners, invitations] = await Promise.all([
    MembershipModel.find({ clinic: { $in: clinicIds }, role: "OWNER" })
      .select("clinic user status joinedAt")
      .sort({ createdAt: -1 })
      .lean(),
    ClinicInvitationModel.find({ clinic: { $in: clinicIds }, role: "OWNER", status: "PENDING" })
      .select("_id clinic email status deliveryStatus expiresAt createdAt")
      .sort({ createdAt: -1 })
      .lean(),
  ]);
  const userIds = [...new Set(owners.map((owner) => owner.user.toString()))].map((id) => new Types.ObjectId(id));
  const users = userIds.length > 0
    ? await UserModel.find({ _id: { $in: userIds } }).select("_id firstName lastName email").lean()
    : [];
  const userMap = new Map(users.map((user) => [user._id.toString(), user]));
  return {
    owners: owners.map((owner) => {
      const user = userMap.get(owner.user.toString());
      return {
        clinicId: owner.clinic.toString(),
        status: owner.status,
        name: user ? `${user.firstName} ${user.lastName}`.trim() : "Account unavailable",
        email: user?.email ?? "",
      } satisfies ClinicOwnerSummary;
    }),
    invitations: invitations.map((invitation) => ({
      id: invitation._id.toString(),
      clinicId: invitation.clinic.toString(),
      email: invitation.email,
      status: invitation.expiresAt.getTime() <= Date.now() ? "EXPIRED" : invitation.status,
      deliveryStatus: invitation.deliveryStatus,
      expiresAt: invitation.expiresAt.toISOString(),
    } satisfies ClinicInvitationSummary)),
  };
}

export async function listClinics(filters: ClinicListFilters) {
  await connectToDatabase();
  const filter = clinicFilter(filters);
  const total = await ClinicModel.countDocuments(filter);
  const totalPages = Math.ceil(total / clinicPageSize);
  const page = totalPages > 0 ? Math.min(filters.page, totalPages) : 1;
  const clinics = await ClinicModel.find(filter)
      .select("_id name slug email isActive createdAt")
      .sort(filters.status === "all" ? { createdAt: -1, _id: -1 } : { createdAt: -1 })
      .skip((page - 1) * clinicPageSize)
      .limit(clinicPageSize)
      .lean();
  const related = await relatedRecords(clinics.map((clinic) => clinic._id));
  const items: ClinicListItem[] = clinics.map((clinic) => {
    const owner = related.owners.find((record) => record.clinicId === clinic._id.toString());
    const invitation = related.invitations.find((record) => record.clinicId === clinic._id.toString());
    return {
      id: clinic._id.toString(),
      name: clinic.name,
      slug: clinic.slug,
      email: clinic.email,
      isActive: clinic.isActive,
      createdAt: clinic.createdAt?.toISOString() ?? "",
      owner: owner ? { name: owner.name, email: owner.email, status: owner.status } : null,
      invitation: invitation
        ? { email: invitation.email, status: invitation.status, deliveryStatus: invitation.deliveryStatus, expiresAt: invitation.expiresAt }
        : null,
    };
  });
  return {
    items,
    page,
    pageSize: clinicPageSize,
    total,
    totalPages,
  };
}

export async function getClinicDetail(clinicId: string): Promise<ClinicDetail | null> {
  await connectToDatabase();
  const clinic = await ClinicModel.findById(clinicId)
    .select("_id name slug email phone logo address timezone currency isActive settings createdAt")
    .lean();
  if (!clinic) return null;
  const related = await relatedRecords([clinic._id]);
  const owner = related.owners[0] ?? null;
  const invitation = related.invitations[0] ?? null;
  return {
    id: clinic._id.toString(),
    name: clinic.name,
    slug: clinic.slug,
    email: clinic.email,
    phone: clinic.phone,
    ...(clinic.logo ? { logo: clinic.logo } : {}),
    address: {
      line1: clinic.address.line1,
      ...(clinic.address.line2 ? { line2: clinic.address.line2 } : {}),
      city: clinic.address.city,
      ...(clinic.address.region ? { region: clinic.address.region } : {}),
      postalCode: clinic.address.postalCode,
      country: clinic.address.country,
    },
    timezone: clinic.timezone,
    currency: clinic.currency,
    isActive: clinic.isActive,
    settings: clinic.settings,
    createdAt: clinic.createdAt?.toISOString() ?? "",
    owner: owner ? { name: owner.name, email: owner.email, status: owner.status } : null,
    invitation: invitation ? {
      id: invitation.id,
      email: invitation.email,
      status: invitation.status,
      deliveryStatus: invitation.deliveryStatus,
      expiresAt: invitation.expiresAt,
    } : null,
  };
}

export async function setClinicActive(clinicId: string, isActive: boolean): Promise<boolean> {
  await connectToDatabase();
  const session = await mongoose.startSession();
  let updated = false;
  try {
    await session.withTransaction(async () => {
      const result = await ClinicModel.updateOne(
        { _id: clinicId },
        { $set: { isActive }, $inc: { __v: 1 } },
        { session },
      );
      if (result.matchedCount !== 1) return;
      if (!isActive) {
        await ClinicInvitationModel.updateMany(
          { clinic: clinicId, status: "PENDING" },
          { $set: { status: "REVOKED", revokedAt: new Date() } },
          { session },
        );
      }
      updated = true;
    });
  } finally {
    await session.endSession();
  }
  return updated;
}
