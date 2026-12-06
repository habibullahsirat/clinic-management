import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/auth";
import { validateRequestOrigin } from "@/lib/auth/validation";
import { clinicErrorResponse, readClinicJson } from "@/lib/clinics/http";
import { acceptOwnerInvitation } from "@/lib/clinics/invitations";
import { ClinicInputError } from "@/lib/clinics/validation";
import { authJson } from "@/lib/auth/http";

export async function POST(request: Request): Promise<Response> {
  await connection();
  try {
    validateRequestOrigin(request);
    const body = await readClinicJson(request);
    if (typeof body !== "object" || body === null || Array.isArray(body)) throw new ClinicInputError();
    const token = Reflect.get(body, "token");
    if (typeof token !== "string") throw new ClinicInputError();
    const currentUser = await getCurrentUser();
    const accepted = await acceptOwnerInvitation({
      token,
      currentUser,
      firstName: Reflect.get(body, "firstName"),
      lastName: Reflect.get(body, "lastName"),
      password: Reflect.get(body, "password"),
    });
    return authJson({ message: "Invitation accepted.", clinicName: accepted.clinicName });
  } catch (error) {
    return clinicErrorResponse(error);
  }
}
