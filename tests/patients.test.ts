import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { PatientModel, PATIENT_GENDERS } from "@/lib/models/Patient";
import { PatientSequenceModel } from "@/lib/models/PatientSequence";
import { escapePatientSearch, patientUpdateDocument } from "@/lib/patients/data";
import { PatientInputError, validatePatientInput, validatePatientUpdate } from "@/lib/patients/validation";

test("patient input normalizes contacts, allows optional details, and rejects invalid dates and phone values", () => {
  const patient = validatePatientInput({
    firstName: "  Alex ", lastName: " Person ", contactPhone: "+1 (206) 555-0199", email: " ALEX@EXAMPLE.TEST ",
    dateOfBirth: "1990-02-03", gender: "PREFER_NOT_TO_SAY", address: { city: " Seattle " },
  });
  assert.equal(patient.firstName, "Alex");
  assert.equal(patient.email, "alex@example.test");
  assert.deepEqual(patient.address, { city: "Seattle" });
  assert.equal(patient.emergencyContact, undefined);
  assert.throws(() => validatePatientInput({ firstName: "Alex", lastName: "Person", contactPhone: "123" }), PatientInputError);
  assert.throws(() => validatePatientInput({ firstName: "Alex", lastName: "Person", contactPhone: "555-555-5555", dateOfBirth: "2099-01-01" }), PatientInputError);
  assert.throws(() => validatePatientInput({ firstName: "Alex", lastName: "Person", contactPhone: "555-555-5555", gender: "ADMIN" }), PatientInputError);
  assert.deepEqual(PATIENT_GENDERS, ["FEMALE", "MALE", "NON_BINARY", "SELF_DESCRIBED", "PREFER_NOT_TO_SAY"]);
});

test("patient indexes enforce clinic-local identifiers and support clinic-scoped directory queries", () => {
  const indexes = PatientModel.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.clinic === 1 && fields.patientNumber === 1 && options?.unique === true));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.status === 1 && fields.createdAt === -1 && fields._id === -1));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.createdAt === -1 && fields._id === -1));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.firstName === 1 && fields.lastName === 1));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.contactPhone === 1));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.email === 1));
  assert.deepEqual(PatientSequenceModel.schema.indexes().some(([fields, options]) => fields.clinic === 1 && fields.key === 1 && options?.unique === true), true);

  const clinic = new mongoose.Types.ObjectId();
  const user = new mongoose.Types.ObjectId();
  const patient = new PatientModel({ clinic, patientNumber: "PT-000001", firstName: "A", lastName: "B", contactPhone: "555-555-5555", createdBy: user, updatedBy: user });
  assert.equal(patient.patientNumber, "PT-000001");
  assert.equal(PatientModel.schema.path("patientNumber").options.immutable, true);
  assert.equal(PatientModel.schema.path("clinic").options.immutable, true);
});

test("patient search escapes regex syntax and partial edits preserve omitted optional information", () => {
  assert.equal(escapePatientSearch(".*[a](b)"), "\\.\\*\\[a\\]\\(b\\)");
  const partial = validatePatientUpdate({ address: { city: "Portland" } });
  const update = patientUpdateDocument(partial, new mongoose.Types.ObjectId().toString());
  assert.deepEqual(update.$set["address.city"], "Portland");
  assert.equal("address.line1" in (update.$unset ?? {}), false);
  assert.equal("firstName" in update.$set, false);
});
