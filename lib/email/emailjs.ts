import "server-only";

import emailjs, { EmailJSResponseStatus } from "@emailjs/nodejs";

export interface OwnerInvitationTemplateParams {
  to_email: string;
  owner_name: string;
  clinic_name: string;
  invitation_url: string;
  expires_at: string;
  platform_name: "MediFlow";
}

export class EmailJSConfigurationError extends Error {
  readonly category = "configuration_missing" as const;

  constructor() {
    super("Email delivery is not configured.");
    this.name = "EmailJSConfigurationError";
  }
}

export type EmailJSFailureCategory =
  | "provider_access_rejected"
  | "provider_request_rejected"
  | "provider_rate_limited"
  | "provider_unavailable"
  | "network_error";

export class EmailJSDeliveryError extends Error {
  constructor(readonly category: EmailJSFailureCategory, readonly status?: number) {
    super("Invitation email could not be sent.");
    this.name = "EmailJSDeliveryError";
  }
}

function providerFailure(status: number): EmailJSDeliveryError {
  if (status === 401 || status === 403) return new EmailJSDeliveryError("provider_access_rejected", status);
  if (status === 429) return new EmailJSDeliveryError("provider_rate_limited", status);
  if (status >= 500) return new EmailJSDeliveryError("provider_unavailable", status);
  return new EmailJSDeliveryError("provider_request_rejected", status);
}

function getEmailJSConfiguration() {
  const serviceId = process.env.EMAILJS_SERVICE_ID?.trim();
  const templateId = process.env.EMAILJS_TEMPLATE_ID?.trim();
  const publicKey = process.env.EMAILJS_PUBLIC_KEY?.trim();
  const privateKey = process.env.EMAILJS_PRIVATE_KEY?.trim();
  if (!serviceId || !templateId || !publicKey || !privateKey) throw new EmailJSConfigurationError();
  return { serviceId, templateId, publicKey, privateKey };
}

export async function sendOwnerInvitationTemplate(
  templateParams: OwnerInvitationTemplateParams,
  send: typeof emailjs.send = emailjs.send,
): Promise<void> {
  const { serviceId, templateId, publicKey, privateKey } = getEmailJSConfiguration();
  try {
    const response = await send(serviceId, templateId, { ...templateParams }, { publicKey, privateKey });
    if (response.status !== 200) throw providerFailure(response.status);
  } catch (error) {
    // Deliberately discard provider details, which may contain request data or credentials.
    if (error instanceof EmailJSDeliveryError) throw error;
    if (error instanceof EmailJSResponseStatus) throw providerFailure(error.status);
    throw new EmailJSDeliveryError("network_error");
  }
}

export { EmailJSResponseStatus };
