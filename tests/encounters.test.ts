import { test } from "node:test";
import assert from "node:assert/strict";
import { EncounterModel } from "@/lib/models/Encounter";
import { EncounterInputError, validateEncounterCreateInput, validateEncounterUpdateInput } from "@/lib/encounters/validation";

const patientId = "507f1f77bcf86cd799439011";
const appointmentId = "507f1f77bcf86cd799439012";

test("encounter input requires one context and validates clinical content and vital signs", () => {
  const result = validateEncounterCreateInput({ appointmentId, chiefComplaint: "  Follow-up ", symptoms: "cough\nfatigue", diagnoses: [], vitalSigns: { systolicBloodPressure: "120", diastolicBloodPressure: "80" } });
  assert.equal(result.chiefComplaint, "Follow-up");
  assert.deepEqual(result.symptoms, ["cough", "fatigue"]);
  assert.equal(result.vitalSigns?.systolicBloodPressure, 120);
  assert.throws(() => validateEncounterCreateInput({ patientId, appointmentId, chiefComplaint: "x" }), EncounterInputError);
  assert.throws(() => validateEncounterCreateInput({ patientId, chiefComplaint: "x", vitalSigns: { heartRateBpm: 500 } }), EncounterInputError);
  assert.throws(() => validateEncounterCreateInput({ patientId, chiefComplaint: "x", vitalSigns: { systolicBloodPressure: 70, diastolicBloodPressure: 90 } }), EncounterInputError);
});

test("ordinary encounter updates cannot finalize or move a record back to draft", () => {
  assert.throws(() => validateEncounterUpdateInput({ chiefComplaint: "x", status: "FINALIZED" }), EncounterInputError);
  assert.equal(validateEncounterUpdateInput({ chiefComplaint: "x", status: "IN_PROGRESS" }).status, "IN_PROGRESS");
});

test("encounter schema declares clinic sequence, history and appointment uniqueness indexes", () => {
  const indexes = EncounterModel.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.clinic === 1 && fields.encounterNumber === 1 && options?.unique === true));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.patient === 1 && fields.encounterDate === -1));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.doctor === 1 && fields.encounterDate === -1));
  assert.ok(indexes.some(([fields, options]) => fields.clinic === 1 && fields.appointment === 1 && options?.unique === true));
});
