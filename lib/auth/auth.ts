import "server-only";

import { AuthError } from "@/lib/auth/errors";
import { getSessionCookie } from "@/lib/auth/cookies";
import { findValidSession } from "@/lib/auth/session";
import { UserModel } from "@/lib/models/user";
import type { SafeUser } from "@/types/auth";

export function toSafeUser(user: {
  _id: { toString(): string };
  firstName: string;
  lastName: string;
  email: string;
  platformRole?: "PLATFORM_ADMIN" | "USER";
}): SafeUser {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    platformRole: user.platformRole ?? "USER",
  };
}

export async function getCurrentUser(): Promise<SafeUser | null> {
  const token = await getSessionCookie();

  if (!token) {
    return null;
  }

  const session = await findValidSession(token);

  if (!session) {
    return null;
  }

  const user = await UserModel.findOne({ _id: session.user, isActive: true }).select(
    "_id firstName lastName email platformRole",
  );

  if (!user) {
    return null;
  }

  return toSafeUser(user);
}

export async function requireUser(): Promise<SafeUser> {
  const user = await getCurrentUser();

  if (!user) {
    throw new AuthError("UNAUTHENTICATED");
  }

  return user;
}
