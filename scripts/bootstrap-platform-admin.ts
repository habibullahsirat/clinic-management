import { loadEnvConfig } from "@next/env";
import mongoose from "mongoose";
import { bootstrapPlatformAdministrator } from "@/lib/auth/bootstrap";
import { DatabaseError, toDatabaseError } from "@/lib/database-errors";
import { AuthError } from "@/lib/auth/errors";
import { AuthBootstrapModel } from "@/lib/models/AuthBootstrap";
import { UserModel } from "@/lib/models/user";
import { connectToDatabase } from "@/lib/mongodb";
import { getMongoUri } from "@/lib/env";
import { normalizeEmail, validateNewPassword } from "@/lib/auth/validation";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

loadEnvConfig(process.cwd());

async function askHidden(question: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY)
    throw new Error("Run auth:bootstrap in an interactive terminal.");
  stdout.write(question);
  stdin.setEncoding("utf8");
  stdin.setRawMode(true);
  stdin.resume();
  let result = "";
  try {
    for await (const chunk of stdin) {
      const input = String(chunk);
      let shouldFinish = false;
      for (const character of input) {
        if (character === "\u0003") throw new Error("Prompt cancelled.");
        if (character === "\r" || character === "\n") {
          shouldFinish = true;
          break;
        }
        if (character === "\u007f" || character === "\b") {
          result = Array.from(result).slice(0, -1).join("");
        } else if ((character.codePointAt(0) ?? 0) >= 32) {
          result += character;
        }
      }
      if (shouldFinish) break;
    }
  } finally {
    stdin.setRawMode(false);
    stdout.write("\n");
  }
  return result;
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production")
    throw new DatabaseError("UNSAFE_BOOTSTRAP_TARGET");
  const databaseName = decodeURIComponent(
    new URL(getMongoUri()).pathname.slice(1).split("/")[0] ?? "",
  );
  if (!/(?:^|[_-])(?:dev|development)$/i.test(databaseName)) {
    throw new DatabaseError("UNSAFE_BOOTSTRAP_TARGET");
  }
  if (!stdin.isTTY || !stdout.isTTY)
    throw new Error("Run auth:bootstrap in an interactive terminal.");

  const prompts = createInterface({ input: stdin, output: stdout });
  let firstName = "";
  let lastName = "";
  let emailRaw = "";
  try {
    firstName = (await prompts.question("Administrator first name: ")).trim();
    lastName = (await prompts.question("Administrator last name: ")).trim();
    emailRaw = await prompts.question("Administrator email: ");
  } finally {
    prompts.close();
  }

  const password = await askHidden("Administrator password (input hidden): ");
  const confirmation = await askHidden(
    "Confirm administrator password (input hidden): ",
  );
  if (password !== confirmation) throw new AuthError("INVALID_INPUT");
  validateNewPassword(password);
  const email = normalizeEmail(emailRaw);
  if (!email) throw new AuthError("INVALID_INPUT");

  await connectToDatabase();
  if (
    (await UserModel.exists({ platformRole: "PLATFORM_ADMIN" })) ||
    (await AuthBootstrapModel.exists({ _id: "INITIAL_PLATFORM_ADMIN" }))
  ) {
    throw new AuthError("BOOTSTRAP_ALREADY_USED");
  }
  await bootstrapPlatformAdministrator({
    firstName,
    lastName,
    email,
    password,
  });
  console.log("Initial platform administrator created.");
}

main()
  .catch((error: unknown) => {
    console.error(
      error instanceof AuthError
        ? error.message
        : toDatabaseError(error).message,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
