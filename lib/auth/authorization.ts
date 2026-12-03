import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { requireUser } from "@/lib/auth/auth";
import { MembershipModel } from "@/lib/models/membership";
import type { MembershipRole, MembershipStatus } from "@/lib/models/membership";
import { isObjectId, toObjectId } from "@/lib/utils/object-id";
import type { SafeUser } from "@/types/auth";

export interface ClinicAccess {
  membershipId: string;
  clinicId: string;
  role: MembershipRole;
  status: MembershipStatus;
}

export function activeMembershipFilter(userId: string, clinicId: string) {
  return {
    user: toObjectId(userId),
    clinic: toObjectId(clinicId),
    status: "ACTIVE" as const,
  };
}

export function hasClinicRole(role: MembershipRole, allowedRoles: readonly MembershipRole[]): boolean {
  return allowedRoles.includes(role);
}

export async function findActiveClinicMembership(userId: string, clinicId: string) {
  if (!isObjectId(userId) || !isObjectId(clinicId)) return null;

  return MembershipModel.findOne(activeMembershipFilter(userId, clinicId)).select("_id clinic role status");
}

export async function requirePlatformAdmin(): Promise<SafeUser> {
  const user = await requireUser();

  if (user.platformRole !== "PLATFORM_ADMIN") {
    throw new AuthError("FORBIDDEN");
  }

  return user;
}

export async function requireClinicMembership(clinicId: string): Promise<ClinicAccess> {
  const user = await requireUser();

  if (!isObjectId(clinicId)) {
    throw new AuthError("FORBIDDEN");
  }

  const membership = await findActiveClinicMembership(user.id, clinicId);

  if (!membership) {
    throw new AuthError("FORBIDDEN");
  }

  return {
    membershipId: membership._id.toString(),
    clinicId: membership.clinic.toString(),
    role: membership.role,
    status: membership.status,
  };
}

export async function requireClinicRole(
  clinicId: string,
  allowedRoles: readonly MembershipRole[],
): Promise<ClinicAccess> {
  const access = await requireClinicMembership(clinicId);

  if (!hasClinicRole(access.role, allowedRoles)) {
    throw new AuthError("FORBIDDEN");
  }

  return access;
}
