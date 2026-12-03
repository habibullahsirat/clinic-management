import "server-only";

import bcrypt from "bcryptjs";
import { isIP } from "node:net";
import { AuthError } from "@/lib/auth/errors";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const bcryptMinimumLength = 12;

export interface LoginInput {
  email: string;
  password: string;
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const email = value.trim().toLowerCase();
  return email.length <= 254 && emailPattern.test(email) ? email : null;
}

export function validateLoginInput(value: unknown): LoginInput | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const fields = value as Record<string, unknown>;
  const email = normalizeEmail(fields.email);
  const password = fields.password;

  if (email === null || typeof password !== "string" || password.length === 0 || password.includes("\0")) {
    return null;
  }

  if (bcrypt.truncates(password)) {
    return null;
  }

  return { email, password };
}

export function validateNewPassword(password: unknown): string {
  if (typeof password !== "string" || password.includes("\0")) {
    throw new AuthError("INVALID_INPUT");
  }

  if ([...password].length < bcryptMinimumLength || bcrypt.truncates(password)) {
    throw new AuthError("INVALID_INPUT");
  }

  return password;
}

export function validateRequestOrigin(request: Request): void {
  const originHeader = request.headers.get("origin");
  const applicationUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!originHeader || !applicationUrl) {
    throw new AuthError("INVALID_ORIGIN");
  }

  try {
    const requestOrigin = new URL(originHeader).origin;
    const applicationOrigin = new URL(applicationUrl).origin;

    if (requestOrigin !== applicationOrigin) {
      throw new AuthError("INVALID_ORIGIN");
    }
  } catch (error) {
    if (error instanceof AuthError) {
      throw error;
    }

    throw new AuthError("INVALID_ORIGIN");
  }
}

export function getTrustedClientIp(request: Request): string | undefined {
  if (process.env.TRUSTED_PROXY_HEADERS !== "true") {
    return undefined;
  }

  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();

  if (forwardedFor && isIP(forwardedFor) !== 0) {
    return forwardedFor;
  }

  if (realIp && isIP(realIp) !== 0) {
    return realIp;
  }

  return undefined;
}
