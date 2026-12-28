BEGIN;
-- CreateEnum
CREATE TYPE "RoutingStatus" AS ENUM ('PENDING', 'ASSIGNED', 'UNMATCHED', 'AMBIGUOUS', 'NO_OFFICER_AVAILABLE', 'MANUAL_REVIEW', 'FAILED');

-- CreateEnum
CREATE TYPE "RoutingMethod" AS ENUM ('POINT_IN_POLYGON', 'MANUAL_ADMIN_ASSIGNMENT');

-- CreateEnum
CREATE TYPE "LocationSource" AS ENUM ('DEVICE_GPS', 'MANUAL_MAP_SELECTION');

-- AlterTable
ALTER TABLE "Municipality" ADD COLUMN     "boundarySource" TEXT,
ADD COLUMN     "boundaryVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "boundaryVersion" TEXT,
ADD COLUMN     "code" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "state" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Officer" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "isAvailable" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "lastAssignedAt" TIMESTAMP(3),
ADD COLUMN     "onLeave" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "suspended" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "wardId" TEXT;

-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN     "aiClaimedAt" TIMESTAMP(3),
ADD COLUMN     "assignedAt" TIMESTAMP(3),
ADD COLUMN     "boundaryVersion" TEXT,
ADD COLUMN     "locationAccuracyMeters" DOUBLE PRECISION,
ADD COLUMN     "locationCapturedAt" TIMESTAMP(3),
ADD COLUMN     "locationConfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "locationSource" "LocationSource",
ADD COLUMN     "routingMethod" "RoutingMethod",
ADD COLUMN     "routingReason" TEXT,
ADD COLUMN     "routingRevision" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "routingStatus" "RoutingStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "wardBoundaryVersion" TEXT,
ADD COLUMN     "wardId" TEXT;

-- CreateTable
CREATE TABLE "Ward" (
    "id" TEXT NOT NULL,
    "wardNumber" TEXT NOT NULL,
    "wardName" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "boundaryData" JSONB,
    "boundarySource" TEXT,
    "boundaryVersion" TEXT,
    "boundaryVerified" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Ward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplaintAssignmentHistory" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "previousMunicipalityId" TEXT,
    "newMunicipalityId" TEXT,
    "previousOfficerId" TEXT,
    "newOfficerId" TEXT,
    "previousWardId" TEXT,
    "newWardId" TEXT,
    "method" "RoutingMethod" NOT NULL,
    "reason" TEXT NOT NULL,
    "changedBy" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revision" INTEGER NOT NULL,

    CONSTRAINT "ComplaintAssignmentHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Ward_municipalityId_wardNumber_key" ON "Ward"("municipalityId", "wardNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ComplaintAssignmentHistory_complaintId_revision_key" ON "ComplaintAssignmentHistory"("complaintId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "Municipality_code_key" ON "Municipality"("code");

-- CreateIndex
CREATE INDEX "Officer_municipalityId_wardId_idx" ON "Officer"("municipalityId", "wardId");

-- CreateIndex
CREATE INDEX "Complaint_assignedOfficerId_status_idx" ON "Complaint"("assignedOfficerId", "status");

-- CreateIndex
CREATE INDEX "Complaint_routingStatus_createdAt_idx" ON "Complaint"("routingStatus", "createdAt");

-- AddForeignKey
ALTER TABLE "Ward" ADD CONSTRAINT "Ward_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Officer" ADD CONSTRAINT "Officer_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintAssignmentHistory" ADD CONSTRAINT "ComplaintAssignmentHistory_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Ward" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ComplaintAssignmentHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Complaint" ADD CONSTRAINT confirmed_point CHECK (
  NOT "locationConfirmed" OR ("locationSource" IS NOT NULL AND "locationCapturedAt" IS NOT NULL
  AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
  AND ("locationAccuracyMeters" IS NULL OR "locationAccuracyMeters" >= 0 AND "locationAccuracyMeters" < 'Infinity'::float8))
);

-- Plain PostgreSQL development instances can run the same migration without PostGIS.
DO $setup$
DECLARE
  ns text;
  t text;
BEGIN
  IF EXISTS (SELECT FROM pg_available_extensions WHERE name='postgis' AND installed_version IS NULL)
     AND current_user = 'postgres' THEN
    CREATE SCHEMA IF NOT EXISTS extensions;
    CREATE EXTENSION postgis WITH SCHEMA extensions;
  END IF;
  SELECT extnamespace::regnamespace::text INTO ns FROM pg_extension WHERE extname='postgis';
  IF ns IS NOT NULL THEN
    PERFORM set_config('search_path', 'pg_catalog,' || ns || ',public', true);
  END IF;
  FOREACH t IN ARRAY ARRAY['Municipality','Ward'] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT verified_source CHECK (
      NOT "boundaryVerified" OR ("boundaryData" IS NOT NULL AND "boundarySource" IS NOT NULL AND "boundaryVersion" IS NOT NULL))',t);
    IF ns IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN shape geometry(Geometry,4326)
        GENERATED ALWAYS AS (CASE WHEN "boundaryVerified" THEN ST_SetSRID(ST_GeomFromGeoJSON("boundaryData"::text),4326) END) STORED,
        ADD CONSTRAINT valid_shape CHECK (NOT "boundaryVerified" OR
        (shape IS NOT NULL AND GeometryType(shape) IN (''POLYGON'',''MULTIPOLYGON'')
         AND NOT ST_IsEmpty(shape) AND ST_IsValid(shape)
         AND ST_CoveredBy(shape,ST_MakeEnvelope(-180,-90,180,90,4326))))',t);
      EXECUTE format('CREATE INDEX %I ON public.%I USING gist(shape)', t || '_shape_gist', t);
    END IF;
  END LOOP;
END $setup$;
COMMIT;
