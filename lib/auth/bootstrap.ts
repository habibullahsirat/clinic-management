import "server-only";

import mongoose from "mongoose";
import { AuthBootstrapModel } from "@/lib/models/AuthBootstrap";
import { UserModel } from "@/lib/models/user";
import { AuthError } from "@/lib/auth/errors";
import { hashPassword } from "@/lib/auth/password";
import { normalizeEmail, validateNewPassword } from "@/lib/auth/validation";
import { connectToDatabase } from "@/lib/mongodb";

export interface BootstrapAdministratorInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export class BootstrapOperationError extends Error {
  readonly stage: string;
  readonly originalError: unknown;

  constructor(stage: string, originalError: unknown) {
    super("Administrator bootstrap failed during a database operation.");
    this.name = "BootstrapOperationError";
    this.stage = stage;
    this.originalError = originalError;
  }
}

function duplicateKeyAuthError(error: unknown): AuthError | null {
  if (typeof error !== "object" || error === null || Reflect.get(error, "code") !== 11000) {
    return null;
  }

  const keyPattern = Reflect.get(error, "keyPattern");
  if (typeof keyPattern === "object" && keyPattern !== null && "email" in keyPattern) {
    return new AuthError("EMAIL_ALREADY_EXISTS");
  }

  return new AuthError("BOOTSTRAP_ALREADY_USED");
}

export async function bootstrapPlatformAdministrator(input: BootstrapAdministratorInput): Promise<void> {
  const email = normalizeEmail(input.email);
  const password = validateNewPassword(input.password);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!email || !firstName || !lastName || firstName.length > 100 || lastName.length > 100) {
    throw new AuthError("INVALID_INPUT");
  }

  let stage = "database connection";
  try {
    await connectToDatabase();
    const connection = mongoose.connection;
    const database = connection.db;
    if (!database) throw new AuthError("CONFIGURATION");

    // Create collections before the transaction; MongoDB transactions cannot create them implicitly.
    stage = "collection preparation";
    for (const collectionName of [UserModel.collection.collectionName, AuthBootstrapModel.collection.collectionName]) {
      const exists = await database.listCollections({ name: collectionName }, { nameOnly: true }).hasNext();
      if (!exists) {
        try {
          await database.createCollection(collectionName);
        } catch (error) {
          if (!(typeof error === "object" && error !== null && Reflect.get(error, "code") === 48)) throw error;
        }
      }
    }

    stage = "existing administrator check";
    const existingAdministrator = await UserModel.exists({ platformRole: "PLATFORM_ADMIN" });
    const existingBootstrap = await AuthBootstrapModel.exists({ _id: "INITIAL_PLATFORM_ADMIN" });
    if (existingAdministrator || existingBootstrap) throw new AuthError("BOOTSTRAP_ALREADY_USED");

    stage = "password hashing";
    const passwordHash = await hashPassword(password);
    stage = "starting database transaction";
    const session = await connection.startSession();
    let transactionStage = "transaction administrator check";
    let transactionFailure: unknown;
    try {
      try {
        await session.withTransaction(async () => {
          transactionStage = "transaction administrator check";
          if (await UserModel.exists({ platformRole: "PLATFORM_ADMIN" }).session(session)) {
            throw new AuthError("BOOTSTRAP_ALREADY_USED");
          }
          transactionStage = "platform administrator insertion";
          const [user] = await UserModel.create(
            [{ firstName, lastName, email, passwordHash, platformRole: "PLATFORM_ADMIN", isActive: true }],
            { session },
          );
          transactionStage = "bootstrap marker insertion";
          await AuthBootstrapModel.create([{ _id: "INITIAL_PLATFORM_ADMIN", user: user._id }], { session });
          transactionStage = "transaction commit";
        });
      } catch (error) {
        transactionFailure = error;
      }
    } finally {
      try {
        await session.endSession();
      } catch (error) {
        if (!transactionFailure) {
          throw new BootstrapOperationError("session cleanup", error);
        }
      }
    }

    if (transactionFailure) {
      if (transactionFailure instanceof AuthError) throw transactionFailure;
      const duplicateError = duplicateKeyAuthError(transactionFailure);
      if (duplicateError) throw duplicateError;
      throw new BootstrapOperationError(transactionStage, transactionFailure);
    }
  } catch (error) {
    if (error instanceof AuthError || error instanceof BootstrapOperationError) throw error;
    const duplicateError = duplicateKeyAuthError(error);
    if (duplicateError) throw duplicateError;
    throw new BootstrapOperationError(stage, error);
  }
}
