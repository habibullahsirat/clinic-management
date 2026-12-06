import "server-only";

import { ClinicModel } from "@/lib/models/clinic";
import { MembershipModel } from "@/lib/models/membership";
import { UserModel } from "@/lib/models/user";
import { connectToDatabase } from "@/lib/mongodb";

export interface PlatformDashboardSummary {
  users: { total: number; active: number };
  clinics: { total: number; active: number };
  memberships: { total: number; active: number };
  platformAdministrators: number;
}

export async function getPlatformDashboardSummary(): Promise<PlatformDashboardSummary> {
  await connectToDatabase();

  const [totalUsers, activeUsers, totalClinics, activeClinics, totalMemberships, activeMemberships, platformAdministrators] =
    await Promise.all([
      UserModel.countDocuments({}).exec(),
      UserModel.countDocuments({ isActive: true }).exec(),
      ClinicModel.countDocuments({}).exec(),
      ClinicModel.countDocuments({ isActive: true }).exec(),
      MembershipModel.countDocuments({}).exec(),
      MembershipModel.countDocuments({ status: "ACTIVE" }).exec(),
      UserModel.countDocuments({ platformRole: "PLATFORM_ADMIN", isActive: true }).exec(),
    ]);

  return {
    users: { total: totalUsers, active: activeUsers },
    clinics: { total: totalClinics, active: activeClinics },
    memberships: { total: totalMemberships, active: activeMemberships },
    platformAdministrators,
  };
}
