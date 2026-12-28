BEGIN;
-- CreateEnum
CREATE TYPE "RoutingMode" AS ENUM ('BOUNDARY_BASED', 'PIN_CODE_BASED');

-- AlterEnum
ALTER TYPE "RoutingMethod" ADD VALUE 'PIN_CODE_BASED';

-- CreateTable
CREATE TABLE "PostalVersion" (
    "id" TEXT NOT NULL,
    "postalCode" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "effectiveFrom" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMPTZ(3),
    "createdBy" TEXT NOT NULL,
    "closedBy" TEXT,
    "reason" TEXT NOT NULL,

    CONSTRAINT "PostalVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoutingConfig" (
    "version" SERIAL NOT NULL,
    "mode" "RoutingMode" NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,

    CONSTRAINT "RoutingConfig_pkey" PRIMARY KEY ("version")
);

-- CreateTable
CREATE TABLE "RoutingJob" (
    "complaintId" TEXT NOT NULL,
    "configVersion" INTEGER NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAt" TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP,
    "lease" TEXT,
    "outcome" TEXT NOT NULL DEFAULT 'PENDING',
    "postalCode" TEXT,
    "address" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoutingJob_pkey" PRIMARY KEY ("complaintId")
);

-- CreateTable
CREATE TABLE "RoutingAttempt" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "mappingId" TEXT,
    "outcome" TEXT NOT NULL,
    "postalCode" TEXT,
    "officerId" TEXT,
    "provider" TEXT,
    "cacheHit" BOOLEAN,
    "durationMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoutingAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeoEntry" (
    "key" TEXT NOT NULL,
    "value" JSONB,
    "expires" TIMESTAMPTZ(3) NOT NULL,
    "lease" TEXT,

    CONSTRAINT "GeoEntry_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "PostalVersion_postalCode_effectiveFrom_idx" ON "PostalVersion"("postalCode", "effectiveFrom");

-- CreateIndex
CREATE INDEX "PostalVersion_municipalityId_effectiveTo_idx" ON "PostalVersion"("municipalityId", "effectiveTo");

-- CreateIndex
CREATE INDEX "RoutingJob_nextAt_idx" ON "RoutingJob"("nextAt");

-- CreateIndex
CREATE INDEX "RoutingJob_outcome_postalCode_idx" ON "RoutingJob"("outcome", "postalCode");

-- CreateIndex
CREATE INDEX "RoutingAttempt_complaintId_createdAt_idx" ON "RoutingAttempt"("complaintId", "createdAt");

-- CreateIndex
CREATE INDEX "RoutingAttempt_mappingId_idx" ON "RoutingAttempt"("mappingId");

-- CreateIndex
CREATE INDEX "RoutingAttempt_createdAt_idx" ON "RoutingAttempt"("createdAt");

-- CreateIndex
CREATE INDEX "GeoEntry_expires_idx" ON "GeoEntry"("expires");

-- AddForeignKey
ALTER TABLE "PostalVersion" ADD CONSTRAINT "PostalVersion_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostalVersion" ADD CONSTRAINT "PostalVersion_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostalVersion" ADD CONSTRAINT "PostalVersion_closedBy_fkey" FOREIGN KEY ("closedBy") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutingConfig" ADD CONSTRAINT "RoutingConfig_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutingJob" ADD CONSTRAINT "RoutingJob_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutingJob" ADD CONSTRAINT "RoutingJob_configVersion_fkey" FOREIGN KEY ("configVersion") REFERENCES "RoutingConfig"("version") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutingAttempt" ADD CONSTRAINT "RoutingAttempt_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "RoutingJob"("complaintId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutingAttempt" ADD CONSTRAINT "RoutingAttempt_mappingId_fkey" FOREIGN KEY ("mappingId") REFERENCES "PostalVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PostalVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RoutingConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RoutingJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RoutingAttempt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GeoEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PostalVersion" ADD CONSTRAINT indian_pin CHECK ("postalCode" ~ '^[1-9][0-9]{5}$' AND ("effectiveTo" IS NULL OR "effectiveTo">="effectiveFrom"));
CREATE UNIQUE INDEX active_indian_pin ON "PostalVersion" ("postalCode") WHERE "effectiveTo" IS NULL;
INSERT INTO "RoutingConfig"(mode,reason) VALUES ('BOUNDARY_BASED','Existing geographical routing');
-- Capture exactly the configuration visible at submission, including a durable work item.
CREATE FUNCTION public.enqueue_jurisdiction() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW."locationConfirmed" AND NEW."routingStatus"='PENDING' AND NEW."assignedOfficerId" IS NULL THEN
 INSERT INTO public."RoutingJob"("complaintId","configVersion")
 SELECT NEW.id,version FROM public."RoutingConfig" ORDER BY version DESC LIMIT 1;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER enqueue_jurisdiction AFTER INSERT ON "Complaint" FOR EACH ROW EXECUTE FUNCTION public.enqueue_jurisdiction();
COMMIT;
