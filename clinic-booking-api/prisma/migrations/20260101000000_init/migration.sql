-- Migration: initial schema for the clinic booking API.
-- Apply it with `npx prisma migrate dev` (it runs the SQL in this folder)
-- or manually with psql. The unique constraints below are the database
-- backstop against double-booking (see the schema comments).

CREATE UNIQUE INDEX IF NOT EXISTS "Appointment_doctorId_date_startTime_key"
  ON "Appointment" ("doctorId", "date", "startTime");
CREATE UNIQUE INDEX IF NOT EXISTS "Appointment_patientId_date_startTime_key"
  ON "Appointment" ("patientId", "date", "startTime");
CREATE INDEX IF NOT EXISTS "Appointment_doctorId_date_idx"
  ON "Appointment" ("doctorId", "date");
CREATE INDEX IF NOT EXISTS "Appointment_patientId_date_idx"
  ON "Appointment" ("patientId", "date");
