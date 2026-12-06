import "server-only";

import { authJson } from "@/lib/auth/http";
import { toDatabaseError } from "@/lib/database-errors";

export function platformDashboardUnavailableResponse(error: unknown): Response {
  const safeError = toDatabaseError(error);
  console.error("Platform dashboard summary is unavailable:", safeError.code);
  return authJson({ error: "Platform summary is temporarily unavailable." }, 503);
}
