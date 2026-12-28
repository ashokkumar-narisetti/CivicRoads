BEGIN;
-- CreateEnum
CREATE TYPE "BoundaryStatus" AS ENUM ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "BoundarySource" AS ENUM ('DEMO', 'ADMIN_DEFINED', 'OFFICIAL');

-- CreateTable
CREATE TABLE "BoundaryVersion" (
    "id" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "wardId" TEXT,
    "version" INTEGER NOT NULL,
    "category" "BoundarySource" NOT NULL,
    "status" "BoundaryStatus" NOT NULL DEFAULT 'DRAFT',
    "geometry" JSONB NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "documentDate" DATE,
    "reason" TEXT NOT NULL,
    "verificationRemarks" TEXT,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "verifiedBy" TEXT,
    "activatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "legacyVersion" TEXT,
    "basedOnId" TEXT,

    CONSTRAINT "BoundaryVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex

ALTER TABLE "BoundaryVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BoundaryVersion" ADD CONSTRAINT boundary_version_positive CHECK ("version">0);
CREATE UNIQUE INDEX boundary_number ON "BoundaryVersion" ("municipalityId",coalesce("wardId",''),version);
CREATE UNIQUE INDEX boundary_active ON "BoundaryVersion" ("municipalityId",coalesce("wardId",''),(category='DEMO')) WHERE status='ACTIVE';

-- Plain PostgreSQL can continue running Phase 4 fallback routes. Management needs PostGIS.
DO $setup$
DECLARE ns text;
BEGIN
  SELECT extnamespace::regnamespace::text INTO ns FROM pg_extension WHERE extname='postgis';
  IF ns IS NOT NULL THEN
    PERFORM set_config('search_path','pg_catalog,'||ns||',public',true);
    ALTER TABLE public."BoundaryVersion" ADD COLUMN shape geometry(Geometry,4326)
      GENERATED ALWAYS AS (ST_SetSRID(ST_GeomFromGeoJSON("geometry"::text),4326)) STORED,
      ADD CONSTRAINT boundary_valid CHECK (shape IS NOT NULL AND NOT ST_IsEmpty(shape)
      AND ST_IsValid(shape) AND GeometryType(shape) IN ('POLYGON','MULTIPOLYGON'));
    CREATE INDEX "BoundaryVersion_shape_gist" ON public."BoundaryVersion" USING GIST (shape);
  END IF;
END $setup$;

-- CreateIndex
CREATE INDEX "BoundaryVersion_municipalityId_wardId_version_idx" ON "BoundaryVersion"("municipalityId", "wardId", "version");

-- CreateIndex
CREATE INDEX "BoundaryVersion_status_createdAt_idx" ON "BoundaryVersion"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "BoundaryVersion" ADD CONSTRAINT "BoundaryVersion_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryVersion" ADD CONSTRAINT "BoundaryVersion_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryVersion" ADD CONSTRAINT "BoundaryVersion_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryVersion" ADD CONSTRAINT "BoundaryVersion_updatedBy_fkey" FOREIGN KEY ("updatedBy") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryVersion" ADD CONSTRAINT "BoundaryVersion_verifiedBy_fkey" FOREIGN KEY ("verifiedBy") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryVersion" ADD CONSTRAINT "BoundaryVersion_activatedBy_fkey" FOREIGN KEY ("activatedBy") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoundaryVersion" ADD CONSTRAINT "BoundaryVersion_basedOnId_fkey" FOREIGN KEY ("basedOnId") REFERENCES "BoundaryVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Snapshot existing routing identifiers without asserting official provenance.
INSERT INTO "BoundaryVersion"(id,"municipalityId","wardId",version,status,category,geometry,description,reason,"updatedAt","legacyVersion")
 SELECT 'legacy-m-'||id,id,NULL,1,'ACTIVE'::"BoundaryStatus",'ADMIN_DEFINED'::"BoundarySource","boundaryData","boundarySource",'Preserved Phase 4 coverage',CURRENT_TIMESTAMP,"boundaryVersion" FROM "Municipality" WHERE "boundaryVerified"
 UNION ALL
 SELECT 'legacy-w-'||id,"municipalityId",id,1,'ACTIVE'::"BoundaryStatus",'ADMIN_DEFINED'::"BoundarySource","boundaryData","boundarySource",'Preserved Phase 4 coverage',CURRENT_TIMESTAMP,"boundaryVersion" FROM "Ward" WHERE "boundaryVerified";
ALTER TABLE "ComplaintAssignmentHistory" ADD COLUMN "boundaryVersion" TEXT, ADD COLUMN "wardBoundaryVersion" TEXT;
UPDATE "ComplaintAssignmentHistory" h SET "boundaryVersion"=c."boundaryVersion","wardBoundaryVersion"=c."wardBoundaryVersion" FROM "Complaint" c WHERE h."complaintId"=c.id AND h.revision=c."routingRevision";
COMMIT;
