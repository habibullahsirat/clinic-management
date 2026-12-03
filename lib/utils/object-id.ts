import "server-only";

import { Types } from "mongoose";

export class InvalidObjectIdError extends Error {
  constructor() {
    super("The requested record identifier is invalid.");
    this.name = "InvalidObjectIdError";
  }
}

export function isObjectId(value: unknown): value is string {
  return typeof value === "string" && /^[\da-f]{24}$/i.test(value);
}

export function toObjectId(value: string): Types.ObjectId {
  if (!isObjectId(value)) {
    throw new InvalidObjectIdError();
  }

  return new Types.ObjectId(value);
}

export function tryToObjectId(value: unknown): Types.ObjectId | null {
  return isObjectId(value) ? new Types.ObjectId(value) : null;
}
