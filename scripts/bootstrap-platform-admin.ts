import { loadEnvConfig } from "@next/env";
import mongoose from "mongoose";
import { BootstrapOperationError, bootstrapPlatformAdministrator } from "@/lib/auth/bootstrap";
import { DatabaseError, toDatabaseError } from "@/lib/database-errors";
import { AuthError } from "@/lib/auth/errors";
import { AuthBootstrapModel } from "@/lib/models/AuthBootstrap";
import { UserModel } from "@/lib/models/user";
import { connectToDatabase } from "@/lib/mongodb";
import { getMongoUri } from "@/lib/env";
import { normalizeEmail, validateNewPassword } from "@/lib/auth/validation";
import { readHiddenLine } from "@/scripts/read-hidden-line";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

loadEnvConfig(process.cwd());

let valuesToRedact: string[] = [
  process.env.AUTH_SECRET ?? "",
  process.env.MONGODB_URI ?? "",
  process.env.MONGODB_TEST_URI ?? "",
];
let activeBootstrapStage = "bootstrap startup";

function redactBootstrapMessage(message: string): string {
  let safeMessage = message;
  for (const value of valuesToRedact) {
    if (value.length < 3) continue;
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    safeMessage = safeMessage.replace(new RegExp(escaped, "gi"), "[redacted]");
  }

  return safeMessage
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[redacted MongoDB URI]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted email]")
    .replace(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g, "[redacted password hash]")
    .replace(/\b[A-Za-z0-9_-]{43}\b/g, "[redacted token]")
    .replace(/(password|passwd|pwd|secret|token)(\s*[:=]\s*)[^\s,;]+/gi, "$1$2[redacted]")
    .slice(0, 500);
}

function readErrorField(error: unknown, field: string): unknown {
  return typeof error === "object" && error !== null ? Reflect.get(error, field) : undefined;
}

function bootstrapFailureDiagnostic(error: unknown): Record<string, unknown> {
  let diagnosticStage = activeBootstrapStage;
  let diagnosticError = error;
  const causes: Array<Record<string, unknown>> = [];
  const seenCauses = new Set<unknown>();
  for (let depth = 0; depth < 4; depth += 1) {
    let nextCause: unknown;
    if (diagnosticError instanceof BootstrapOperationError) {
      diagnosticStage = diagnosticError.stage;
      nextCause = diagnosticError.originalError;
    } else if (diagnosticError instanceof DatabaseError && diagnosticError.originalError !== undefined) {
      nextCause = diagnosticError.originalError;
    } else {
      nextCause = readErrorField(diagnosticError, "cause");
    }

    if (nextCause === undefined || seenCauses.has(nextCause)) break;
    seenCauses.add(diagnosticError);
    const causeName = readErrorField(nextCause, "name");
    const causeCode = readErrorField(nextCause, "code");
    const causeCodeName = readErrorField(nextCause, "codeName");
    const causeMessage = readErrorField(nextCause, "message");
    causes.push({
      name: typeof causeName === "string" ? causeName : "UnknownError",
      ...(typeof causeCode === "string" || typeof causeCode === "number" ? { code: causeCode } : {}),
      ...(typeof causeCodeName === "string" ? { codeName: causeCodeName } : {}),
      message: typeof causeMessage === "string" ? redactBootstrapMessage(causeMessage) : "Unknown error",
    });
    diagnosticError = nextCause;
  }

  const name = readErrorField(diagnosticError, "name");
  const rawCode = readErrorField(diagnosticError, "code");
  const rawCodeName = readErrorField(diagnosticError, "codeName");
  const rawLabels = readErrorField(diagnosticError, "errorLabels");
  const rawKeyPattern = readErrorField(diagnosticError, "keyPattern");
  const rawValidationErrors = readErrorField(diagnosticError, "errors");
  const errorName = typeof name === "string" ? name : "UnknownError";
  const code = typeof rawCode === "number" || typeof rawCode === "string" ? rawCode : undefined;
  const codeName = typeof rawCodeName === "string" ? rawCodeName : undefined;
  const labels = Array.isArray(rawLabels)
    ? rawLabels.filter((label): label is string => typeof label === "string").slice(0, 8)
    : [];
  const duplicateKeyFields = typeof rawKeyPattern === "object" && rawKeyPattern !== null
    ? Object.keys(rawKeyPattern).slice(0, 8)
    : [];
  const validationPaths = typeof rawValidationErrors === "object" && rawValidationErrors !== null
    ? Object.keys(rawValidationErrors).slice(0, 12)
    : [];
  const rawMessage = readErrorField(diagnosticError, "message");
  const message = typeof rawMessage === "string" ? redactBootstrapMessage(rawMessage) : "Unknown error";

  let category = "unexpected_bootstrap_error";
  if (errorName === "AbortError" || code === "ABORT_ERR") {
    category = diagnosticStage.includes("input") ? "interactive_input_aborted" : "operation_aborted";
  } else if (errorName === "ValidationError" || validationPaths.length > 0) category = "mongoose_validation";
  else if (code === 11000) category = "duplicate_key";
  else if (code === 13 || code === 18 || codeName === "Unauthorized") category = "mongodb_authorization";
  else if (labels.some((label) => label.includes("Transaction")) || codeName?.includes("Transaction")) category = "mongodb_transaction";
  else if (errorName.startsWith("Mongo")) category = "mongodb_operation";

  const rawStack = readErrorField(diagnosticError, "stack");
  const stack = typeof rawStack === "string"
    ? redactBootstrapMessage(rawStack).split(/\r?\n/).slice(0, 8).join("\n")
    : undefined;

  return {
    category,
    stage: diagnosticStage,
    name: errorName,
    ...(code === undefined ? {} : { code }),
    ...(codeName ? { codeName } : {}),
    ...(labels.length > 0 ? { errorLabels: labels } : {}),
    ...(duplicateKeyFields.length > 0 ? { duplicateKeyFields } : {}),
    ...(validationPaths.length > 0 ? { validationPaths } : {}),
    message,
    causes,
    ...(stack ? { stack } : {}),
  };
}

async function askHidden(question: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY)
    throw new Error("Run auth:bootstrap in an interactive terminal.");
  stdout.write(question);
  stdin.setEncoding("utf8");
  stdin.setRawMode(true);
  stdin.resume();
  try {
    return await readHiddenLine(stdin);
  } finally {
    stdin.setRawMode(false);
    stdout.write("\n");
  }
}

async function main(): Promise<void> {
  activeBootstrapStage = "development database safety check";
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
    activeBootstrapStage = "administrator first-name input";
    firstName = (await prompts.question("Administrator first name: ")).trim();
    activeBootstrapStage = "administrator last-name input";
    lastName = (await prompts.question("Administrator last name: ")).trim();
    activeBootstrapStage = "administrator email input";
    emailRaw = await prompts.question("Administrator email: ");
  } finally {
    prompts.close();
  }

  valuesToRedact = [...valuesToRedact, firstName, lastName, emailRaw];
  activeBootstrapStage = "administrator password input";
  const password = await askHidden("Administrator password (input hidden): ");
  valuesToRedact.push(password);
  activeBootstrapStage = "administrator password confirmation input";
  const confirmation = await askHidden(
    "Confirm administrator password (input hidden): ",
  );
  valuesToRedact.push(confirmation);
  console.log("Confirmation received. Validating administrator input...");
  activeBootstrapStage = "administrator input validation";
  if (password !== confirmation) throw new AuthError("INVALID_INPUT");
  validateNewPassword(password);
  const email = normalizeEmail(emailRaw);
  if (!email) throw new AuthError("INVALID_INPUT");
  valuesToRedact = [
    firstName,
    lastName,
    email,
    password,
    confirmation,
    process.env.AUTH_SECRET ?? "",
    process.env.MONGODB_URI ?? "",
    process.env.MONGODB_TEST_URI ?? "",
  ];

  activeBootstrapStage = "CLI database preflight connection";
  console.log("Connecting to the development database...");
  try {
    await connectToDatabase();
  } catch (error) {
    throw new BootstrapOperationError("CLI database preflight connection", error);
  }
  console.log("Database connected.");
  activeBootstrapStage = "existing administrator preflight";
  console.log("Checking one-time administrator bootstrap status...");
  try {
    if (
      (await UserModel.exists({ platformRole: "PLATFORM_ADMIN" })) ||
      (await AuthBootstrapModel.exists({ _id: "INITIAL_PLATFORM_ADMIN" }))
    ) {
      throw new AuthError("BOOTSTRAP_ALREADY_USED");
    }
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new BootstrapOperationError("existing administrator preflight", error);
  }
  activeBootstrapStage = "administrator creation transaction";
  console.log("Creating the administrator and bootstrap marker in a transaction...");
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
    const safeError = error instanceof BootstrapOperationError ? error.originalError : error;
    const safeMessage = safeError instanceof AuthError ? safeError.message : toDatabaseError(safeError).message;
    console.error(safeMessage);
    const hasSanitizedCause = error instanceof BootstrapOperationError ||
      (error instanceof DatabaseError && error.originalError !== undefined);
    if (!(error instanceof AuthError) && (!(error instanceof DatabaseError) || hasSanitizedCause)) {
      console.error("Bootstrap diagnostic:", JSON.stringify(bootstrapFailureDiagnostic(error)));
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    activeBootstrapStage = "database cleanup/disconnect";
    try {
      await mongoose.disconnect();
    } catch (error) {
      console.error("The database connection could not be closed cleanly.");
      console.error("Bootstrap diagnostic:", JSON.stringify(bootstrapFailureDiagnostic(error)));
      process.exitCode = 1;
    } finally {
      valuesToRedact = [];
    }
  });
