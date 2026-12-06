import { connection } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { clinicErrorResponse } from "@/lib/clinics/http";
import { revokeOwnerInvitation } from "@/lib/clinics/invitations";
import { validateClinicId } from "@/lib/clinics/validation";

type RouteContext = { params: Promise<{ clinicId: string; invitationId: string }> };

export async function DELETE(request: Request, { params }: RouteContext): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    await requirePlatformAdmin();
    const { clinicId, invitationId } = await params;
    if (!validateClinicId(clinicId) || !validateClinicId(invitationId)) {
      return authJson({ error: "Invitation not found." }, 404);
    }
    const revoked = await revokeOwnerInvitation(clinicId, invitationId);
    return revoked ? authJson({ status: "REVOKED" }) : authJson({ error: "Invitation not found or no longer pending." }, 404);
  } catch (error) {
    return clinicErrorResponse(error);
  }
}
