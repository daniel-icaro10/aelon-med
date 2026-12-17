-- CreateEnum
CREATE TYPE "AgentProvider" AS ENUM ('MANUS', 'CLAUDE');

-- AlterTable
ALTER TABLE "Analysis" ADD COLUMN     "agentId" TEXT,
ADD COLUMN     "agentName" TEXT,
ADD COLUMN     "provider" "AgentProvider" NOT NULL DEFAULT 'MANUS';

-- CreateTable
CREATE TABLE "Agent" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "provider" "AgentProvider" NOT NULL,
    "prompt" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Agent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Agent_active_name_idx" ON "Agent"("active", "name");

-- AddForeignKey
ALTER TABLE "Analysis" ADD CONSTRAINT "Analysis_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Agent" ADD CONSTRAINT "Agent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
