import "server-only";

import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { AuthError } from "@/lib/auth/errors";
import { getBcryptRounds } from "@/lib/auth/config";
import { validateNewPassword } from "@/lib/auth/validation";

let dummyHashPromise: Promise<string> | null = null;

export async function hashPassword(password: unknown): Promise<string> {
  const validPassword = validateNewPassword(password);

  try {
    return await bcrypt.hash(validPassword, getBcryptRounds());
  } catch {
    throw new AuthError("CONFIGURATION");
  }
}

export async function verifyPassword(password: unknown, passwordHash: unknown): Promise<boolean> {
  if (
    typeof password !== "string" ||
    typeof passwordHash !== "string" ||
    password.includes("\0") ||
    bcrypt.truncates(password) ||
    !/^\$2[aby]\$\d{2}\$/.test(passwordHash)
  ) {
    return false;
  }

  try {
    return await bcrypt.compare(password, passwordHash);
  } catch {
    return false;
  }
}

export async function verifyPasswordOrDummy(password: string, passwordHash: string | null): Promise<boolean> {
  if (passwordHash) {
    return verifyPassword(password, passwordHash);
  }

  dummyHashPromise ??= bcrypt.hash(randomBytes(32).toString("base64url"), getBcryptRounds());
  return verifyPassword(password, await dummyHashPromise);
}
