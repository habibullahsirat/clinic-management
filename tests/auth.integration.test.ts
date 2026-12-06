import { loadEnvConfig } from "@next/env";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import net from "node:net";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { bootstrapPlatformAdministrator } from "@/lib/auth/bootstrap";
import { findActiveClinicMembership } from "@/lib/auth/authorization";
import { createLoginRateLimitKeys, isLoginRateLimited, recordLoginFailure } from "@/lib/auth/rate-limit";
import { createSession, findValidSession, hashSessionToken, revokeSession } from "@/lib/auth/session";
import { AuthError } from "@/lib/auth/errors";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { AuthBootstrapModel } from "@/lib/models/AuthBootstrap";
import { ClinicModel } from "@/lib/models/clinic";
import { LoginAttemptModel } from "@/lib/models/LoginAttempt";
import { MembershipModel } from "@/lib/models/membership";
import { SessionModel } from "@/lib/models/Session";
import { UserModel } from "@/lib/models/user";
import { connectToDatabase } from "@/lib/mongodb";
import { EMAIL_LOGIN_FAILURE_LIMIT } from "@/lib/auth/rate-limit";
import { getPlatformDashboardSummary, type PlatformDashboardSummary } from "@/lib/admin/dashboard";

loadEnvConfig(process.cwd());

const testDatabaseName = "mediflow_test";
const testUri = process.env.MONGODB_TEST_URI;
if (!testUri) throw new Error("MONGODB_TEST_URI is required; integration tests never fall back to MONGODB_URI.");
const parsedTestUri = new URL(testUri);
const parsedTestDatabase = decodeURIComponent(parsedTestUri.pathname.slice(1).split("/")[0] ?? "");
if (parsedTestDatabase !== testDatabaseName) {
  throw new Error(`Authentication integration tests require the exact database ${testDatabaseName}.`);
}
const devUri = process.env.MONGODB_URI;
if (!devUri || decodeURIComponent(new URL(devUri).pathname.slice(1).split("/")[0] ?? "") !== "mediflow_dev") {
  throw new Error("MONGODB_URI must remain explicitly configured for mediflow_dev while MONGODB_TEST_URI targets mediflow_test.");
}
if (testUri === devUri) throw new Error("Test and development database URIs must be distinct.");

process.env.MONGODB_URI = testUri;
process.env.AUTH_SECRET = randomBytes(32).toString("base64url");
process.env.TRUSTED_PROXY_HEADERS = "true";

const appOrigin = process.env.NEXT_PUBLIC_APP_URL;
if (!appOrigin) throw new Error("NEXT_PUBLIC_APP_URL is required for Origin tests.");
const appUrl = new URL(appOrigin);
if (appUrl.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(appUrl.hostname)) {
  throw new Error("Auth integration tests require a local HTTP NEXT_PUBLIC_APP_URL.");
}
const port = Number(appUrl.port || "80");
const baseUrl = appUrl.origin;
const prefix = `auth-it-${randomUUID()}`;
const testPassword = "Integration-Test-Passphrase-2026!";
const emailFor = (name: string) => `${prefix}-${name}@example.test`;
const userIds: mongoose.Types.ObjectId[] = [];
const clinicIds: mongoose.Types.ObjectId[] = [];
const rateBucketHashes = new Set<string>();
let adminId: mongoose.Types.ObjectId | undefined;
let bootstrapMarkerCreated = false;
const adminEmail = emailFor("platform-admin");
const regularEmail = emailFor("regular-user");
const inactiveEmail = emailFor("inactive-user");
let server: ChildProcess | undefined;
let serverOutput = "";
let activeUserId = "";
let activeClinicId = "";
let suspendedClinicId = "";
let invitedClinicId = "";
let otherClinicId = "";
let dashboardBaseline: PlatformDashboardSummary | undefined;

function assertDatabaseName(uri: string, expectedName: string): void {
  const name = decodeURIComponent(new URL(uri).pathname.slice(1).split("/")[0] ?? "");
  assert.equal(name, expectedName);
}

async function ensurePortIsFree(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", () => reject(new Error(`Port ${port} is already in use; refusing to test against an unknown server.`)));
    probe.listen(port, "127.0.0.1", () => probe.close((error) => error ? reject(error) : resolve()));
  });
}

async function startApplication(): Promise<void> {
  await ensurePortIsFree();
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        MONGODB_URI: testUri,
        AUTH_SECRET: process.env.AUTH_SECRET,
        TRUSTED_PROXY_HEADERS: "true",
        NODE_ENV: "production",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  server.stdout?.on("data", (chunk: Buffer) => { serverOutput = `${serverOutput}${chunk.toString("utf8")}`.slice(-6000); });
  server.stderr?.on("data", (chunk: Buffer) => { serverOutput = `${serverOutput}${chunk.toString("utf8")}`.slice(-6000); });

  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next.js test server exited early. ${serverOutput}`);
    try {
      const response = await fetch(`${baseUrl}/login`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  throw new Error(`Next.js test server did not become ready. ${serverOutput}`);
}

async function stopApplication(): Promise<void> {
  if (!server || server.exitCode !== null) return;
  server.kill();
  await Promise.race([once(server, "exit"), new Promise((resolve) => setTimeout(resolve, 5_000))]);
}

async function createClinic(name: string) {
  const clinic = await ClinicModel.create({
    name: `${prefix} ${name}`,
    slug: `${prefix}-${name}`,
    email: emailFor(`${name}-clinic`),
    phone: "555-0100",
    address: { line1: "1 Test Way", city: "Testville", postalCode: "00000", country: "Test" },
    timezone: "UTC",
    currency: "USD",
  });
  clinicIds.push(clinic._id);
  return clinic;
}

before(async () => {
  assertDatabaseName(testUri, testDatabaseName);
  assertDatabaseName(devUri, "mediflow_dev");
  await connectToDatabase();
  assert.equal(mongoose.connection.db?.databaseName, testDatabaseName);
  await mongoose.connection.db?.admin().ping();

  const existingBootstrap = await AuthBootstrapModel.exists({ _id: "INITIAL_PLATFORM_ADMIN" });
  const existingAdmin = await UserModel.exists({ platformRole: "PLATFORM_ADMIN" });
  if (existingBootstrap || existingAdmin) {
    throw new Error("mediflow_test already contains a platform administrator/bootstrap marker; refusing to alter pre-existing data.");
  }

  for (const model of [UserModel, ClinicModel, MembershipModel, SessionModel, LoginAttemptModel]) {
    await model.createIndexes();
  }
  dashboardBaseline = await getPlatformDashboardSummary();

  const duplicateEmailUser = await UserModel.create({
    firstName: "Integration", lastName: "Duplicate", email: emailFor("duplicate-email"),
    passwordHash: await hashPassword(testPassword), platformRole: "USER",
  });
  userIds.push(duplicateEmailUser._id);
  await assert.rejects(
    bootstrapPlatformAdministrator({ firstName: "Duplicate", lastName: "Email", email: duplicateEmailUser.email, password: testPassword }),
    (error: unknown) => error instanceof AuthError && error.code === "EMAIL_ALREADY_EXISTS",
  );

  await bootstrapPlatformAdministrator({ firstName: "Integration", lastName: "Admin", email: adminEmail, password: testPassword });
  bootstrapMarkerCreated = true;
  const admin = await UserModel.findOne({ email: adminEmail }).select("+passwordHash");
  assert.ok(admin);
  adminId = admin._id;
  userIds.push(admin._id);
  assert.equal(admin.platformRole, "PLATFORM_ADMIN");
  assert.equal(await verifyPassword(testPassword, admin.passwordHash), true);
  await assert.rejects(
    bootstrapPlatformAdministrator({ firstName: "Second", lastName: "Admin", email: emailFor("second-admin"), password: testPassword }),
    (error: unknown) => error instanceof AuthError && error.code === "BOOTSTRAP_ALREADY_USED",
  );

  const regular = await UserModel.create({
    firstName: "Integration", lastName: "User", email: regularEmail,
    passwordHash: await hashPassword(testPassword), platformRole: "USER", isActive: true,
  });
  const inactive = await UserModel.create({
    firstName: "Integration", lastName: "Inactive", email: inactiveEmail,
    passwordHash: await hashPassword(testPassword), platformRole: "USER", isActive: false,
  });
  userIds.push(regular._id, inactive._id);
  activeUserId = regular._id.toString();

  const activeClinic = await createClinic("active");
  activeClinicId = activeClinic._id.toString();
  const suspendedClinic = await createClinic("suspended");
  const invitedClinic = await createClinic("invited");
  const otherClinic = await createClinic("other");
  suspendedClinicId = suspendedClinic._id.toString();
  invitedClinicId = invitedClinic._id.toString();
  otherClinicId = otherClinic._id.toString();
  await MembershipModel.create([
    { user: regular._id, clinic: activeClinic._id, role: "OWNER", status: "ACTIVE" },
    { user: regular._id, clinic: suspendedClinic._id, role: "DOCTOR", status: "SUSPENDED" },
    { user: regular._id, clinic: invitedClinic._id, role: "STAFF", status: "INVITED" },
  ]);

  await startApplication();
});

after(async () => {
  await stopApplication();
  try {
    if (mongoose.connection.readyState === 1) {
      const admin = await UserModel.findOne({ email: adminEmail }).select("_id");
      if (admin && !userIds.some((id) => id.equals(admin._id))) userIds.push(admin._id);
      if (admin) adminId = admin._id;
      if (adminId) await AuthBootstrapModel.deleteOne({ _id: "INITIAL_PLATFORM_ADMIN", user: adminId });
      if (userIds.length > 0) {
        await SessionModel.deleteMany({ user: { $in: userIds } });
        await MembershipModel.deleteMany({ user: { $in: userIds }, clinic: { $in: clinicIds } });
        await UserModel.deleteMany({ _id: { $in: userIds } });
      }
      if (clinicIds.length > 0) await ClinicModel.deleteMany({ _id: { $in: clinicIds } });
      if (rateBucketHashes.size > 0) await LoginAttemptModel.deleteMany({ bucketHash: { $in: [...rateBucketHashes] } });
      assert.equal(await UserModel.countDocuments({ email: { $regex: `^${prefix}` } }), 0);
      assert.equal(await ClinicModel.countDocuments({ slug: { $regex: `^${prefix}` } }), 0);
      if (userIds.length > 0) {
        assert.equal(await SessionModel.countDocuments({ user: { $in: userIds } }), 0);
        assert.equal(await MembershipModel.countDocuments({ user: { $in: userIds }, clinic: { $in: clinicIds } }), 0);
      }
      if (rateBucketHashes.size > 0) {
        assert.equal(await LoginAttemptModel.countDocuments({ bucketHash: { $in: [...rateBucketHashes] } }), 0);
      }
      if (bootstrapMarkerCreated) assert.equal(await AuthBootstrapModel.exists({ _id: "INITIAL_PLATFORM_ADMIN" }), null);
    }
  } finally {
    await mongoose.disconnect();
    assert.equal(mongoose.connection.readyState, 0, "test harness disconnected cleanly");
  }
});

test("authentication integration against the explicitly verified mediflow_test database", async (t) => {
  const origin = appUrl.origin;
  const login = async (email: string, password: string, cookie?: string, requestOrigin = origin) => fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: requestOrigin,
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({ email, password }),
  });

  await t.test("public landing and sign-in pages remain accessible", async () => {
    const landing = await fetch(`${baseUrl}/`);
    assert.equal(landing.status, 200);
    assert.match(await landing.text(), /MediFlow/);
    const loginPage = await fetch(`${baseUrl}/login`);
    assert.equal(loginPage.status, 200);
    assert.match(await loginPage.text(), /Sign in with the account/);
  });

  await t.test("unauthenticated visitors cannot see platform dashboard content", async () => {
    const dashboard = await fetch(`${baseUrl}/admin/dashboard`);
    const body = await dashboard.text();
    assert.equal(body.includes("Platform overview"), false);
    assert.equal(body.includes(adminEmail), false);
  });

  await t.test("Origin protection rejects cross-site login and logout requests", async () => {
    const loginResponse = await login(regularEmail, testPassword, undefined, "https://attacker.invalid");
    assert.equal(loginResponse.status, 403);
    const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST", headers: { origin: "https://attacker.invalid" },
    });
    assert.equal(logoutResponse.status, 403);
  });

  await t.test("streamed login request bodies are size-limited even without Content-Length", async () => {
    const oversizedBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify({
          email: regularEmail,
          password: `${testPassword}${"x".repeat(20_000)}`,
        })));
        controller.close();
      },
    });
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: oversizedBody,
      duplex: "half",
    } as RequestInit & { duplex: "half" });
    assert.equal(response.status, 400);
  });

  await t.test("unknown email, wrong password, and inactive account use the same generic failure", async () => {
    const wrongPassword = await login(regularEmail, "Wrong-Integration-Password-2026!");
    const unknownEmail = await login(emailFor("unknown"), testPassword);
    const inactiveAccount = await login(inactiveEmail, testPassword);
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(inactiveAccount.status, 401);
    const wrongPayload: unknown = await wrongPassword.json();
    const unknownPayload: unknown = await unknownEmail.json();
    const inactivePayload: unknown = await inactiveAccount.json();
    assert.deepEqual(wrongPayload, unknownPayload);
    assert.deepEqual(wrongPayload, inactivePayload);
    assert.equal(JSON.stringify(wrongPayload).includes("passwordHash"), false);
  });

  await t.test("valid login creates an opaque fixed-expiry session and safe cookie/DTO", async () => {
    const response = await login(regularEmail.toUpperCase(), testPassword);
    assert.equal(response.status, 200);
    const payload = await response.json() as { user: Record<string, unknown> };
    assert.equal(payload.user.email, regularEmail);
    assert.equal(payload.user.platformRole, "USER");
    assert.equal("passwordHash" in payload.user, false);
    assert.equal("token" in payload, false);
    const setCookie = response.headers.get("set-cookie");
    assert.ok(setCookie);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /Secure/i);
    assert.match(setCookie, /SameSite=Lax/i);
    assert.match(setCookie, /Path=\//i);
    assert.match(setCookie, /Max-Age=604800/i);
    const rawToken = setCookie.match(/mediflow_session=([^;]+)/)?.[1];
    assert.ok(rawToken);
    const stored = await SessionModel.findOne({ tokenHash: hashSessionToken(rawToken) }).select("+tokenHash +ipHash");
    assert.ok(stored);
    assert.equal(stored.tokenHash, hashSessionToken(rawToken));
    assert.equal(stored.toJSON().tokenHash, undefined);
    assert.equal(stored.toJSON().ipHash, undefined);
    const found = await findValidSession(rawToken);
    assert.ok(found);
    assert.equal(found.expiresAt.getTime() > Date.now(), true);
    await SessionModel.deleteOne({ _id: stored._id });
  });

  await t.test("current-user API rejects unauthenticated access and returns only a safe user", async () => {
    const unauthorized = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthorized.status, 401);
    assert.match(unauthorized.headers.get("content-type") ?? "", /application\/json/);
    const signedIn = await login(regularEmail, testPassword);
    const cookie = signedIn.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(cookie);
    const currentUser = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
    assert.equal(currentUser.status, 200);
    const payload = await currentUser.json() as { user: Record<string, unknown> };
    assert.equal(payload.user.email, regularEmail);
    assert.equal("passwordHash" in payload.user, false);
    assert.equal("tokenHash" in payload, false);
  });

  await t.test("successful reauthentication revokes the prior session to prevent fixation", async () => {
    const firstLogin = await login(regularEmail, testPassword);
    const firstCookie = firstLogin.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(firstCookie);
    const rawToken = firstCookie.split("=", 2)[1];
    assert.ok(await findValidSession(rawToken));

    const switchedLogin = await login(adminEmail, testPassword, firstCookie);
    assert.equal(switchedLogin.status, 200);
    assert.equal(await findValidSession(rawToken), null);
    const adminCookie = switchedLogin.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(adminCookie);
    const dashboard = await fetch(`${baseUrl}/admin/dashboard`, { headers: { cookie: adminCookie } });
    assert.equal(dashboard.status, 200);
    assert.match(await dashboard.text(), /Platform overview/);
  });

  await t.test("ordinary users cannot access platform administration", async () => {
    const regularLogin = await login(regularEmail, testPassword);
    const cookie = regularLogin.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(cookie);
    const dashboard = await fetch(`${baseUrl}/admin/dashboard`, { headers: { cookie } });
    const body = await dashboard.text();
    assert.equal(body.includes("Platform overview"), false);
    assert.equal(body.includes("Administrator access"), false);
  });

  await t.test("dashboard summary API rejects unauthenticated access", async () => {
    const response = await fetch(`${baseUrl}/api/admin/dashboard/summary`);
    assert.equal(response.status, 401);
    assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  });

  await t.test("ordinary users cannot access dashboard summary data", async () => {
    const signedIn = await login(regularEmail, testPassword);
    const cookie = signedIn.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(cookie);
    const response = await fetch(`${baseUrl}/api/admin/dashboard/summary`, { headers: { cookie } });
    assert.equal(response.status, 403);
    assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  });

  await t.test("platform administrator receives accurate counts without account records", async () => {
    assert.ok(dashboardBaseline);
    const signedIn = await login(adminEmail, testPassword);
    assert.equal(signedIn.status, 200);
    const cookie = signedIn.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(cookie);

    const response = await fetch(`${baseUrl}/api/admin/dashboard/summary`, { headers: { cookie } });
    assert.equal(response.status, 200);
    const summary = await response.json() as PlatformDashboardSummary;
    assert.deepEqual(summary, {
      users: { total: dashboardBaseline.users.total + 4, active: dashboardBaseline.users.active + 3 },
      clinics: { total: dashboardBaseline.clinics.total + 4, active: dashboardBaseline.clinics.active + 4 },
      memberships: { total: dashboardBaseline.memberships.total + 3, active: dashboardBaseline.memberships.active + 1 },
      platformAdministrators: dashboardBaseline.platformAdministrators + 1,
    });

    const serializedSummary = JSON.stringify(summary);
    assert.equal(serializedSummary.includes("passwordHash"), false);
    assert.equal(serializedSummary.includes(adminEmail), false);
    assert.equal(serializedSummary.includes(regularEmail), false);
    assert.equal("usersList" in summary, false);
  });

  await t.test("dashboard route renders actual summary data for platform administrators", async () => {
    const signedIn = await login(adminEmail, testPassword);
    const cookie = signedIn.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(cookie);
    const dashboard = await fetch(`${baseUrl}/admin/dashboard`, { headers: { cookie } });
    assert.equal(dashboard.status, 200);
    const body = await dashboard.text();
    assert.match(body, /Platform overview/);
    assert.match(body, /Registered users/);
    assert.match(body, /Administrator access/);
  });

  await t.test("session expiration and revocation are enforced by the API", async () => {
    const expired = await createSession(activeUserId);
    const expiredHash = hashSessionToken(expired.token);
    await SessionModel.updateOne({ tokenHash: expiredHash }, { $set: { expiresAt: new Date(Date.now() - 1_000) } });
    assert.equal(await findValidSession(expired.token), null);
    const expiredResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { cookie: `mediflow_session=${expired.token}` },
    });
    assert.equal(expiredResponse.status, 401);

    const revoked = await createSession(activeUserId);
    await revokeSession(revoked.token);
    assert.equal(await findValidSession(revoked.token), null);
  });

  await t.test("logout enforces Origin, clears the cookie, and revokes the stored session", async () => {
    const signedIn = await login(regularEmail, testPassword);
    const cookie = signedIn.headers.get("set-cookie")?.split(";", 1)[0];
    assert.ok(cookie);
    const rawToken = cookie.split("=", 2)[1];
    const rejected = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST", headers: { origin: "https://attacker.invalid", cookie },
    });
    assert.equal(rejected.status, 403);
    assert.ok(await findValidSession(rawToken));

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST", headers: { origin, cookie },
    });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie") ?? "", /Max-Age=0/i);
    assert.equal(await findValidSession(rawToken), null);
    const afterLogout = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie } });
    assert.equal(afterLogout.status, 401);
    const protectedDashboardAfterLogout = await fetch(`${baseUrl}/admin/dashboard`, { headers: { cookie } });
    assert.equal((await protectedDashboardAfterLogout.text()).includes("Platform overview"), false);
  });

  await t.test("email-based persistent throttling blocks after the configured failure limit", async () => {
    const limitedEmail = emailFor("throttled");
    const keys = createLoginRateLimitKeys(limitedEmail);
    rateBucketHashes.add(keys.email);
    for (let count = 0; count < EMAIL_LOGIN_FAILURE_LIMIT; count += 1) {
      await recordLoginFailure(keys);
    }
    assert.equal(await isLoginRateLimited(keys), true);
    const response = await login(limitedEmail, testPassword);
    assert.equal(response.status, 429);
    await LoginAttemptModel.deleteMany({ bucketHash: keys.email });
    rateBucketHashes.delete(keys.email);
  });

  await t.test("trusted IP throttling blocks many distinct email attempts without storing the raw IP", async () => {
    const clientIp = "203.0.113.77";
    let finalKeys = createLoginRateLimitKeys(emailFor("ip-limit-0"), clientIp);
    for (let index = 0; index < 50; index += 1) {
      const keys = createLoginRateLimitKeys(emailFor(`ip-limit-${index}`), clientIp);
      rateBucketHashes.add(keys.email);
      if (index === 49) finalKeys = keys;
      await recordLoginFailure(keys);
    }
    assert.ok(finalKeys.ip);
    rateBucketHashes.add(finalKeys.ip);
    assert.equal(await isLoginRateLimited({ email: createLoginRateLimitKeys(emailFor("ip-blocked"), clientIp).email, ip: finalKeys.ip }), true);
    const storedIpBucket = await LoginAttemptModel.findOne({ bucketHash: finalKeys.ip }).select("+bucketHash");
    assert.ok(storedIpBucket);
    assert.notEqual(storedIpBucket.bucketHash, clientIp);

    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin, "x-forwarded-for": clientIp },
      body: JSON.stringify({ email: emailFor("ip-blocked"), password: testPassword }),
    });
    assert.equal(response.status, 429);
    await LoginAttemptModel.deleteMany({ bucketHash: { $in: [...rateBucketHashes] } });
    assert.equal(await LoginAttemptModel.countDocuments({ bucketHash: { $in: [...rateBucketHashes] } }), 0);
    rateBucketHashes.clear();
  });

  await t.test("only active clinic membership for the requested tenant authorizes access", async () => {
    const active = await findActiveClinicMembership(activeUserId, activeClinicId);
    assert.ok(active);
    assert.equal(active.status, "ACTIVE");
    assert.equal(active.role, "OWNER");
    assert.equal(await findActiveClinicMembership(activeUserId, suspendedClinicId), null);
    assert.equal(await findActiveClinicMembership(activeUserId, invitedClinicId), null);
    assert.equal(await findActiveClinicMembership(activeUserId, otherClinicId), null);
    assert.equal(await findActiveClinicMembership("invalid-user-id", activeClinicId), null);
  });
});
