import { loadEnvConfig } from "@next/env";
import mongoose from "mongoose";
import { DatabaseError, toDatabaseError } from "@/lib/database-errors";
import { getMongoUri } from "@/lib/env";
import { connectToDatabase } from "@/lib/mongodb";
import { AppointmentModel, AppointmentSlotModel, ClinicInvitationModel, ClinicModel, DoctorAvailabilityModel, DoctorModel, EncounterModel, LoginAttemptModel, MembershipModel, PatientDoctorAssignmentModel, PatientModel, PatientSequenceModel, SessionModel, UserModel } from "@/lib/models";

loadEnvConfig(process.cwd());

async function verifyDatabase(): Promise<void> {
  try {
    if (process.env.NODE_ENV === "production") {
      throw new DatabaseError("UNSAFE_DATABASE_TARGET");
    }

    const uri = getMongoUri();
    const databaseName = decodeURIComponent(new URL(uri).pathname.slice(1).split("/")[0] ?? "");

    if (!/(?:^|[_-])(?:dev|development|test|testing)$/i.test(databaseName)) {
      throw new DatabaseError("UNSAFE_DATABASE_TARGET");
    }

    const instance = await connectToDatabase();
    const database = instance.connection.db;

    if (!database || instance.connection.readyState !== 1) {
      throw new Error("MongoDB did not enter the connected state.");
    }

    await database.admin().ping();

    const models = [UserModel, ClinicModel, MembershipModel, SessionModel, LoginAttemptModel, ClinicInvitationModel, PatientSequenceModel, PatientModel, DoctorModel, PatientDoctorAssignmentModel, DoctorAvailabilityModel, AppointmentModel, AppointmentSlotModel, EncounterModel];
    console.log("MongoDB connectivity: verified");
    console.log(`Database name: ${database.databaseName}`);
    console.log(`Connection state: ${instance.connection.readyState} (connected)`);
    console.log(`Registered models: ${models.map((model) => model.modelName).join(", ")}`);
    console.log(`Collections: ${models.map((model) => model.collection.collectionName).join(", ")}`);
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

void verifyDatabase();
