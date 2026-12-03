import "server-only";

export type AuthErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "INVALID_ORIGIN"
  | "INVALID_INPUT"
  | "RATE_LIMITED"
  | "CONFIGURATION"
  | "BOOTSTRAP_ALREADY_USED"
  | "EMAIL_ALREADY_EXISTS";

const authErrorMessages: Record<AuthErrorCode, string> = {
  UNAUTHENTICATED: "Authentication is required.",
  FORBIDDEN: "You are not allowed to access this resource.",
  INVALID_ORIGIN: "This request could not be verified.",
  INVALID_INPUT: "The submitted information is invalid.",
  RATE_LIMITED: "Too many sign-in attempts. Try again later.",
  CONFIGURATION: "Authentication is not configured correctly on the server.",
  BOOTSTRAP_ALREADY_USED: "Initial administrator provisioning has already been completed.",
  EMAIL_ALREADY_EXISTS: "That email address is already in use.",
};

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode) {
    super(authErrorMessages[code]);
    this.name = "AuthError";
    this.code = code;
  }
}
