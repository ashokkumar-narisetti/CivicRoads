-- Preserve earlier detections, legacy estimates and all officer data.
ALTER TABLE "Complaint"
  ADD COLUMN "aiAssessment" JSONB,
  ADD COLUMN "aiRepairCost" JSONB;
