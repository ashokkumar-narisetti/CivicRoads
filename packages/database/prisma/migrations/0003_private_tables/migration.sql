-- Only the server-side database owner should access these tables.
-- No direct Data API policies for anonymous or authenticated browser clients.
ALTER TABLE "Complaint" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ComplaintStatusLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Admin" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Officer" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Municipality" ENABLE ROW LEVEL SECURITY;
