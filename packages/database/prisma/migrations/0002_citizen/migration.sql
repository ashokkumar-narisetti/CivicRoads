-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN     "address" TEXT,
ADD COLUMN     "imagePublicId" TEXT,
ADD COLUMN     "submissionHash" TEXT,
ALTER COLUMN "estimatedCost" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "ComplaintStatusLog" ADD COLUMN     "remarks" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_imagePublicId_key" ON "Complaint"("imagePublicId");

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_submissionHash_key" ON "Complaint"("submissionHash");

-- CreateIndex
CREATE INDEX "ComplaintStatusLog_complaintId_changedAt_idx" ON "ComplaintStatusLog"("complaintId", "changedAt");
