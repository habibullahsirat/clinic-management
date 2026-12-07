import { test } from "node:test";
import assert from "node:assert/strict";
import emailjs from "@emailjs/nodejs";
import { sendOwnerInvitationTemplate, type OwnerInvitationTemplateParams } from "@/lib/email/emailjs";

const environmentKeys = ["EMAILJS_SERVICE_ID", "EMAILJS_TEMPLATE_ID", "EMAILJS_PUBLIC_KEY", "EMAILJS_PRIVATE_KEY"] as const;
const values = ["service-test", "template-test", "public-test", "private-test"] as const;
const templateParams: OwnerInvitationTemplateParams = {
  to_email: "owner@example.test",
  owner_name: "Clinic owner",
  clinic_name: "North Clinic",
  invitation_url: "https://mediflow.example/accept-invitation?token=one-time-test-token",
  expires_at: "Monday, January 1, 2029 at 12:00 AM UTC",
  platform_name: "MediFlow",
};

async function withEmailJSConfiguration(callback: () => Promise<void>): Promise<void> {
  const previous = environmentKeys.map((key) => process.env[key]);
  environmentKeys.forEach((key, index) => { process.env[key] = values[index]; });
  try { await callback(); }
  finally { environmentKeys.forEach((key, index) => { if (previous[index] === undefined) delete process.env[key]; else process.env[key] = previous[index]; }); }
}

test("invitation template uses expected trusted parameters and passes credentials per send call", async () => {
  await withEmailJSConfiguration(async () => {
    let captured: { serviceId: string; templateId: string; params: Record<string, unknown>; options: { publicKey?: string; privateKey?: string } } | undefined;
    await sendOwnerInvitationTemplate(templateParams, async (serviceId, templateId, params, options) => {
      captured = { serviceId, templateId, params: params ?? {}, options: { publicKey: options?.publicKey, privateKey: options?.privateKey } };
      return new emailjs.EmailJSResponseStatus(200, "OK");
    });
    assert.equal(captured?.serviceId, values[0]);
    assert.equal(captured?.templateId, values[1]);
    assert.deepEqual(captured?.options, { publicKey: values[2], privateKey: values[3] });
    assert.deepEqual(captured?.params, templateParams);
    assert.deepEqual(Object.keys(captured?.params ?? {}).sort(), ["clinic_name", "expires_at", "invitation_url", "owner_name", "platform_name", "to_email"].sort());
  });
});

test("EmailJS provider errors are replaced with a safe generic delivery error", async () => {
  await withEmailJSConfiguration(async () => {
    const secret = "private-test";
    const tokenUrl = templateParams.invitation_url;
    await assert.rejects(
      sendOwnerInvitationTemplate(templateParams, async () => { throw new Error(`${secret} ${tokenUrl}`); }),
      (error: unknown) => {
        if (!(error instanceof Error)) return false;
        assert.equal(error.message, "Invitation email could not be sent.");
        assert.equal(error.message.includes(secret), false);
        assert.equal(error.message.includes(tokenUrl), false);
        assert.equal(error.cause, undefined);
        return true;
      },
    );
  });
});

test("provider rejection diagnostics keep only the HTTP status and a fixed category", async () => {
  await withEmailJSConfiguration(async () => {
    const invitationUrl = templateParams.invitation_url;
    await assert.rejects(
      sendOwnerInvitationTemplate(templateParams, async () => new emailjs.EmailJSResponseStatus(422, invitationUrl)),
      (error: unknown) => {
        if (!(error instanceof Error)) return false;
        assert.equal(error.name, "EmailJSDeliveryError");
        assert.equal(error.message, "Invitation email could not be sent.");
        assert.equal(error.message.includes(invitationUrl), false);
        assert.equal("category" in error && error.category === "provider_request_rejected", true);
        assert.equal("status" in error && error.status === 422, true);
        assert.equal(error.cause, undefined);
        return true;
      },
    );
  });
});

test("missing EmailJS settings raise a safe configuration error only when delivery is requested", async () => {
  const previous = environmentKeys.map((key) => process.env[key]);
  environmentKeys.forEach((key) => { delete process.env[key]; });
  try {
    await assert.rejects(sendOwnerInvitationTemplate(templateParams), (error: unknown) => {
      assert.equal(error instanceof Error, true);
      return error instanceof Error && error.message === "Email delivery is not configured.";
    });
  } finally {
    environmentKeys.forEach((key, index) => { if (previous[index] !== undefined) process.env[key] = previous[index]; });
  }
});
