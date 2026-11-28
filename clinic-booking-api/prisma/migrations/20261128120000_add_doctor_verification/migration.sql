-- Doctor verification (Egypt): syndicate license, degree, national ID and
-- specialty certificate checks. Self-registered doctors start PENDING and
-- only become visible/bookable after an admin approves them.

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('SYNDICATE_LICENSE', 'DEGREE_CERTIFICATE', 'NATIONAL_ID', 'SPECIALTY_CERTIFICATE');

-- AlterTable
ALTER TABLE "Doctor" ADD COLUMN "licenseNumber" TEXT,
ADD COLUMN "nationalId" TEXT,
ADD COLUMN "university" TEXT,
ADD COLUMN "graduationYear" INTEGER,
ADD COLUMN "specialtyCertificate" TEXT,
ADD COLUMN "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "verificationNote" TEXT,
ADD COLUMN "verificationSubmittedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Doctor_verificationStatus_idx" ON "Doctor"("verificationStatus");

-- CreateTable
CREATE TABLE "DoctorDocument" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "type" "DocumentType" NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoctorDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DoctorDocument_doctorId_idx" ON "DoctorDocument"("doctorId");

-- CreateIndex
CREATE UNIQUE INDEX "DoctorDocument_doctorId_type_key" ON "DoctorDocument"("doctorId", "type");

-- AddForeignKey
ALTER TABLE "DoctorDocument" ADD CONSTRAINT "DoctorDocument_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
