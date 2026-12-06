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
  constructor() {
    super("Email delivery is not configured.");
    this.name = "EmailJSConfigurationError";
  }
}

export class EmailJSDeliveryError extends Error {
  constructor() {
    super("Invitation email could not be sent.");
    this.name = "EmailJSDeliveryError";
  }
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
    if (response.status !== 200) throw new EmailJSDeliveryError();
  } catch {
    // Deliberately discard provider details, which may contain request data or credentials.
    throw new EmailJSDeliveryError();
  }
}

export { EmailJSResponseStatus };
