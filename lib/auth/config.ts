import "server-only";

import { AuthError } from "@/lib/auth/errors";

export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;

  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new AuthError("CONFIGURATION");
  }

  return secret;
}

export function getBcryptRounds(): number {
  const rawRounds = process.env.BCRYPT_ROUNDS;

  if (!rawRounds) {
    return 12;
  }

  const rounds = Number(rawRounds);

  if (!Number.isInteger(rounds) || rounds < 10 || rounds > 15) {
    throw new AuthError("CONFIGURATION");
  }

  return rounds;
}
