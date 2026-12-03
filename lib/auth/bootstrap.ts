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

export async function bootstrapPlatformAdministrator(input: BootstrapAdministratorInput): Promise<void> {
  const email = normalizeEmail(input.email);
  const password = validateNewPassword(input.password);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!email || !firstName || !lastName || firstName.length > 100 || lastName.length > 100) {
    throw new AuthError("INVALID_INPUT");
  }

  await connectToDatabase();
  const connection = mongoose.connection;
  const database = connection.db;
  if (!database) throw new AuthError("CONFIGURATION");

  // Create collections before the transaction; MongoDB transactions cannot create them implicitly.
  for (const collectionName of [UserModel.collection.collectionName, AuthBootstrapModel.collection.collectionName]) {
    const exists = await database.listCollections({ name: collectionName }, { nameOnly: true }).hasNext();
    if (!exists) {
      try {
        await database.createCollection(collectionName);
      } catch (error) {
        if (!(typeof error === "object" && error !== null && "code" in error && error.code === 48)) throw error;
      }
    }
  }

  const existingAdministrator = await UserModel.exists({ platformRole: "PLATFORM_ADMIN" });
  const existingBootstrap = await AuthBootstrapModel.exists({ _id: "INITIAL_PLATFORM_ADMIN" });
  if (existingAdministrator || existingBootstrap) throw new AuthError("BOOTSTRAP_ALREADY_USED");

  const passwordHash = await hashPassword(password);
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      if (await UserModel.exists({ platformRole: "PLATFORM_ADMIN" }).session(session)) {
        throw new AuthError("BOOTSTRAP_ALREADY_USED");
      }
      const [user] = await UserModel.create(
        [{ firstName, lastName, email, passwordHash, platformRole: "PLATFORM_ADMIN", isActive: true }],
        { session },
      );
      await AuthBootstrapModel.create([{ _id: "INITIAL_PLATFORM_ADMIN", user: user._id }], { session });
    });
  } catch (error) {
    if (error instanceof AuthError) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      if ("keyPattern" in error && typeof error.keyPattern === "object" && error.keyPattern !== null && "email" in error.keyPattern) {
        throw new AuthError("EMAIL_ALREADY_EXISTS");
      }
      throw new AuthError("BOOTSTRAP_ALREADY_USED");
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
