import { authErrorResponse, authJson } from "@/lib/auth/http";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { AuthError } from "@/lib/auth/errors";
import { getPlatformDashboardSummary } from "@/lib/admin/dashboard";
import { platformDashboardUnavailableResponse } from "@/lib/admin/dashboard-response";
import { connection } from "next/server";

export async function GET(): Promise<Response> {
  await connection();
  try {
    await requirePlatformAdmin();
    return authJson(await getPlatformDashboardSummary());
  } catch (error) {
    if (error instanceof AuthError) {
      return authErrorResponse(error);
    }

    return platformDashboardUnavailableResponse(error);
  }
}
