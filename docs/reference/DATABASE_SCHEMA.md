# PostgreSQL and Prisma

The Prisma schema is in packages/database/prisma. DATABASE_URL is the application connection. DIRECT_URL is the session connection for migrations. With Supabase use the actual project connection strings, URL-encode the password once and keep credentials in the ignored root .env. The backend enables Prisma transaction pooling on Supabase port 6543.

## Migration history

1. 0001_baseline creates Municipality, Officer, Admin, Complaint and ComplaintStatusLog with optional village and municipality references.
2. 0002_citizen adds address, unique nullable Cloudinary imagePublicId and submissionHash, internal remarks and a complaint/time index. Estimated INR cost becomes decimal(14,2). Check range and rounding on existing float data first.
3. 0003_private_tables enables row-level security on all five tables. The API uses a server-side owner connection. No public browser policies are granted.

4. 0004_detection adds AIStatus and detection metadata. aiStatus defaults to PENDING for existing and new rows. aiSource and modelVersion identify the detector. potholeDetected, potholeCount, imageWidth, imageHeight, inferenceTimeMs, processingTimeMs and aiProcessedAt describe the result. boundingBoxes is a JSONB array of validated detection objects. aiConfidence is their arithmetic mean and stays null when empty. aiFailureReason stores a short internal failure category. AI state changes never change complaint status.

5. 0005_assessment adds nullable aiAssessment and aiRepairCost JSONB snapshots on Complaint. The existing boundingBoxes stores each validated detection, experimental severity, explanation and individual cost bounds. The existing potholeCount and aiConfidence remain authoritative for count and mean detection confidence. See [API fields](API_DOCUMENTATION.md) for snapshot contents.

6. 0006_private_legacy_contact relaxes the old mobile column constraint without rewriting or deleting any row. Prisma maps the nullable column to an ignored legacyContact field, excluded from Prisma Client. New complaints leave it null. Existing values remain accessible to privileged database operators. The name remains stored but is excluded from tracking, officer detail, dashboard and status update responses.

7. 0007_routing adds Ward, ComplaintAssignmentHistory, location metadata, aiClaimedAt, routing status, method, reason, revision, timestamps and boundary versions. Each municipality has many wards. Officers may have a ward scope. A complaint has optional municipality and ward references and one optional municipal officer. History stores previous and new IDs as snapshots, method, reason, actor, timestamp and a unique complaint/revision pair. These tables have RLS enabled. Indexes cover assigned workload, officer scope, routing queue and spatial lookup.

8. 0008_auth extends Admin and Officer, adds StaffRole, AuthSession, RefreshToken, PasswordReset and AuthEvent. Four new tables have row-level security enabled. Existing geographical and complaint columns are unchanged.

9. 0009_officer adds workflowRevision and verificationStatus on Complaint. ComplaintStatusLog gains publicMessage and rejectionReason. Seven new RLS-protected tables preserve workflow data. No changes to earlier migrations or historical predictions.

For an **empty** schema run `npx prisma migrate deploy --schema packages/database/prisma/schema.prisma` from the root. For an existing project first inspect tables, constraints, RLS policies, data and _prisma_migrations. Back up before changes. Reconcile differences including formerly required village and municipality fields before marking any matching baseline applied. Do not run reset, seed or db push against existing data.

Complaint.status uses SUBMITTED, UNDER_REVIEW, ASSIGNED, IN_PROGRESS, COMPLETED and REJECTED. Reports start unassigned. Each new CR tracking ID contains eight random decimal digits, including possible leading zeros. The existing unique index enforces uniqueness. Only ID collisions trigger regeneration. Older alphanumeric CR and RD codes remain unchanged. Initial history and the report commit together. A unique SHA-256 digest of name, coordinates, description, address and re-encoded image makes exact retries return the original code. Identical submissions remain deduplicated indefinitely.

Officer updates require remarks. Status logs store old and new statuses, actor and timestamp. The current assigned municipal officer and jurisdiction are checked on each protected officer request.

## Supabase verification

Both configured poolers connected. Express sets transaction pooling mode, requires TLS and uses the public Supabase CA at packages/database/prisma/supabase-ca.crt for port 6543. For Prisma CLI on Supabase use the session endpoint on port 5432 with sslmode=require and sslcert pointing to the absolute CA path in the connection options. During verification these were set in process memory. The saved .env was unchanged.

The original five tables matched 0001 exactly. Migration history was empty and Complaint had zero rows. Recorded 0001 as applied and deployed 0002 through 0004. A pooled session retained the advisory lock after Prisma exited. After checking lock activity we disabled Prisma's session lock only for the single migration runs. Do not run concurrent migrations. Final diff was empty and all five application tables had RLS enabled.

The new migration was applied to local PostgreSQL and Supabase. No backfill was performed. The report writes detections and both versioned snapshots together after successful inference. No current rate lookup occurs during tracking. Legacy severity and estimatedCost columns stay separate. LOW stays LOW, MEDIUM displays as MODERATE, HIGH as SEVERE and CRITICAL remains CRITICAL. The read-only assessment never writes officer measurements or verified amounts.

## Spatial migration verification

Supabase applied 0007 with PostGIS 3.3.7 in extensions. Prisma reported no differences. All seven migrations finished and all seven application tables have RLS. The seven existing complaints and their seven private contact values remained intact. No existing point was implicitly confirmed.

The migration enables an available PostGIS extension for the postgres role or uses an already installed extension. PostgreSQL without PostGIS runs the Turf fallback. On a plain test instance the generated shape fields and GiST indexes declared for Supabase are absent by design. Run versioned migrations only. Do not use db push to reconcile this environment. Install PostGIS before migration for spatial environments. See [routing](GEOGRAPHIC_ROUTING.md) for import and verification.

## Authentication data

Admin role is implicit in the Admin table. Officers retain their existing role and scope. Both staff tables gain optional phone, lastLoginAt, passwordChangedAt and creation/update timestamps. Admin gains isActive. Officer gains unique nullable employeeId and designation to preserve older rows. New accounts require these fields. Case-insensitive trimmed email indexes supplement the original unique indexes. Provisioning checks both tables. Officer isActive and suspended control account eligibility. isAvailable and onLeave independently control assignments.

AuthSession identifies one subject by StaffRole and userId with an absolute expiry and nullable revocation time. The API checks the corresponding account on every request. RefreshToken belongs to a session and stores its digest and consumption time. Keeping used digests detects replay. PasswordReset has a separate digest, subject, expiry and consumption time. AuthEvent records safe actor and target references, event type, success and timestamp. There is no implicit staff account creation.

Verified 25 December 2026 on Supabase. Eight migrations finished, all eleven application tables protected, zero Prisma differences, seven complaints preserved, zero staff accounts inserted.

## Municipal workflow relations

ComplaintVerification links complaint and officer, stores a JSONB snapshot of the original output and appends the verified fields, status, observations, remarks and time. FieldInspection stores source measurements with six decimal places, method, rate provenance, fixed charges and separate estimate. Monetary totals use Decimal(14,2). Rates and charges use Decimal(11,2).

Contractor belongs to Municipality and has a unique vendorId. WorkOrder references complaint, municipality, creator and a single field engineer or contractor enforced by a database check. Complaint ID and order code are unique. WorkOrderEvent preserves assignment snapshots and progress. RepairEvidence stores the unique asset publicId, URL, uploader, upload time and publication approval. Notification belongs to an officer and optionally a complaint. Unique officerId and eventKey prevent duplicate reminders. Indexes cover history lookups, work providers, deadlines and inbox queries.

Phase 6 verification found nine finished migrations, eighteen RLS-protected application tables and no Supabase schema drift. All seven existing complaints remained. The single administrator predates 0009. No officers, municipalities or wards were created in Supabase.

## 0010_administration

The additive transaction introduces ContractorArea (additional service links), SystemSetting (one immutable configuration and rate schedule per version), NotificationBroadcast (unique request ID and recipient notifications) and AdministrativeNote (private complaint notes). All four enable RLS. The existing AuthEvent table holds previous and updated values and reasons. Its indexes cover target and event time. The shared audit view is assembled at query time from stored event histories.

Municipality gains contact fields, administrative type and a unique normalized code index. Officer gains joinedAt. Contractor gains contact, registration, address and updatedAt. Notification links to its broadcast. Existing ward uniqueness and geometry are preserved. Ten migrations finished on Supabase, with 22 protected application tables and zero Prisma differences. Counts remained seven reports, one admin and zero municipalities, wards or officers.

## Phase 8A boundary management

Migration 0012_boundaries adds BoundarySource, BoundaryStatus, BoundaryVersion and nullable boundaryVersion and wardBoundaryVersion snapshots on ComplaintAssignmentHistory. Versions store JSONB, generated SRID 4326 geometry with GiST when PostGIS is present, source details, creator, editor, verifier, activator, dates, reason and a self-reference for revisions. AuthEvent records transitions. Expression indexes enforce per-target numbering and one active version per target per environment. RLS is enabled on the new table.

The transaction snapshots verified legacy coverage as ADMIN_DEFINED with original routing identifiers and unknown authors. It backfills assignment versions only where the revision matches the current complaint revision. Earlier assignments remain unchanged. The plain PostgreSQL fallback can still route existing complaints. Management requires spatial columns and PostGIS installed before the routing migrations. Enabling the extension later requires a reviewed spatial backfill.

Local verification used PostgreSQL 17.12 and PostGIS 3.7.0.

## Phase 8B postal routing

Migration 0013_postal extends RoutingMethod with PIN_CODE_BASED and adds RoutingMode. PostalVersion is the India-only academic mapping table. A partial unique index on postalCode for rows with null effectiveTo enforces a single active owner. Closing and opening versions is transactional. Foreign keys retain the municipality, creator, closer and attempt references.

RoutingConfig is append-only through the API. The enqueue_jurisdiction trigger creates RoutingJob with a unique complaint ID and a configuration snapshot in the complaint transaction. RoutingAttempt records the mapping version, provider, normalized outcome, duration, cache state and officer identifier. Complaint status, AI status and routing status remain independent. GeoEntry holds provider-scoped cache values and the shared request lease. Scheduling, expiry and version dates use timestamptz. All five new tables have RLS enabled. The worker uses the trusted existing backend database role. No legacy complaint is modified or queued by migration 0013.

[Phase 8B.1 verification](../deployment/SUPABASE_SYNC_8B1.md) confirms migrations through 0013 on Supabase, an empty Prisma diff and a matching catalog after isolated replay. The API was restarted.

## Local academic verification, 27 December 2026

The persistent local civic_demo database has all thirteen migrations and three spatial indexes. Only the local bootstrap creates academic.directory, a singleton JSONB snapshot of district.json with separate administrative records and an array of postal offices per entry. PostalVersion owns active routes. A unique active mapping allows many localities to share one PIN. The existing application schema and hosted migrations were preserved.
