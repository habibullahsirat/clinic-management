export type PlatformRole = "PLATFORM_ADMIN" | "USER";

export interface SafeUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  platformRole: PlatformRole;
}

export function isSafeUser(value: unknown): value is SafeUser {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const user = value as Record<string, unknown>;
  return (
    typeof user.id === "string" &&
    typeof user.firstName === "string" &&
    typeof user.lastName === "string" &&
    typeof user.email === "string" &&
    (user.platformRole === "PLATFORM_ADMIN" || user.platformRole === "USER")
  );
}
