import { test } from "node:test";
import assert from "node:assert/strict";
import { DoctorModel } from "@/lib/models/Doctor";
import { DoctorInputError, validateDoctorInput, validateDoctorUpdate } from "@/lib/doctors/validation";
import { escapeDoctorSearch } from "@/lib/doctors/data";

test("doctor input normalizes names and email and validates experience, license, phone, and qualifications", () => {
  const doctor = validateDoctorInput({
    firstName: "  Zoë  ", lastName: "  Van   Lee ", email: " ZOE@EXAMPLE.TEST ", phone: "+1 (206) 555-0188",
    specialization: " Family Medicine ", qualifications: "MD\nBoard Certification", experienceYears: "12",
    licenseNumber: "WA-MD/123", professionalBio: "  Primary care  ",
  });
  assert.equal(doctor.firstName, "Zoë");
  assert.equal(doctor.lastName, "Van Lee");
  assert.equal(doctor.email, "zoe@example.test");
  assert.deepEqual(doctor.qualifications, ["MD", "Board Certification"]);
  assert.equal(doctor.experienceYears, 12);
  assert.equal(doctor.professionalBio, "Primary care");
  assert.throws(() => validateDoctorInput({ firstName: "A", lastName: "B", email: "a@b.test", phone: "555-555-5555", specialization: "Care", qualifications: ["MD"], experienceYears: 1.2 }), DoctorInputError);
  assert.throws(() => validateDoctorInput({ firstName: "A", lastName: "B", email: "a@b.test", phone: "555-555-5555", specialization: "Care", qualifications: ["MD"], experienceYears: 81 }), DoctorInputError);
  assert.throws(() => validateDoctorInput({ firstName: "A", lastName: "B", email: "a@b.test", phone: "555-555-5555", specialization: "Care", qualifications: ["MD"], experienceYears: 1, licenseNumber: "<script>" }), DoctorInputError);
  assert.throws(() => validateDoctorUpdate({ firstName: "   " }), DoctorInputError);
  assert.deepEqual(validateDoctorUpdate({ professionalBio: "" }), { professionalBio: undefined });
});

test("doctor indexes enforce clinic-local numbers and one optional clinic User link", () => {
  const indexes = DoctorModel.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => fields.clinic === 1 && fields.doctorNumber === 1 && options?.unique === true));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.status === 1 && fields.createdAt === -1));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.firstName === 1 && fields.lastName === 1));
  assert.ok(indexes.some(([fields]) => fields.clinic === 1 && fields.specialization === 1));
  assert.ok(indexes.some(([fields, options]) => fields.clinic === 1 && fields.user === 1 && options?.unique === true));
  assert.equal(escapeDoctorSearch(".*[MD](x)"), "\\.\\*\\[MD\\]\\(x\\)");
  assert.equal(DoctorModel.schema.path("clinic").options.immutable, true);
  assert.equal(DoctorModel.schema.path("doctorNumber").options.immutable, true);
});
