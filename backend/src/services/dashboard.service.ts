import { Prisma } from '@repo/database';
import type { Request } from 'express';
import { prisma } from './complaint.service';
import { cohort, zone } from './portal.service';
import type { analyse } from './oversight.service';
import { z } from 'zod';

// Build the entire read model from one snapshot. Only group summaries cross the wire.
export async function aggregate(req: Request, raw: unknown, admin: boolean) {
  const { where, f, period } = cohort(req, raw, admin);
  const dates = where.createdAt as { gte?: Date; lt: Date };
  const id = z.string().max(120).optional();
  const { officerId, municipalityId } = z.object({ officerId: id, municipalityId: id }).parse(raw);
  const clauses = [Prisma.sql`c."createdAt"<(${dates.lt}::timestamptz AT TIME ZONE 'UTC')`];
  if (!admin) {
    const city = req.user!.municipalityId;
    if (!city || !req.user?.userId) throw Error('Missing scope');
    clauses.push(
      Prisma.sql`c."assignedOfficerId"=${req.user.userId} AND c."municipalityId"=${city} AND (w.id IS NULL OR w."municipalityId"=${city})`,
    );
    if (req.officerWardId) clauses.push(Prisma.sql`c."wardId"=${req.officerWardId}`);
  } else {
    if (officerId) clauses.push(Prisma.sql`c."assignedOfficerId"=${officerId}`);
    if (municipalityId) clauses.push(Prisma.sql`c."municipalityId"=${municipalityId}`);
  }
  if (dates.gte) clauses.push(Prisma.sql`c."createdAt">=(${dates.gte}::timestamptz AT TIME ZONE 'UTC')`);
  if (f.status) clauses.push(Prisma.sql`c.status=${f.status}::"ComplaintStatus"`);
  if (f.verification)
    clauses.push(Prisma.sql`c."verificationStatus"=${f.verification}::"VerificationStatus"`);
  if (f.wardId) clauses.push(Prisma.sql`c."wardId"=${f.wardId}`);
  if (f.overdue === 'true')
    clauses.push(
      Prisma.sql`w."completedAt" IS NULL AND w."expectedAt"<(${new Date()}::timestamptz AT TIME ZONE 'UTC')`,
    );
  if (f.q)
    clauses.push(
      Prisma.sql`(c.address ILIKE ${'%' + f.q + '%'} OR c."complaintCode" ILIKE ${'%' + f.q + '%'})`,
    );
  const severity = Prisma.sql`COALESCE(c."aiAssessment"->>'overallSeverity',CASE c.severity WHEN 'MEDIUM' THEN 'MODERATE' WHEN 'HIGH' THEN 'SEVERE' ELSE c.severity::text END)`;
  if (f.severity) clauses.push(Prisma.sql`${severity}=${f.severity}`);
  const [result] = await prisma.$queryRaw<{ summary: ReturnType<typeof analyse> }[]>`
 WITH base AS (
 SELECT c."createdAt" submitted,c.status st,c."verificationStatus" ver,c."aiStatus" ai,c."potholeCount" holes,c."modelVersion" model,
 c."aiConfidence" conf,c."inferenceTimeMs" latency,c."processingTimeMs" processing,c.latitude lat,c.longitude lng,
 c."assignedOfficerId" IS NULL unassigned,coalesce(${severity},'Unassessed') severity,
 lower(trim(coalesce(nullif(c.address,''),c.latitude||', '||c.longitude))) location,
 coalesce(m.name||' / '||coalesce(m.code,m.id),'Unassigned') city,coalesce(a."wardName",'No ward') ward,
 o.name||' / '||coalesce(o."employeeId",o.id) officer,k.name||' / '||coalesce(k."vendorId",k.id) contractor,
 w."assignedAt" assigned,coalesce(w."completedAt",l."changedAt") done,w."actualCost" actual,
 w."completedAt" IS NULL AND w."expectedAt"<(${new Date()}::timestamptz AT TIME ZONE 'UTC') overdue,
 coalesce((c."aiRepairCost"->>'isDemonstration')::boolean,false) demo,
 coalesce((c."aiRepairCost"->>'minimum')::numeric,c."estimatedCost") lo,
 coalesce((c."aiRepairCost"->>'maximum')::numeric,c."estimatedCost") hi,
 v.cost,v."costConfirmed" confirmed,v."potholeCount">c."potholeCount" missed
 FROM "Complaint" c LEFT JOIN "Municipality" m ON m.id=c."municipalityId"
 LEFT JOIN "Ward" a ON a.id=c."wardId" LEFT JOIN "Officer" o ON o.id=c."assignedOfficerId"
 LEFT JOIN "WorkOrder" w ON w."complaintId"=c.id LEFT JOIN "Contractor" k ON k.id=w."contractorId"
 LEFT JOIN LATERAL (SELECT cost,"costConfirmed","potholeCount" FROM "ComplaintVerification" WHERE "complaintId"=c.id ORDER BY "createdAt" DESC LIMIT 1) v ON true
 LEFT JOIN LATERAL (SELECT "changedAt" FROM "ComplaintStatusLog" WHERE "complaintId"=c.id AND "newStatus"='COMPLETED' ORDER BY "changedAt" DESC LIMIT 1) l ON w."completedAt" IS NULL AND c.status='COMPLETED'
 WHERE ${Prisma.join(clauses, ' AND ')}
 ), r AS MATERIALIZED (
 SELECT *,to_char(submitted AT TIME ZONE 'UTC' AT TIME ZONE ${zone},'YYYY-MM-DD') report_day,
 to_char(done AT TIME ZONE 'UTC' AT TIME ZONE ${zone},'YYYY-MM') finish FROM base
 ), totals AS (
 SELECT jsonb_build_object('total',count(*),'submitted',count(*) filter(where st='SUBMITTED'),'review',count(*) filter(where st='UNDER_REVIEW'),
 'assigned',count(*) filter(where st='ASSIGNED'),'progress',count(*) filter(where st='IN_PROGRESS'),'completed',count(*) filter(where st='COMPLETED'),
 'rejected',count(*) filter(where st='REJECTED'),'pending',count(*) filter(where st not in ('COMPLETED','REJECTED')),
 'verification',count(*) filter(where st not in ('COMPLETED','REJECTED') and ver in ('PENDING','FIELD_INSPECTION_REQUIRED')),
 'severe',count(*) filter(where severity in ('SEVERE','CRITICAL')),'overdue',count(*) filter(where overdue),
 'orders',count(assigned),'ordersDone',count(assigned) filter(where st='COMPLETED' and done is not null),
 'openOrders',count(assigned) filter(where done is null),'unassigned',count(*) filter(where unassigned),
 'resolution',coalesce(round(100.0*count(*) filter(where st='COMPLETED')/nullif(count(*),0),1),0),
 'hours',round(avg(extract(epoch from done-submitted)/3600) filter(where st='COMPLETED' and done>=submitted),1),
 'repairHours',round(avg(extract(epoch from done-assigned)/3600),2),
 'low',sum(lo) filter(where not demo),'high',sum(hi) filter(where not demo),'demoCount',count(*) filter(where demo),
 'verified',sum(cost),'verifiedMin',sum(coalesce(cost,case when confirmed and not demo then lo end)),
 'verifiedMax',sum(coalesce(cost,case when confirmed and not demo then hi end)),
 'actual',sum(actual),'actualMinusVerified',sum(actual-cost),
 'ai',jsonb_build_object('processed',count(*) filter(where ai in ('COMPLETED','FAILED')),'successful',count(*) filter(where ai='COMPLETED'),
 'failed',count(*) filter(where ai='FAILED'),'pending',count(*) filter(where ai in ('PENDING','PROCESSING')),
 'potholes',coalesce(sum(holes) filter(where ai='COMPLETED'),0),
 'meanConfidence',round((avg(conf) filter(where ai='COMPLETED'))::numeric,2),
 'inferenceMs',round((avg(latency) filter(where ai='COMPLETED'))::numeric,2),
 'processingMs',round((avg(processing) filter(where ai='COMPLETED'))::numeric,2),
 'zero',count(*) filter(where ai='COMPLETED' and holes=0),'multiple',count(*) filter(where ai='COMPLETED' and holes>1),
 'confirmed',count(*) filter(where ver='CONFIRMED'),'modified',count(*) filter(where ver='MODIFIED'),
 'falsePositiveReports',count(*) filter(where ver='INCORRECT_DETECTION'),'possibleMisses',count(*) filter(where ver='MODIFIED' and missed),
 'models',string_agg(distinct model,', ') filter(where ai='COMPLETED'))) obj FROM r
 ), groups AS (
 SELECT kind,name,count(*) total,count(*) filter(where st='COMPLETED') completed,count(*) filter(where st not in ('COMPLETED','REJECTED')) open,
 sum(actual) actual,count(*) filter(where overdue) overdue,round(100.0*count(*) filter(where st='COMPLETED')/count(*),1) resolution,
 coalesce(sum(holes),0) detections,round(avg(conf)::numeric,2) confidence,round(avg(latency)::numeric,2) latency,
 count(*) filter(where ai='FAILED') failed,count(*) filter(where unassigned) unassigned,min(lat) latitude,min(lng) longitude
 FROM r CROSS JOIN LATERAL (VALUES ('statuses',st::text),('severities',severity),('daily',report_day),('hotspots',location),
 ('wards',CASE WHEN ${admin} THEN city||' / '||ward ELSE ward END) ${
   admin
     ? Prisma.sql`,('cities',city),('officers',officer),('contractors',contractor),('outcomes',ver::text),('trends',report_day),
 ('points',round(lat::numeric,3)||', '||round(lng::numeric,3))`
     : Prisma.empty
 }) x(kind,name)
 WHERE name IS NOT NULL GROUP BY kind,name
 ), series AS (
 SELECT kind,jsonb_agg(case when kind in ('statuses','severities','daily','hotspots') OR (kind='wards' AND NOT ${admin}) then jsonb_build_object('name',name,'value',total) else to_jsonb(g)-'kind' end ORDER BY case when kind in ('daily','trends') then name end,total desc,name) items
 FROM (select *,row_number() over(partition by kind order by total desc,name) rn from groups) g
 WHERE kind!='hotspots' OR (total>1 AND rn<=10) GROUP BY kind
 ), months AS (
 SELECT name,sum(submitted) submitted,sum(resolved) resolved,sum(estimated) estimated,sum(verified) verified,sum(actual) actual FROM (
 SELECT left(report_day,7) name,count(*) submitted,0 resolved,sum(hi) filter(where not demo) estimated,sum(cost) verified,null::numeric actual FROM r GROUP BY 1
 UNION ALL SELECT finish,0,count(*),null,null,sum(actual) FROM r WHERE finish IS NOT NULL GROUP BY finish
 ) t GROUP BY name
 )
 SELECT obj || '{"statuses":[],"severities":[],"daily":[],"hotspots":[],"wards":[],"cities":[],"officers":[],"contractors":[],"outcomes":[],"trends":[],"points":[]}'::jsonb
 || coalesce((select jsonb_object_agg(kind,items) from series),'{}') || jsonb_build_object('months',coalesce((select jsonb_agg(to_jsonb(months) order by name) from months),'[]')) summary FROM totals`;
  return { summary: result.summary, period };
}
