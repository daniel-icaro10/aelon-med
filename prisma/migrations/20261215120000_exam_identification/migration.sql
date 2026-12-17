-- CreateEnum
CREATE TYPE "IdentifyStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED');

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "identifyError" TEXT,
ADD COLUMN     "identifyStatus" "IdentifyStatus" NOT NULL DEFAULT 'DONE',
ADD COLUMN     "identifyTaskId" TEXT,
ADD COLUMN     "laboratory" TEXT;

-- CreateIndex
CREATE INDEX "Exam_identifyTaskId_idx" ON "Exam"("identifyTaskId");
