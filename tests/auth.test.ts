import assert from "node:assert/strict";
import { test } from "node:test";
import { PassThrough } from "node:stream";
import mongoose from "mongoose";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { generateSessionToken, hashSessionToken, isSessionExpired } from "@/lib/auth/session";
import { getTrustedClientIp, normalizeEmail, validateLoginInput, validateRequestOrigin } from "@/lib/auth/validation";
import { activeMembershipFilter, hasClinicRole } from "@/lib/auth/authorization";
import { SessionModel } from "@/lib/models/Session";
import { LoginAttemptModel } from "@/lib/models/LoginAttempt";
import { UserModel } from "@/lib/models/user";
import { readHiddenLine } from "@/scripts/read-hidden-line";

test("passwords hash with bcrypt and verify without exposing the input", async () => {
  const password = "correct horse battery staple";
  const hash = await hashPassword(password);
  assert.match(hash, /^\$2[aby]\$12\$/);
  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("incorrect password", hash), false);
  assert.equal(await verifyPassword(password, "invalid-hash"), false);
});

test("session tokens are random, URL-safe, SHA-256 hashed, and expire at the boundary", () => {
  const first = generateSessionToken();
  const second = generateSessionToken();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
  assert.match(hashSessionToken(first), /^[a-f0-9]{64}$/);
  assert.notEqual(hashSessionToken(first), first);
  const expiry = new Date("2030-01-01T00:00:00.000Z");
  assert.equal(isSessionExpired(expiry, new Date(expiry.getTime() - 1)), false);
  assert.equal(isSessionExpired(expiry, expiry), true);
});

test("safe user serialization and schema defaults protect credentials", async () => {
  const user = new UserModel({
    firstName: " Ada ", lastName: " Lovelace ", email: " ADA@EXAMPLE.COM ", passwordHash: "secret-hash",
  });
  await user.validate();
  assert.equal(user.email, "ada@example.com");
  assert.equal(user.platformRole, "USER");
  assert.equal(user.toJSON().passwordHash, undefined);
  assert.equal(user.toObject().passwordHash, undefined);
  assert.equal(UserModel.schema.path("passwordHash").options.select, false);
  assert.deepEqual(UserModel.schema.path("platformRole").options.enum, ["PLATFORM_ADMIN", "USER"]);
});

test("session and login-attempt schemas define unique and TTL indexes", () => {
  assert.equal(mongoose.models.Session, SessionModel);
  assert.equal(mongoose.models.LoginAttempt, LoginAttemptModel);
  assert.ok(SessionModel.schema.indexes().some(([keys, options]) => keys.user === 1 && options.name === "session_user_lookup"));
  assert.ok(SessionModel.schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0));
  assert.ok(SessionModel.schema.indexes().some(([keys, options]) => keys.tokenHash === 1 && options.unique === true));
  assert.ok(LoginAttemptModel.schema.indexes().some(([keys, options]) => keys.bucketHash === 1 && options.unique === true));
  assert.ok(LoginAttemptModel.schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0));
});

test("clinic access filters require an ACTIVE database membership and roles stay clinic-scoped", () => {
  const userId = "507f1f77bcf86cd799439011";
  const clinicId = "507f1f77bcf86cd799439012";
  const filter = activeMembershipFilter(userId, clinicId);
  assert.equal(filter.user.toString(), userId);
  assert.equal(filter.clinic.toString(), clinicId);
  assert.equal(filter.status, "ACTIVE");
  assert.equal(hasClinicRole("OWNER", ["OWNER", "MANAGER"]), true);
  assert.equal(hasClinicRole("DOCTOR", ["OWNER", "MANAGER"]), false);
  assert.throws(() => activeMembershipFilter(userId, "invalid-id"));
});

test("login input normalizes email, rejects invalid input and origin mismatch", () => {
  assert.equal(normalizeEmail("  ADA@EXAMPLE.COM "), "ada@example.com");
  assert.deepEqual(validateLoginInput({ email: "ADA@EXAMPLE.COM", password: "long enough password" }), {
    email: "ada@example.com", password: "long enough password",
  });
  assert.equal(validateLoginInput({ email: "not-email", password: "password" }), null);
  const previous = process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = "https://mediflow.example";
  try {
    validateRequestOrigin(new Request("https://mediflow.example/api/auth/logout", {
      method: "POST", headers: { origin: "https://mediflow.example" },
    }));
    assert.throws(() => validateRequestOrigin(new Request("https://mediflow.example/api/auth/logout", {
      method: "POST", headers: { origin: "https://attacker.example" },
    })));
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previous;
  }
});

test("forwarded client IPs are ignored unless trusted proxy headers are explicitly enabled", () => {
  const previous = process.env.TRUSTED_PROXY_HEADERS;
  const request = new Request("https://mediflow.example/api/auth/login", {
    headers: { "x-forwarded-for": "203.0.113.8", "x-real-ip": "198.51.100.4" },
  });
  try {
    delete process.env.TRUSTED_PROXY_HEADERS;
    assert.equal(getTrustedClientIp(request), undefined);
    process.env.TRUSTED_PROXY_HEADERS = "true";
    assert.equal(getTrustedClientIp(request), "203.0.113.8");
  } finally {
    if (previous === undefined) delete process.env.TRUSTED_PROXY_HEADERS;
    else process.env.TRUSTED_PROXY_HEADERS = previous;
  }
});

test("hidden password and confirmation reads reuse stdin without destroying it", async () => {
  const input = new PassThrough();
  input.setEncoding("utf8");

  const passwordRead = readHiddenLine(input);
  input.write("Temporary-Only-Password\r");
  assert.equal(await passwordRead, "Temporary-Only-Password");
  assert.equal(input.destroyed, false);

  const confirmationRead = readHiddenLine(input);
  input.write("Temporary-Only-Password\r");
  assert.equal(await confirmationRead, "Temporary-Only-Password");
  assert.equal(input.destroyed, false);
  input.destroy();
});
