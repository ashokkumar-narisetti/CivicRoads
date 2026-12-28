-- Global newest-first queue with a deterministic tie-breaker.
CREATE INDEX "Complaint_createdAt_id_idx" ON "Complaint" ("createdAt" DESC, "id");
