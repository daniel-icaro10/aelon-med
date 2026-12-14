-- CreateEnum
CREATE TYPE "ExamCategory" AS ENUM ('EXAM', 'WHOOP');

-- DropIndex
DROP INDEX "Exam_patientId_performedAt_idx";

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "category" "ExamCategory" NOT NULL DEFAULT 'EXAM';

-- AlterTable
ALTER TABLE "Report" ADD COLUMN     "conduct" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "Exam_patientId_category_performedAt_idx" ON "Exam"("patientId", "category", "performedAt");
