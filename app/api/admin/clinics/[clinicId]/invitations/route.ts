import { connection } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { clinicErrorResponse, readClinicJson } from "@/lib/clinics/http";
import { createOwnerInvitation, deliverOwnerInvitation } from "@/lib/clinics/invitations";
import { ClinicInputError, validateClinicId, validateInvitationEmail } from "@/lib/clinics/validation";
import { authJson } from "@/lib/auth/http";

type RouteContext = { params: Promise<{ clinicId: string }> };

export async function POST(request: Request, { params }: RouteContext): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const user = await requirePlatformAdmin();
    const { clinicId } = await params;
    if (!validateClinicId(clinicId)) return authJson({ error: "Clinic not found." }, 404);
    const body = await readClinicJson(request);
    if (typeof body !== "object" || body === null || Array.isArray(body)) throw new ClinicInputError();
    const email = validateInvitationEmail(Reflect.get(body, "email"));
    const replaceExisting = Reflect.get(body, "replaceExisting") === true;
    const invitation = await createOwnerInvitation({ clinicId, email, createdBy: user.id, replaceExisting });
    const emailSent = await deliverOwnerInvitation(invitation);
    return authJson({
      emailDelivery: emailSent ? "sent" : "failed",
      message: emailSent
        ? "Owner invitation sent."
        : "The invitation was saved, but its email was not sent. Check the server diagnostic, then issue a fresh invitation after resolving the problem.",
    }, 201);
  } catch (error) {
    return clinicErrorResponse(error);
  }
}
