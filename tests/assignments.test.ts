import { test } from "node:test";
import assert from "node:assert/strict";
import { PatientDoctorAssignmentModel } from "@/lib/models/PatientDoctorAssignment";

test("assignment schema preserves clinic ownership and uniquely protects active pairs while retaining history", () => {
  const indexes = PatientDoctorAssignmentModel.schema.indexes();
  const activeUnique = indexes.find(([fields, options]) => fields.clinic === 1 && fields.patient === 1 && fields.doctor === 1 && options?.unique === true);
  assert.ok(activeUnique);
  assert.deepEqual(activeUnique[1]?.partialFilterExpression, { status: "ACTIVE" });
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.patient === 1 && fields.assignedAt === -1));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.doctor === 1 && fields.assignedAt === -1));
  for (const field of ["clinic", "patient", "doctor", "assignedAt", "assignedBy"]) {
    assert.equal(PatientDoctorAssignmentModel.schema.path(field).options.immutable, true);
  }
  assert.equal(PatientDoctorAssignmentModel.schema.path("status").options.enum?.includes("INACTIVE"), true);
});
