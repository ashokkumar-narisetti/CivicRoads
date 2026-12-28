BEGIN;
-- AlterTable
ALTER TABLE "Municipality" ADD COLUMN     "administrativeType" TEXT,
ADD COLUMN     "contactEmail" TEXT,
ADD COLUMN     "contactPhone" TEXT;

-- AlterTable
ALTER TABLE "Officer" ADD COLUMN     "joinedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AuthEvent" ADD COLUMN     "previous" JSONB,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "updated" JSONB;

-- AlterTable
ALTER TABLE "Contractor" ADD COLUMN     "address" TEXT,
ADD COLUMN     "contactPerson" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "registrationRef" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "broadcastId" TEXT;

-- CreateTable
CREATE TABLE "ContractorArea" (
    "contractorId" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,

    CONSTRAINT "ContractorArea_pkey" PRIMARY KEY ("contractorId","municipalityId")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "version" INTEGER NOT NULL,
    "config" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("version")
);

-- CreateTable
CREATE TABLE "NotificationBroadcast" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "targetId" TEXT,
    "adminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationBroadcast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdministrativeNote" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdministrativeNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContractorArea_municipalityId_idx" ON "ContractorArea"("municipalityId");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationBroadcast_requestId_key" ON "NotificationBroadcast"("requestId");

-- CreateIndex
CREATE INDEX "NotificationBroadcast_createdAt_idx" ON "NotificationBroadcast"("createdAt");

-- CreateIndex
CREATE INDEX "AdministrativeNote_complaintId_createdAt_idx" ON "AdministrativeNote"("complaintId", "createdAt");

-- CreateIndex
CREATE INDEX "AuthEvent_event_createdAt_idx" ON "AuthEvent"("event", "createdAt");

-- CreateIndex
CREATE INDEX "AuthEvent_targetId_idx" ON "AuthEvent"("targetId");

-- CreateIndex
CREATE INDEX "Notification_broadcastId_idx" ON "Notification"("broadcastId");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_broadcastId_fkey" FOREIGN KEY ("broadcastId") REFERENCES "NotificationBroadcast"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractorArea" ADD CONSTRAINT "ContractorArea_contractorId_fkey" FOREIGN KEY ("contractorId") REFERENCES "Contractor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractorArea" ADD CONSTRAINT "ContractorArea_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemSetting" ADD CONSTRAINT "SystemSetting_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationBroadcast" ADD CONSTRAINT "NotificationBroadcast_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdministrativeNote" ADD CONSTRAINT "AdministrativeNote_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdministrativeNote" ADD CONSTRAINT "AdministrativeNote_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContractorArea" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SystemSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NotificationBroadcast" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdministrativeNote" ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX "Municipality_normalized_code" ON "Municipality" (upper(trim(code)));
COMMIT;
