import "server-only";

import { normalizeEmail } from "@/lib/auth/validation";

export interface ClinicProvisionInput {
  name: string;
  slug: string;
  email: string;
  phone: string;
  logo?: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    region?: string;
    postalCode: string;
    country: string;
  };
  timezone: string;
  currency: string;
  settings: {
    locale?: string;
    dateFormat?: string;
    timeFormat?: "12h" | "24h";
  };
  ownerEmail: string;
}

export class ClinicInputError extends Error {
  constructor(message = "Check the clinic details and try again.") {
    super(message);
    this.name = "ClinicInputError";
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function requiredText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= max ? normalized : null;
}

function optionalText(value: unknown, max: number): string | undefined | null {
  if (value === undefined || value === "") return undefined;
  return requiredText(value, max);
}

export function normalizeClinicSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const slug = value.trim().toLowerCase().replace(/\s+/g, "-");
  return slug.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
}

export function validateClinicProvisionInput(value: unknown): ClinicProvisionInput {
  const body = record(value);
  const address = record(body?.address);
  const settings = record(body?.settings ?? {});
  if (!body || !address || !settings) throw new ClinicInputError();

  const name = requiredText(body.name, 160);
  const slug = normalizeClinicSlug(body.slug);
  const email = normalizeEmail(body.email);
  const phone = requiredText(body.phone, 40);
  const logo = optionalText(body.logo, 2048);
  const line1 = requiredText(address.line1, 200);
  const line2 = optionalText(address.line2, 200);
  const city = requiredText(address.city, 120);
  const region = optionalText(address.region, 120);
  const postalCode = requiredText(address.postalCode, 24);
  const country = requiredText(address.country, 120);
  const timezone = requiredText(body.timezone, 100);
  const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "";
  const ownerEmail = normalizeEmail(body.ownerEmail);
  const locale = optionalText(settings.locale, 35);
  const dateFormat = optionalText(settings.dateFormat, 40);
  const timeFormat = settings.timeFormat === undefined || settings.timeFormat === "" ? undefined : settings.timeFormat;

  if (
    !name || !slug || !email || !phone || logo === null || !line1 || line2 === null || !city || region === null || !postalCode ||
    !country || !timezone || !/^[A-Z]{3}$/.test(currency) || !ownerEmail || locale === null || dateFormat === null ||
    (timeFormat !== undefined && timeFormat !== "12h" && timeFormat !== "24h")
  ) {
    throw new ClinicInputError();
  }

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    throw new ClinicInputError("Enter a valid IANA timezone.");
  }
  if (logo) {
    try {
      if (new URL(logo).protocol !== "https:") throw new Error("Unsupported logo URL protocol.");
    } catch {
      throw new ClinicInputError("Enter a valid secure logo URL.");
    }
  }

  return {
    name,
    slug,
    email,
    phone,
    ...(logo ? { logo } : {}),
    address: {
      line1,
      ...(line2 ? { line2 } : {}),
      city,
      ...(region ? { region } : {}),
      postalCode,
      country,
    },
    timezone,
    currency,
    settings: {
      ...(locale ? { locale } : {}),
      ...(dateFormat ? { dateFormat } : {}),
      ...(timeFormat ? { timeFormat } : {}),
    },
    ownerEmail,
  };
}

export function validateInvitationEmail(value: unknown): string {
  const email = normalizeEmail(value);
  if (!email) throw new ClinicInputError("Enter a valid email address.");
  return email;
}

export function validateClinicId(value: string): boolean {
  return /^[a-f\d]{24}$/i.test(value);
}

