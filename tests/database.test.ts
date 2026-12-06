import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { DatabaseError, toDatabaseError } from "@/lib/database-errors";
import { platformDashboardUnavailableResponse } from "@/lib/admin/dashboard-response";
import { getMongoUri } from "@/lib/env";
import { connectToDatabase } from "@/lib/mongodb";
import { ClinicModel } from "@/lib/models/clinic";
import { MEMBERSHIP_ROLES, MEMBERSHIP_STATUSES, MembershipModel } from "@/lib/models/membership";
import { UserModel } from "@/lib/models/user";
import { isObjectId, toObjectId, tryToObjectId } from "@/lib/utils/object-id";

test("MongoDB URI validation is deferred until database functionality is used", () => {
  const previousUri = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;

  try {
    assert.throws(getMongoUri, (error: unknown) =>
      error instanceof DatabaseError && error.code === "MISSING_CONFIGURATION",
    );

    process.env.MONGODB_URI = "not-a-mongodb-uri";
    assert.throws(getMongoUri, (error: unknown) =>
      error instanceof DatabaseError && error.code === "INVALID_CONNECTION_STRING",
    );

    process.env.MONGODB_URI = "mongodb+srv://user:password@cluster.example.mongodb.net/mediflow_test";
    assert.equal(getMongoUri(), process.env.MONGODB_URI);
  } finally {
    if (previousUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = previousUri;
    }
  }
});

test("concurrent connection requests share a pending Mongoose connection", async () => {
  const previousUri = process.env.MONGODB_URI;
  const originalConnect = mongoose.connect;
  let connectCalls = 0;
  let resolveConnection: ((connection: typeof mongoose) => void) | undefined;
  let connectionOptions: Parameters<typeof mongoose.connect>[1] | undefined;

  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/mediflow_test";
  mongoose.connect = ((_uri, options) => {
    connectCalls += 1;
    connectionOptions = options;
    return new Promise<typeof mongoose>((resolve) => {
      resolveConnection = resolve;
    });
  }) as typeof mongoose.connect;

  try {
    const first = connectToDatabase();
    const second = connectToDatabase();

    assert.equal(connectCalls, 1);
    assert.ok(resolveConnection);

    resolveConnection(mongoose);
    const [firstConnection, secondConnection] = await Promise.all([first, second]);

    assert.equal(firstConnection, mongoose);
    assert.equal(secondConnection, mongoose);
    assert.equal(connectCalls, 1);
    assert.equal(connectionOptions?.maxPoolSize, 10);
    assert.equal(connectionOptions?.serverSelectionTimeoutMS, 30_000);
    assert.equal(connectionOptions?.connectTimeoutMS, 30_000);
    assert.equal(connectionOptions?.autoIndex, false);
  } finally {
    mongoose.connect = originalConnect;

    const cache = globalThis as typeof globalThis & {
      mongooseCache?: { connection: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
    };
    if (cache.mongooseCache) {
      cache.mongooseCache.connection = null;
      cache.mongooseCache.promise = null;
    }

    if (previousUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = previousUri;
    }
  }
});

test("failed connections are sanitized and can be retried", async () => {
  const previousUri = process.env.MONGODB_URI;
  const originalConnect = mongoose.connect;
  let connectCalls = 0;

  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/mediflow_test";
  mongoose.connect = (() => {
    connectCalls += 1;
    return Promise.reject(new Error("failure containing private credentials"));
  }) as typeof mongoose.connect;

  try {
    const first = connectToDatabase();
    const second = connectToDatabase();
    const results = await Promise.allSettled([first, second]);

    assert.equal(connectCalls, 1);
    for (const result of results) {
      assert.equal(result.status, "rejected");
      if (result.status === "rejected") {
        assert.ok(result.reason instanceof DatabaseError);
        assert.equal(result.reason.message.includes("private credentials"), false);
      }
    }

    await assert.rejects(connectToDatabase(), (error: unknown) => error instanceof DatabaseError);
    assert.equal(connectCalls, 2);
  } finally {
    mongoose.connect = originalConnect;

    const cache = globalThis as typeof globalThis & {
      mongooseCache?: { connection: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
    };
    if (cache.mongooseCache) {
      cache.mongooseCache.connection = null;
      cache.mongooseCache.promise = null;
    }

    if (previousUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = previousUri;
    }
  }
});

test("models register once and declare the required indexes", () => {
  assert.equal(mongoose.models.User, UserModel);
  assert.equal(mongoose.models.Clinic, ClinicModel);
  assert.equal(mongoose.models.Membership, MembershipModel);

  assert.deepEqual(UserModel.schema.indexes().map(([fields, options]) => ({ fields, unique: options.unique })), [
    { fields: { email: 1 }, unique: true },
  ]);
  const clinicIndexes = ClinicModel.schema.indexes();
  assert.ok(clinicIndexes.some(([fields, options]) => fields.slug === 1 && options.unique === true));
  assert.ok(clinicIndexes.some(([fields]) => fields.name === "text" && fields.slug === "text"));
  assert.ok(clinicIndexes.some(([fields]) => fields.isActive === 1 && fields.createdAt === -1));
  assert.ok(clinicIndexes.some(([fields]) => fields.createdAt === -1 && fields._id === -1));
  assert.deepEqual(
    MembershipModel.schema.indexes().map(([fields, options]) => ({ fields, unique: options.unique })),
    [
      { fields: { user: 1, clinic: 1 }, unique: true },
      { fields: { clinic: 1, status: 1 }, unique: undefined },
      { fields: { user: 1, status: 1 }, unique: undefined },
    ],
  );
});

test("user fields normalize and password hashes are excluded from serialization", async () => {
  const user = new UserModel({
    firstName: " Ada ",
    lastName: " Lovelace ",
    email: "  ADA@EXAMPLE.COM ",
    passwordHash: "hash-value",
  });

  await user.validate();
  assert.equal(user.firstName, "Ada");
  assert.equal(user.lastName, "Lovelace");
  assert.equal(user.email, "ada@example.com");
  assert.equal(user.isActive, true);
  assert.equal(user.toJSON().passwordHash, undefined);
  assert.equal(user.toObject().passwordHash, undefined);
  assert.equal(UserModel.schema.path("passwordHash").options.select, false);
});

test("clinic slug, currency, membership enums, and required fields validate", async () => {
  const clinic = new ClinicModel({
    name: "North Clinic",
    slug: "  NORTH-CLINIC ",
    email: "CONTACT@EXAMPLE.COM",
    phone: "555-0100",
    address: { line1: "1 Main St", city: "Portland", postalCode: "97201", country: "US" },
    timezone: "America/Los_Angeles",
    currency: "usd",
  });

  await clinic.validate();
  assert.equal(clinic.slug, "north-clinic");
  assert.equal(clinic.email, "contact@example.com");
  assert.equal(clinic.currency, "USD");
  assert.equal(clinic.isActive, true);
  assert.deepEqual(MEMBERSHIP_ROLES, ["OWNER", "MANAGER", "DOCTOR", "RECEPTIONIST", "STAFF"]);
  assert.deepEqual(MEMBERSHIP_STATUSES, ["ACTIVE", "INVITED", "SUSPENDED"]);

  const invalidMembership = new MembershipModel({
    user: new mongoose.Types.ObjectId(),
    clinic: new mongoose.Types.ObjectId(),
    role: "ROOT",
    status: "ACTIVE",
  });
  await assert.rejects(invalidMembership.validate(), mongoose.Error.ValidationError);

  const incompleteClinic = new ClinicModel({ name: "Missing required fields" });
  await assert.rejects(incompleteClinic.validate(), mongoose.Error.ValidationError);
});

test("ObjectId helpers accept only canonical 24-character hexadecimal IDs", () => {
  const valid = "507f1f77bcf86cd799439011";
  assert.equal(isObjectId(valid), true);
  assert.equal(isObjectId("short-id"), false);
  assert.equal(toObjectId(valid).toHexString(), valid);
  assert.equal(tryToObjectId("invalid"), null);
  const privateFailure = new Error("private details");
  const safeFailure = toDatabaseError(privateFailure);
  assert.equal(safeFailure.message, "The database operation could not be completed.");
  assert.equal(safeFailure.originalError, privateFailure);
  assert.equal(toDatabaseError({ code: 11000 }).code, "DUPLICATE_KEY");
});

test("dashboard summary failures return a generic safe API error", async () => {
  const privateFailure = new Error("private database detail and credential-like value");
  const logged: unknown[][] = [];
  const originalError = console.error;
  console.error = (...values: unknown[]) => { logged.push(values); };

  try {
    const response = platformDashboardUnavailableResponse(privateFailure);
    assert.equal(response.status, 503);
    const body = await response.json() as { error: string };
    assert.deepEqual(body, { error: "Platform summary is temporarily unavailable." });
    assert.equal(JSON.stringify(body).includes("private database detail"), false);
    assert.deepEqual(logged, [["Platform dashboard summary is unavailable:", "DATABASE_OPERATION_FAILED"]]);
  } finally {
    console.error = originalError;
  }
});
