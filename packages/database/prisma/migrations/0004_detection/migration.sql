-- CreateEnum
CREATE TYPE "AIStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN     "aiConfidence" DOUBLE PRECISION,
ADD COLUMN     "aiFailureReason" TEXT,
ADD COLUMN     "aiProcessedAt" TIMESTAMP(3),
ADD COLUMN     "aiSource" TEXT,
ADD COLUMN     "aiStatus" "AIStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "boundingBoxes" JSONB,
ADD COLUMN     "imageHeight" INTEGER,
ADD COLUMN     "imageWidth" INTEGER,
ADD COLUMN     "inferenceTimeMs" DOUBLE PRECISION,
ADD COLUMN     "modelVersion" TEXT,
ADD COLUMN     "potholeCount" INTEGER,
ADD COLUMN     "potholeDetected" BOOLEAN,
ADD COLUMN     "processingTimeMs" DOUBLE PRECISION;
