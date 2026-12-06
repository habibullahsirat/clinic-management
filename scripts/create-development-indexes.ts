import { loadEnvConfig } from "@next/env";
import mongoose from "mongoose";
import { DatabaseError, toDatabaseError } from "@/lib/database-errors";
import { connectToDatabase } from "@/lib/mongodb";
import { AppointmentModel, AppointmentSlotModel, ClinicInvitationModel, ClinicModel, DoctorAvailabilityModel, DoctorModel, EncounterModel, LoginAttemptModel, MembershipModel, PatientDoctorAssignmentModel, PatientModel, PatientSequenceModel, SessionModel, UserModel } from "@/lib/models";
import { getMongoUri } from "@/lib/env";

loadEnvConfig(process.cwd());

const developmentDatabaseName = /(?:^|[_-])(?:dev|development|test|testing)$/i;

async function createDevelopmentIndexes(): Promise<void> {
  try {
    if (process.env.NODE_ENV === "production") {
      throw new DatabaseError("UNSAFE_DATABASE_TARGET");
    }

    const uri = getMongoUri();
    const targetDatabaseName = decodeURIComponent(new URL(uri).pathname.slice(1).split("/")[0] ?? "");

    if (!developmentDatabaseName.test(targetDatabaseName)) {
      throw new DatabaseError("UNSAFE_DATABASE_TARGET");
    }

    await connectToDatabase();

    for (const model of [UserModel, ClinicModel, MembershipModel, SessionModel, LoginAttemptModel, ClinicInvitationModel, PatientSequenceModel, PatientModel, DoctorModel, PatientDoctorAssignmentModel, DoctorAvailabilityModel, AppointmentModel, AppointmentSlotModel, EncounterModel]) {
      await model.createIndexes();
      console.log(`${model.modelName}: ${model.schema.indexes().length} index definitions applied.`);
    }
  } catch (error) {
    console.error(toDatabaseError(error).message);
    process.exitCode = 1;
  } finally {
    try {
      await mongoose.disconnect();
    } catch (error) {
      console.error(toDatabaseError(error).message);
      process.exitCode = 1;
    }
  }
}

void createDevelopmentIndexes();
