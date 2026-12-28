BEGIN;
-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'MODIFIED', 'INCORRECT_DETECTION', 'FIELD_INSPECTION_REQUIRED');

-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN     "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "workflowRevision" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ComplaintStatusLog" ADD COLUMN     "publicMessage" TEXT,
ADD COLUMN     "rejectionReason" TEXT;

-- CreateTable
CREATE TABLE "ComplaintVerification" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "originalAssessment" JSONB NOT NULL,
    "status" "VerificationStatus" NOT NULL,
    "severity" TEXT,
    "potholeCount" INTEGER,
    "cost" DECIMAL(14,2),
    "costConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "remarks" TEXT NOT NULL,
    "observations" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplaintVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FieldInspection" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "lengthM" DECIMAL(12,6),
    "widthM" DECIMAL(12,6),
    "averageDepthM" DECIMAL(12,6),
    "areaSqM" DECIMAL(12,6),
    "rate" DECIMAL(11,2),
    "charges" DECIMAL(11,2),
    "rateSource" TEXT,
    "estimate" DECIMAL(14,2),
    "basis" TEXT,
    "material" TEXT,
    "method" TEXT,
    "inspectedAt" TIMESTAMP(3) NOT NULL,
    "remarks" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FieldInspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contractor" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Contractor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "engineerId" TEXT,
    "contractorId" TEXT,
    "priority" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "estimatedCost" DECIMAL(14,2),
    "actualCost" DECIMAL(14,2),
    "expectedAt" TIMESTAMP(3) NOT NULL,
    "publishDeadline" BOOLEAN NOT NULL DEFAULT false,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "repairDescription" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrderEvent" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "remarks" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkOrderEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairEvidence" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RepairEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "complaintId" TEXT,
    "eventKey" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ComplaintVerification_complaintId_createdAt_idx" ON "ComplaintVerification"("complaintId", "createdAt");

-- CreateIndex
CREATE INDEX "FieldInspection_complaintId_createdAt_idx" ON "FieldInspection"("complaintId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Contractor_vendorId_key" ON "Contractor"("vendorId");

-- CreateIndex
CREATE INDEX "Contractor_municipalityId_idx" ON "Contractor"("municipalityId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_code_key" ON "WorkOrder"("code");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_complaintId_key" ON "WorkOrder"("complaintId");

-- CreateIndex
CREATE INDEX "WorkOrder_engineerId_completedAt_idx" ON "WorkOrder"("engineerId", "completedAt");

-- CreateIndex
CREATE INDEX "WorkOrder_contractorId_completedAt_idx" ON "WorkOrder"("contractorId", "completedAt");

-- CreateIndex
CREATE INDEX "WorkOrder_expectedAt_idx" ON "WorkOrder"("expectedAt");

-- CreateIndex
CREATE INDEX "WorkOrderEvent_workOrderId_createdAt_idx" ON "WorkOrderEvent"("workOrderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "RepairEvidence_publicId_key" ON "RepairEvidence"("publicId");

-- CreateIndex
CREATE INDEX "RepairEvidence_workOrderId_idx" ON "RepairEvidence"("workOrderId");

-- CreateIndex
CREATE INDEX "Notification_officerId_createdAt_idx" ON "Notification"("officerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_officerId_eventKey_key" ON "Notification"("officerId", "eventKey");

-- AddForeignKey
ALTER TABLE "ComplaintVerification" ADD CONSTRAINT "ComplaintVerification_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintVerification" ADD CONSTRAINT "ComplaintVerification_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "Officer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldInspection" ADD CONSTRAINT "FieldInspection_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldInspection" ADD CONSTRAINT "FieldInspection_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "Officer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contractor" ADD CONSTRAINT "Contractor_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Officer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_engineerId_fkey" FOREIGN KEY ("engineerId") REFERENCES "Officer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_contractorId_fkey" FOREIGN KEY ("contractorId") REFERENCES "Contractor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderEvent" ADD CONSTRAINT "WorkOrderEvent_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderEvent" ADD CONSTRAINT "WorkOrderEvent_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "Officer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairEvidence" ADD CONSTRAINT "RepairEvidence_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairEvidence" ADD CONSTRAINT "RepairEvidence_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "Officer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "Officer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ComplaintVerification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FieldInspection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Contractor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkOrderEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RepairEvidence" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkOrder" ADD CONSTRAINT one_assignee CHECK (num_nonnulls("engineerId","contractorId")=1);
COMMIT;
