# Phase 8B.1 database synchronization

27 December 2026, CivicRoads development environment

## Result

Prisma applied only 0011_complaint_page, 0012_boundaries and 0013_postal to the existing Supabase project. All 13 migrations are finished with matching SQL checksums. The final Prisma diff is empty. The database is in BOUNDARY_BASED mode with no active coverage, no postal mappings, no queued jobs and no officers. Registration remains available. Automatic assignment cannot succeed until an authorized jurisdiction and eligible staff exist.

## Preflight and recovery

The repository and effective API connection settings agreed on the project identity, database and pooler. Deployment used the TLS session endpoint. PostgreSQL 17.12 and PostGIS 3.3.7 in extensions passed spatial function and volatility checks. The existing ten migration checksums, Prisma model at 0010, columns, constraints, indexes, triggers, tables, RLS flags and policies matched an isolated replay. No unexpected tables, sequences, views, custom public functions or schema drift were found. A separate local PostgreSQL 17.12 with PostGIS 3.7.0 also successfully replayed the three changes.

A transactionally consistent, read-only repeatable-read snapshot of all 23 original public tables was compressed and protected by Windows DPAPI CurrentUser before deployment. It includes the original SQL for 0001 through 0010, Prisma history table DDL, stored column names, original data, counts, catalog and planned migration fingerprints. The archive is outside Git at `%LOCALAPPDATA%\CivicRoads\Recovery\phase8b1-before-0011.dpapi`. Capture time was 2026-12-27 05:54:50 UTC. Keep the original Windows profile and its DPAPI keys available. The file alone cannot be recovered under a different account. This is a CivicRoads logical backup scoped to the public schema. It excludes provider-managed schemas, infrastructure roles, object storage and Cloudinary binaries. Those systems were outside the changes.

The archive was reopened, decrypted, decompressed and restored into isolated in-memory PostgreSQL using PGlite. Every original table matched by digest of canonical ordered JSONB rows. Both spatial source tables were empty. Generated geometry and spatial indexes were checked separately in the native PostGIS replay. No plaintext dump was written. No live restore was performed.

### Recovery notes

1. Preserve the encrypted original. Obtain separate authorization before any restore. Use a clean isolated environment and the same Windows user profile. Never restore over an active project. Do not print decrypted content.
2. The verification helper retained in the ignored local workspace is `.cache/sync81/recovery.cjs`. Its no-argument path verifies the archive in memory. The portable format is DPAPI CurrentUser with null optional entropy, then gzip, then UTF-8 JSON. The helper is disposable, the archive is self-contained.
3. On a clean compatible PostgreSQL 17 instance, make PostGIS available in extensions. Recreate the metadata table from the archived meta field and execute the ordered sqls entries. The archived catalog provides a cross-check. Restore non-generated columns from the data object using parameterized jsonb_populate_recordset and the column lists in tables. The live snapshot had rows only in the Prisma ledger, Admin, Complaint, ComplaintStatusLog, AuthEvent, AuthSession and RefreshToken. Load parents before children.
4. Compare all counts and canonical row hashes with the archive. Verify schema, grants, role separation, spatial indexes and private access before any cutover. Reconcile newer writes separately. Never reuse archived authentication sessions for testing.

## Execution and data integrity

The API watcher was paused for the migration. The approved list, backup identity, live snapshot, checksums, owner privileges and lock activity were checked immediately before prisma migrate deploy. No competing write locks were observed. Deployment took 17.332 seconds including CLI startup and connection time. Lock duration was not measured. The development API remained paused for isolated browser testing until it was restarted.

- 0011 created an index on complaint createdAt descending and id ascending. Index creation can block concurrent writes. The complaint relation including indexes was 160 kB.
- 0012 created boundary version structures and nullable assignment history fields. It can take exclusive DDL locks and populate verified legacy geometries and matching current revisions. There were no municipalities, wards or historical assignments to backfill.
- 0013 added the PIN routing enum value, versions, work queue, cache, decisions and a future-insert trigger. One BOUNDARY_BASED configuration was inserted. No historical reports were enqueued.

| Record or structure | Before | After |
| --- | ---: | ---: |
| Public tables including Prisma ledger | 23 | 29 |
| Applied Prisma migrations | 10 | 13 |
| Indexes | 66 | 87 |
| Constraints | 61 | 85 |
| RLS-enabled application tables | 22 | 28 |
| Complaints | 7 | 7 |
| Complaint status logs | 7 | 7 |
| Administrators | 1 | 1 |
| Officers | 0 | 0 |
| Municipalities | 0 | 0 |
| Wards | 0 | 0 |
| Work orders and work-order events | 0 | 0 |
| Contractors and contractor areas | 0 | 0 |
| Repair evidence | 0 | 0 |
| Notifications and broadcasts | 0 | 0 |
| Assignment history | 0 | 0 |
| Authentication events | 3 | 3 |
| Authentication sessions | 2 | 2 |
| Refresh tokens | 13 | 13 |
| Password resets | 0 | 0 |
| Administrative notes, verifications, inspections and system settings | 0 | 0 |
| BoundaryVersion, PostalVersion, RoutingJob, RoutingAttempt and GeoEntry | absent | 0 each |
| RoutingConfig | absent | 1 |

Every original row fingerprint matched twice after deployment, including the original ten ledger records and all credential and private fields. Checks excluded only the three new ledger entries and the two newly added history columns. No sensitive values or hashes are published. All 28 public application tables have RLS enabled and zero browser policies. Both anon and authenticated lack owner membership, superuser and RLS bypass. The Prisma ledger retains its original separate RLS setting. No invalid indexes, unvalidated constraints or waiting relation locks were found. The active PIN index is valid, partial and unique. Three GiST geometry indexes, live ST_Covers and the enabled queue trigger were verified. The complete public catalog matched the upgraded local replay.

## Application and regression results

The Vite frontend, Express API and standard CPU AI service were restarted on ports 5173, 3000 and 8000. The API health endpoint returned ok. AI reported a loaded model with demonstration settings disabled. Edge opened the citizen form and retrieved an existing status through the restarted API with HTTP 200 and a private-field exclusion check. The administrator and officer login forms rendered. Both protected dashboards rejected unauthenticated requests with 401. No live staff login was attempted because it would write session and audit records. There are no live officers. The running worker showed no errors and the live queue stayed empty. No real complaint or routing job was generated to test the worker.

All 80 backend tests passed without skips in 24.64 seconds. All 16 AI tests passed in 4.43 seconds. Both forced production builds and Prisma validation passed. Headless Microsoft Edge passed the six existing staff, report, transfer, repair, export and notification scenario groups on the isolated upgraded database. The empty mapping, review, settings, boundary and unmatched simulation screens were also exercised there. Synthetic fixtures stayed in isolated test databases. No demo staff or PIN data was added to Supabase.

## Service read measurements

Milliseconds from this machine, five sequential samples per operation, median and range. These are application data-service timings and matching Prisma projections, excluding JWT middleware, login, browser rendering and map tiles. Queries ran against the actual Supabase development connection and a local PostgreSQL/PostGIS replay with test records. Data sizes differ. Boundary reads combine the version page with a viewport. Each series includes its first call. No public geocoder was contacted.

| Operation | Supabase median | Supabase range | Local median | Prisma operations |
| --- | ---: | ---: | ---: | ---: |
| Dashboard summary and directory counts | 474 | 306-2915 | 7 | 2 |
| Paginated complaints and count | 356 | 245-874 | 5 | 2 |
| Municipality directory | 308 | 306-772 | 2 | 1 |
| Boundary history and viewport | 2047 | 1942-2891 | 4 | 4 |
| Postal mappings | 349 | 246-638 | 2 | 1 |
| Boundary simulation | 2351 | 2041-3071 | 5 | 4 |
| Routing overview | 1107 | 922-3376 | 11 | 7 |
| Review queue | 326 | 244-582 | 3 | 1 |

Two new remote connections took 3428 and 3041 ms including the first SELECT, compared with 55 and 65 ms locally. The live tracking API logged 1023 ms in a single browser check. No pool exhaustion or query timeout was observed. The spatial reads use a read-only transaction, extension and search-path setup and several sequential round trips. That overhead is visible even without polygons. The overview issues seven operations. These are candidates for consolidation in a separate optimization pass. No evidence justified a routing algorithm change. The browser requested the municipality directory again when moving from postal management to the editor. The views are separate and no duplicate same-view provider requests were observed. The idle worker checks the queue every two seconds, which adds background traffic to the hosted database. No Phase 7A optimizations were removed.

## Demonstration plan and readiness

Use a separate Supabase project for a smartphone presentation that needs remote connectivity. Keep the existing project operational. Use separate credentials, JWT secrets, image namespaces and an explicitly academic backend with an approved geocoder. Apply reviewed migrations only to the intended project. Keep demonstration staff and mappings confined to that environment. A dedicated local PostGIS instance is cheaper and more predictable for rehearsal. A physical phone needs a trusted HTTPS origin, reachable API, permitted camera and GPS access and a preflight connectivity check. Never point a presentation build at the operational database.

The database prerequisite for Phase 8C is met. Separate presentation infrastructure, authorized jurisdiction data, staff, provider readiness and physical phone testing remain outstanding. No project, demonstration data, deployment, model change or later phase was created by this synchronization.
