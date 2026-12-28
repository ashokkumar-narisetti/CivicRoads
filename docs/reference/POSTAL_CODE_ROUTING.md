# CivicRoads postal routing

## Scope

An Indian postal PIN represents an academic service area. It does not establish legal municipal jurisdiction. Locality and village labels are informational. Two villages sharing a PIN route to the same configured demonstration municipality. Each demonstration municipality can own several PINs. There is no nearest-municipality rule or cross-strategy fallback.

## Routing path

1. The citizen confirms the final road point. The optional service-area preview uses the backend only on confirmation. The report form sends no routing decisions. The citizen can submit before preview returns.
2. The complaint, SUBMITTED history and a routing job commit together. The PostgreSQL trigger snapshots the current RoutingConfig version for each new confirmed, pending and unassigned report. No pre-existing complaint is queued by migration. A repeated submission uses the existing submission hash.
3. The API starts inference and dispatch independently. It retains the previous bounded AI result contract for the receipt. PIN geocoding runs outside the request's critical path. The same process runs a two-second PostgreSQL polling worker with a conditional claim, SKIP LOCKED and a 45-second expiring lease. The durable job can be recovered after a process exit. The API must remain running to drain the queue.
4. BOUNDARY_BASED uses the existing verified operational PostGIS decision or the existing small-installation fallback. PIN_CODE_BASED requires an academic server. An invalid location, non-Indian response, missing structured PIN, inactive municipality or unregistered PIN enters review without guessing a destination. Accuracy over 100 metres triggers review. The 100 m limit is an academic implementation choice. Unknown accuracy is accepted for a confirmed point.
5. The worker reads the active mapping after geocoding, inside the ownership transaction. The existing selection service chooses an active, available, non-suspended officer who is not on leave. Postal routing has no ward, so only municipality-wide officers qualify. The shared tie breakers are active workload, oldest assignment with never-assigned first, then officer ID. A municipality with no candidate retains its jurisdiction and enters officer review.
6. The complaint lock, lease check, assignment revision, history, last-assigned time, postal decision and assignment notification commit together for successful PIN routing. Existing reminder keys prevent duplicate assignment notifications. The tracking page exposes the assigned municipality and a public status. Administrative diagnostics remain private.

## Failures and recovery

The worker makes at most four provider attempts per cycle. Temporary errors include TIMEOUT, RATE_LIMITED, UNAVAILABLE, BUSY and INVALID_RESPONSE. Backoff starts at 2, 4 and 8 seconds plus up to 499 ms jitter. Retry-After and provider cooldown can extend the delay. The next poll may add latency. A dead worker loses its lease. Repeated expired claims end in EXHAUSTED. Provider failure does not discard a report or change its AI result.

MISSING_PIN, INVALID_PIN, UNSUPPORTED_COUNTRY, LOCATION_UNCERTAIN, UNREGISTERED, INACTIVE_MUNICIPALITY and CONFIGURATION need administrator review. The existing NO_OFFICER_AVAILABLE outcome needs an eligible officer. Use [the review queue](JURISDICTION_MANAGEMENT.md) after correcting the cause. Retries retain the original strategy and recheck current mappings. A manual decision closes the pending work. Completed, rejected and already assigned reports are excluded from retry. Configuration history, postal version history and attempt records preserve earlier decisions.

Existing AI processing keeps its independent claim, error state and identical-submission retry. The new worker retries jurisdiction resolution only. It never resubmits a photo to the AI service.

## Returning to operational coverage

Obtain licensed municipal and ward releases, independently verify their legal coverage and activate them through [Boundary management](BOUNDARY_MANAGEMENT.md). Verify service-area samples using the boundary simulator. Review outstanding postal jobs and switch to BOUNDARY_BASED with a reason before operating a production server. New submissions use the new strategy. Pending academic work on a non-academic server enters review. Never promote a postal mapping or an academic polygon to official coverage automatically.

## Phase 8B delivery record

CivicRoads can route future complaints through a configured demonstration PIN owner or its existing verified geographical resolver. Both use the same officer selection and responsibility history. No application dependencies were added. The implementation uses the existing Prisma, Express, Axios, Zod, React, Leaflet, PostgreSQL and PostGIS stack. No new queue service is required.

| Feature | Classification | Evidence |
| --- | --- | --- |
| Mapping registration, edit, activation, deactivation, history and atomic transfer | COMPLETED AND TESTED | API integration and Edge, including competing writes and historical ownership |
| Configuration, production lock and preservation of Phase 8A | COMPLETED AND TESTED | Edge switched modes, then a fresh PostGIS complaint routed independently. Production flag blocked PIN activation with 403. |
| Confirmed location, provider normalization, caching and throttling | COMPLETED AND TESTED | Controlled HTTP service with simulated GPS. A separate public campus lookup returned 501401. |
| Durable routing, retry, selection, notifications and citizen tracking | COMPLETED AND TESTED | Integration tests and Edge with CPU inference. Recovery test expired an abandoned lease. |
| Review, explicit selective retry and manual assignment | COMPLETED AND TESTED | Edge queue and API tests. Existing complaint ownership remained intact. |
| Direct PIN simulation and boundary simulation | COMPLETED AND TESTED | Edge and isolated database tests |
| Map-based postal simulation on physical devices and alternate providers | IMPLEMENTED BUT UNVERIFIED | No field test or alternate vendor verification |
| Mapping JSON export, all UI filter combinations and production-scale performance | IMPLEMENTED BUT UNVERIFIED | Page-scoped export and local timing evidence only |
| Hosted integration | SCHEMA VERIFIED | [Phase 8B.1 verification](../deployment/SUPABASE_SYNC_8B1.md) confirms 0011 through 0013. The operational project remains in boundary mode. |

### File inventory

Created for this phase

- backend/src/routes/postal.routes.ts
- backend/src/services/geocoder.ts, postal.service.ts and routing-worker.ts
- backend/tests/postal.test.ts and postal.browser.cjs
- packages/shared/src/schemas/postal.ts
- packages/database/prisma/migrations/0013_postal/migration.sql
- frontend/src/pages/admin/Postal.tsx
- POSTAL_CODE_ROUTING.md, REVERSE_GEOCODING.md, JURISDICTION_MANAGEMENT.md and PERFORMANCE.md
- performance/phase8b-bundle.json and the mapping, review, settings and simulator PNGs under performance/phase8b-*

Modified for integration

- backend/.env.example, backend/package.json, backend/src/index.ts and backend/tests/boundaries.browser.cjs
- backend/src/controllers/complaint.controller.ts, backend/src/routes/admin.routes.ts and citizen.routes.ts
- backend/src/services/assignment.service.ts and complaint.service.ts
- packages/database/prisma/schema.prisma, packages/shared/src/index.ts and packages/shared/src/schemas/boundary.ts
- frontend/src/App.tsx, frontend/src/components/admin/AdminLayout.tsx and frontend/src/pages/citizen/ReportDefectPage.tsx
- frontend/src/pages/admin/Officers.tsx, Complaints.tsx, Settings.tsx, Boundaries.tsx and CoverageMap.tsx
- README.md, ADMIN_PORTAL.md, API_DOCUMENTATION.md, BOUNDARY_MANAGEMENT.md, DATABASE_SCHEMA.md, DEVELOPMENT_ROADMAP.md, GEOGRAPHIC_ROUTING.md, MUNICIPALITY_MANAGEMENT.md, PROJECT_STATUS.md, ROUTING_SIMULATOR.md, SECURITY.md and TESTING_REPORT.md

See [API contracts](API_DOCUMENTATION.md#phase-8b-postal-routing), [independent setup](JURISDICTION_MANAGEMENT.md), [performance](../testing/PERFORMANCE.md), [provider verification](REVERSE_GEOCODING.md) and [test procedures and screenshots](TESTING_REPORT.md#phase-8b-postal-routing).

### Readiness

The isolated implementation is ready for further evaluation. A live demonstration still requires a separate environment, operator-selected provider configuration, authorized municipal coverage and staff, and physical GPS verification. No permanent demonstration accounts, real demonstration mappings, model changes, deployment or Git publication were made. Phase 8C has not started.

## Local academic verification, 27 December 2026

The [district inventory](../../demo/district.json) records 180 entries and 28 supported locality matches across 14 PINs. 152 remain in review. The [district list](https://medchal-malkajgiri.telangana.gov.in/village-panchayats/) and [mandals](https://medchal-malkajgiri.telangana.gov.in/revenue-mandals/) describe revenue geography. The [India Post snapshot](https://www.indiapost.gov.in/sites/PostalCircles/Telangana/Lists/PostOffices/TL_Pincode_12Nov2020.pdf) provides dated postal office data. The [campus address](https://cmrtc.ac.in/contact/) supports the 501401 example. The official dynamic locator and the OGD directory were examined without bulk geocoding. The local provider uses the existing rate gate, cache and explicit confirmation. A conflicting or missing district goes to review. Operational mode remains independent.
