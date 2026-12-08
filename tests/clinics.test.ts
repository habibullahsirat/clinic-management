import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { formatInvitationExpiration, hashInvitationToken } from "@/lib/clinics/invitations";
import { normalizeClinicSlug, validateClinicProvisionInput } from "@/lib/clinics/validation";
import { ClinicInvitationModel } from "@/lib/models/ClinicInvitation";
import { ClinicModel } from "@/lib/models/clinic";

test("clinic provisioning input normalizes email, slug, timezone, and currency without accepting invalid values", () => {
  const clinic = validateClinicProvisionInput({
    name: "  North Shore Clinic ", slug: " North Shore Clinic ", email: " CONTACT@EXAMPLE.TEST ", phone: "555-0100",
    address: { line1: "1 Health Way", city: "Test City", postalCode: "10000", country: "US" },
    timezone: "America/Los_Angeles", currency: "usd", settings: { locale: "en-US", dateFormat: "MM/DD/YYYY", timeFormat: "12h" }, ownerEmail: " OWNER@EXAMPLE.TEST ",
  });
  assert.equal(clinic.name, "North Shore Clinic");
  assert.equal(clinic.slug, "north-shore-clinic");
  assert.equal(clinic.email, "contact@example.test");
  assert.equal(clinic.ownerEmail, "owner@example.test");
  assert.equal(clinic.currency, "USD");
  assert.deepEqual(clinic.settings, { locale: "en-US", dateFormat: "MM/DD/YYYY", timeFormat: "12h" });
  const logoClinic = validateClinicProvisionInput({ ...clinic, logo: "https://assets.example.test/clinic.png" });
  assert.equal(logoClinic.logo, "https://assets.example.test/clinic.png");
  assert.equal(normalizeClinicSlug("One  Clinic"), "one-clinic");
  assert.equal(normalizeClinicSlug("../unsafe"), null);
  assert.throws(() => validateClinicProvisionInput({ ...clinic, timezone: "Mars/Olympus" }));
  assert.throws(() => validateClinicProvisionInput({ ...clinic, slug: "bad slug/" }));
  assert.throws(() => validateClinicProvisionInput({ ...clinic, logo: "javascript:alert(1)" }));
});

test("invitation tokens hash deterministically and the schema omits hashes from serialization", async () => {
  const token = "0123456789abcdef0123456789abcdef01234567890";
  const hash = hashInvitationToken(token);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, token);
  assert.equal(hashInvitationToken(token), hash);

  const invitation = new ClinicInvitationModel({
    clinic: new mongoose.Types.ObjectId(),
    email: "OWNER@EXAMPLE.TEST",
    role: "OWNER",
    tokenHash: hash,
    expiresAt: new Date(Date.now() + 60_000),
    status: "PENDING",
    deliveryStatus: "PENDING",
    createdBy: new mongoose.Types.ObjectId(),
  });
  await invitation.validate();
  assert.equal(invitation.email, "owner@example.test");
  assert.equal(invitation.toJSON().tokenHash, undefined);
  assert.equal(invitation.toObject().tokenHash, undefined);
  invitation.set("role", "PLATFORM_ADMIN");
  await assert.rejects(invitation.validate());
});

test("invitation expiry is formatted in a readable UTC date without invalid Intl option combinations", () => {
  const value = formatInvitationExpiration(new Date("2026-12-15T20:30:00.000Z"));
  assert.match(value, /Tuesday, December 15, 2026/);
  assert.match(value, /UTC/);
});

test("clinic search, status, and invitation constraints have explicit supporting indexes", () => {
  const clinicIndexes = ClinicModel.schema.indexes();
  assert.ok(clinicIndexes.some(([fields]) => fields.name === "text" && fields.slug === "text"));
  assert.ok(clinicIndexes.some(([fields]) => fields.isActive === 1 && fields.createdAt === -1));
  const inviteIndexes = ClinicInvitationModel.schema.indexes();
  assert.ok(inviteIndexes.some(([fields, options]) => fields.tokenHash === 1 && options?.unique === true));
  assert.ok(inviteIndexes.some(([fields, options]) => fields.clinic === 1 && options?.unique === true && options.partialFilterExpression?.status === "PENDING"));
  assert.ok(inviteIndexes.some(([fields]) => fields.clinic === 1 && fields.email === 1 && fields.status === 1));
  assert.ok(inviteIndexes.some(([fields]) => fields.clinic === 1 && fields.status === 1 && fields.expiresAt === 1));
});
