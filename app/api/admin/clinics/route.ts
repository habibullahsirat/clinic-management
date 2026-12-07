import { connection } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth/authorization";
import { authJson } from "@/lib/auth/http";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { createClinicWithOwnerInvitation, deliverOwnerInvitation } from "@/lib/clinics/invitations";
import { clinicErrorResponse, readClinicJson } from "@/lib/clinics/http";
import { validateClinicProvisionInput } from "@/lib/clinics/validation";
import { ClinicModel } from "@/lib/models/clinic";
import { connectToDatabase } from "@/lib/mongodb";
import mongoose from "mongoose";

export async function POST(request: Request): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const user = await requirePlatformAdmin();
    const input = validateClinicProvisionInput(await readClinicJson(request));
    await connectToDatabase();
    if (await ClinicModel.exists({ slug: input.slug })) {
      return authJson({ error: "A clinic with this slug already exists." }, 409);
    }
    const { ownerEmail, ...clinic } = input;
    const created = await createClinicWithOwnerInvitation({ clinic, createdBy: user.id, ownerEmail });
    const emailSent = await deliverOwnerInvitation(created.invitation);
    return authJson({
      clinicId: created.clinicId,
      emailDelivery: emailSent ? "sent" : "failed",
      message: emailSent
        ? "Clinic created and owner invitation sent."
        : "Clinic created. The owner invitation is pending, but its email was not sent. Check the server diagnostic, resolve the problem, then issue a fresh invitation from the clinic page.",
    }, 201);
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return authJson({ error: "Check the clinic details and try again." }, 400);
    }
    return clinicErrorResponse(error);
  }
}
