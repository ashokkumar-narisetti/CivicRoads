# CivicRoads acceptance report

23 December 2026, Windows, Node 20.20.0, Prisma 5.22.0 and Python 3.14.2. CPU PyTorch 2.9.1, torchvision 0.24.1, Ultralytics 8.4.8, FastAPI 0.168.4, Uvicorn 0.29.0, OpenCV 4.13.0, NumPy 2.4.1, Pydantic 2.12.5, python-multipart 0.0.37, Pillow 12.1.0, python-dotenv 1.0.1 and httpx 0.28.1. The virtual environment reused system packages.

## Evidence

- Supabase session and transaction poolers accepted verified TLS. Prisma migrate diff matched the original baseline. Recorded that baseline with migrate resolve, then ran migrate deploy. The pooler retained the session lock and returned P1002 on normal deployment. Single-run retries with the session lock disabled succeeded. Final diff exit 0, four completed migration entries and five application tables with RLS. Prisma Client generation succeeded.
- Edge with a 390 by 844 viewport, simulated GPS and corrected latitude used compiled React, Express, real Cloudinary and Supabase. Phase 1B returned 201 and 200 and stored SUBMITTED history. The separate Phase 2 browser run initially returned 500 before inference. After extending the interactive transaction budget from 5 to 30 seconds the rerun returned 201 in 18.30 s and tracking 200 in 2.69 s. The cause of the first failure was not conclusively identified. The test harness used isolated ports for the rerun.
- The saved 500 by 282 image matched its Cloudinary ID. The row retained SUBMITTED with one initial log, AI COMPLETED, one JSON box, confidence 0.852988, model YOLO11n-c274dcbf5966, inference 93.37 ms, populated processing time and timestamp, null severity and null cost. The browser confirmed completed AI, pending assessment and a current timeline phase. No tracking page overflow was observed. Both successful synthetic submissions and their images remain in development storage.
- npm run dev launched Vite 5173, API 3000 and FastAPI 8000. All three HTTP checks and /docs returned 200. A second Edge lookup on the Vite server confirmed the persisted result.
- npm run build -- --force finished with exit 0 and both tasks successful. Vite warns about the 820 kB main chunk.
- npm test -w @repo/api finished with 4 passed, zero failed or skipped. To include integration cases set DATABASE_URL and TEST_DATABASE_URL to the same isolated, migrated 127.0.0.1 PostgreSQL database and TEST_LIVE_AI=1 with FastAPI running. Tests use synthetic rows and substitute Cloudinary only in this suite. Cases include malformed GPS and images, privacy, unknown codes, throttling, concurrent deduplication, upload and database failure compensation, AI offline, timeout, retry with the same code and zero detections. The invalid URL and timeout cases kept HTTP 201 with FAILED and null predictions. The retry recovered with count 0, false, empty JSON array and null confidence.
- From ai-service run **.venv/Scripts/python.exe -m unittest discover -s tests -v**. Five passed, zero skipped. Cases include missing checkpoint, health, docs, invalid and oversized uploads, three image formats, zero, single and multiple detections, geometry and JPEG dimensions. The test client emitted an httpx deprecation warning.

## Functional inference observations

The public [sample photographs](https://github.com/Hrishi2499/Pothole-Dimension-Estimation/tree/HEAD/detections) were saved from 1.jpeg through 4.jpeg as .cache/roads/1.jpg through 4.jpg. The optional test_photos test uses 3.jpg and 4.jpg. The road background is frontend/public/hero-bg.jpg. Ignored outputs are in .cache/predictions with matching JPEG and JSON names.

| Input | Detections | Confidence percentages | Inference ms | Processing ms |
| --- | ---: | --- | ---: | ---: |
| 1 | 2 | 86.32, 61.43 | 347.79 | 415.47 |
| 2 | 2 | 82.04, 70.93 | 84.64 | 107.20 |
| 3 | 2 | 87.09, 84.46 | 69.95 | 93.36 |
| 4 | 1 | 85.30 | 87.80 | 89.65 |
| hero-bg | 0 | none | 68.36 | 84.64 |

The model also produced a false positive on an 8 by 8 solid blue fixture. This initially failed a zero-count test. The road background now exercises real zero-count handling. There was no retraining or threshold tuning. These observations do not establish dataset accuracy or guaranteed speed. CUDA and fresh dependency installation remain unverified.

## Tracking update

The revised local PostgreSQL regression suite passed 4/4 with live inference enabled. It covered randomized CR codes, legacy RD codes, missing fields, incorrect pairs, +91 formatting, the disabled GET endpoint and rate limiting. Headless Edge at 390 by 844 received 404 on a mismatch and 200 with matching details. Clearing the phone field immediately hid the timeline. Both production build tasks passed. Vite warned about the 879 kB main bundle. No database migration was required.

## Report receipt and numeric IDs

Five backend test groups passed with local PostgreSQL and live inference, including leading zeros and legacy tracking formats. Both build tasks passed. The mobile Edge test used the compiled site, Express and local PostgreSQL with an isolated storage substitute. Verified image selection and replacement, no automatic navigation, a fresh form after reset, one-page and two-page jsPDF downloads, and tracking with the prefilled ID and re-entered mobile number. Checked embedded images, receipt fields and the end of the long description in the PDF files. The private details come from the local form. Only the ID and original creation time are read from the submission response.

## Phase 3 verification

The unchanged checkpoint passed the Phase 2 smoke test with two detections on sample 3. Supabase matched 0001 through 0004 before migration. Both databases applied 0005_assessment, and the Supabase Prisma diff exited 0. The Windows engine file was initially locked. Regenerating Prisma after stopping the watched API process succeeded. The development stack was restarted with default pricing disabled.

| Check | Observed result |
| --- | --- |
| Python unittest discovery in ai-service | 16 passed, 0 skipped |
| npm test -w @repo/api | 7 passed, 0 skipped |
| npm run build -- --force | 2 successful, exit 0 |
| git diff --check | Exit 0 |
| Edge with real Cloudinary and Supabase | 201 report, 200 tracking, MODERATE and AWAITING_RATE_CONFIGURATION, null monetary bounds |
| Edge with local PostgreSQL and demo profile | 201 report, 200 tracking, two stored detections, MODERATE, INR 2,000 to 5,000 with disclaimer |
| Read-only officer assessment | 401 without token, 404 for different municipality, 200 in authorized municipality, overlay toggled |
| Swagger and OpenAPI | /docs returned 200, Assessment schema present, JPEG output decoded with original dimensions |

The live acceptance run used synthetic contact details, sample 4 and confirmed coordinates. Its test report and Cloudinary image remain in the development account. The demo officer run used a separate local PostgreSQL fixture, locally issued test tokens and substituted storage for the same test photograph. No officer login was implemented. The citizen view was checked at 390 pixels wide. An earlier Phase 2 tracking report and its old price fields are not recomputed when retrieved.

To run the complete backend test suite, set TEST_DATABASE_URL and DATABASE_URL to the same isolated, migrated loopback PostgreSQL test database. Set TEST_LIVE_AI=1 for the normal FastAPI instance on port 8000. Set TEST_DEMO_AI=1 with the explicit sample profile on port 8001, started from ai-service using the documented development variables and .venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001. Use the sample files described above. The live contract test checks demo aggregation and rejects an inconsistent modified total.

### Phase 3 sample inference

These are individual CPU runs at confidence 0.25, size 640. Sample amounts use the hypothetical development profile only.

| Photo | Individual box percentages | Union % | Highest severity | Demonstration INR |
| --- | --- | ---: | --- | --- |
| 1 | 5.8261, 0.7680 | 6.5941 | MODERATE | 2,000 to 5,000 |
| 2 | 7.3971, 10.8346 | 10.8806 | SEVERE | 5,000 to 10,500 |
| 3 | 5.7602, 1.0935 | 6.8537 | MODERATE | 2,000 to 5,000 |
| 4 | 8.9512 | 8.9512 | MODERATE | 1,500 to 3,500 |
| hero-bg | none | 0 | null | null |

Sample 2 triggered overlap review. Pricing still sums both detected boxes and may overstate separate repair needs. The zero-detection result needs manual review. The six required boundary values and INR 5,500 to 12,000 three-category example passed. These tests establish calculation behavior only. No scientific validation, actual repair expense validation or CUDA run was performed.

Annotated JPEG and matching JSON outputs are under .cache/phase3. Screenshots are default.png, demo.png, officer.png and officer-details.png. Test evidence is ignored by Git. Warnings include a Vite main bundle of 886 kB and a FastAPI test client httpx deprecation.

## Camera and ID-only tracking update

This supersedes earlier two-field tracking tests. Migration 0006 preserved seven existing Supabase reports with seven legacy contacts. Local integration tests confirmed null contact storage for new reports and omission of the legacy field in Prisma Client. Six API groups passed and the optional demo pricing group was skipped. Both production builds passed.

Headless Edge used a simulated video device, the production bundle, local PostgreSQL, live CPU inference and a storage substitute. Verified camera capture, release, cancel during retake, absence of a production picker, receipt download, submission 201 and tracking 200 with only complaintCode. Public responses excluded name, original contact, coordinates and image. Development checks confirmed the testing picker and a permission-denied message without losing the existing preview. Physical phone cameras were not tested.

## Phase 4 verification on 23 December 2026

| Module | Result | Evidence |
| --- | --- | --- |
| API and persistence | COMPLETED AND TESTED | 16 Node tests passed, zero skipped with loopback PostgreSQL, normal and demo inference enabled. |
| AI regression | COMPLETED AND TESTED | 16 Python tests passed. No model or formula changes. |
| Production compilation | COMPLETED AND TESTED | Two uncached Turbo builds passed. Vite warns about bundle size. Leaflet loads separately. |
| Map and report flow | COMPLETED AND TESTED | Mobile-sized headless Edge, simulated camera, mocked GPS, denied permissions, retry, low accuracy, forced tile outage, draggable pin and invalidated confirmation. |
| Supabase | COMPLETED AND TESTED | PostGIS 3.3.7, seven finished migrations, seven RLS tables, no Prisma diff. Rechecked seven reports and retained legacy values using counts. |
| Verified regional routing | BLOCKED | No authenticated current geographic release or real officers available. |

After an initial migration timeout a stale pooled advisory lock was confirmed. One isolated run applied 0007 without Prisma's session lock. No reset or backfill. Temporary Supabase tables copied the generated spatial expressions, using synthetic polygons only within the session. The actual resolver returned a ward for an interior point and a single exact edge, MANUAL_REVIEW near the edge with a ten-metre radius, and UNMATCHED outside. The temporary tables expired at commit. Persistent municipality, ward and officer counts remained zero.

Local fixtures exercised invalid coordinates, accuracy, metadata, confirmation, injection, invalid rings and topology, polygon holes, disconnected regions, overlap, ward selection, missing coverage, officer eligibility, all tie breakers, terminal workload exclusion and duplicate decisions. Eight concurrent complaints split 4 and 4. Repeated routing left one history revision per complaint. Simulated transaction failure preserved the report. Signed role tests checked same-city ownership, changed ward scope, different cities, invalid account roles, admin review and revision conflict. The CLI imported the same isolated test file twice successfully.

### Local examples

- CR-XXXXXXXX reached Fictional East with routing ASSIGNED, lifecycle SUBMITTED and AI FAILED during a simulated outage. The public response omitted identifiers, remarks, image and name.
- CR-XXXXXXXX used manual correction. Submission returned 201, receipt PDF downloaded, and ID-only tracking returned 200 with the verification message.
- CR-XXXXXXXX submitted a gallery image, 15 m GPS reading, address and description. It finished UNMATCHED with AI COMPLETED. This test verifies the multipart field-limit correction.

Edge used stubbed Cloudinary storage and local PostgreSQL. The built camera flow used a synthetic stream. Gallery selection used the development picker. A physical handset, live map tile availability and real staff logins were outside these tests.

### Reproduction

Apply versioned migrations to disposable loopback PostgreSQL. Set DATABASE_URL, DIRECT_URL and TEST_DATABASE_URL to that isolated database using 127.0.0.1. Run npm test -w @repo/api. To include both live AI branches, start the normal API on 8000 and the existing demonstration AI profile on 8001, supply the sample .cache/roads/3.jpg and set TEST_LIVE_AI=1 and TEST_DEMO_AI=1. Run python -m unittest discover -s tests from ai-service in its virtual environment. Run npm run build -- --force from the root. No synthetic test should target the shared database.

## Phase 5 verification, 25 December 2026

| Area | Classification | Evidence |
| --- | --- | --- |
| Database | COMPLETED AND TESTED | 0008_auth applied on isolated PostgreSQL and Supabase. Eight migrations finished. Eleven application tables have RLS. Prisma diff returned zero. Seven existing complaints and zero real staff accounts. |
| Admin and officer authentication | COMPLETED AND TESTED | Genuine API login with new hashes, bcrypt upgrade, normalized email, generic invalid responses, input validation, account cooldown and IP limits. |
| Sessions | COMPLETED AND TESTED | JWT signature, issuer, audience, intended type, expiry, cookie flags, missing verification header, simultaneous devices, concurrent refresh replay, revocation, logout and logout-all. |
| Authorization | COMPLETED AND TESTED | Anonymous denials, officer and admin separation, changed ward, changed municipality, unassigned complaints, another owner's record, administrator review, attempted role or jurisdiction escalation. |
| Staff management | COMPLETED AND TESTED | Five initial officers spanning two synthetic municipalities, duplicate IDs and email, invalid scope and phone, leave, activation, suspension, deactivation, protected invitation and reset. |
| Recovery | COMPLETED AND TESTED | Local SMTP listener received mail. Checked generic response, expiration, single use, replacement, session invalidation and audit evidence. |
| Production SMTP | IMPLEMENTED BUT UNVERIFIED | No external provider configured. |
| Backend regression | COMPLETED AND TESTED | 29 Node tests passed, zero failed and zero skipped including auth, citizen and routing tests. Counts include grouped test cases. |
| AI regression | COMPLETED AND TESTED | 16 Python tests passed. Both local AI modes exercised by backend tests. |
| Build | COMPLETED AND TESTED | Both uncached Turbo tasks passed, including frontend TypeScript, Vite and backend TypeScript. |

### Edge acceptance

Headless Edge used compiled React and Express against a separate loopback database. First-administrator provisioning logic created an isolated administrator and refused repeat setup. The terminal masking UI was not automated.

- Administrator opened a protected URL, reached login, authenticated, reloaded, verified profile email, changed password, signed back in and signed out. Direct dashboard access then required login. Also completed Forgot password using a locally captured message, set a new password and authenticated with it.
- Officer authenticated, saw the assigned fictional municipality, was redirected from administrator pages to the officer dashboard and signed out.
- Anonymous citizen captured a synthetic image, handled denied GPS, retried, corrected the marker and reconfirmed it. Receipt and PDF download worked. Submission returned 201 and ID-only tracking returned 200 with no identity fields. Storage was stubbed and map tiles intentionally blocked.
- Administrator deactivated a signed-in officer through the protected account API. Reloading the officer portal required login. A new local complaint in that synthetic municipality received NO_OFFICER_AVAILABLE.

### Repeatable checks

Run the Phase 4 regression commands above with the isolated database environment and local AI services. The backend test command now includes backend/tests/auth.test.ts. The suite starts its own local mail listener, overrides mail configuration in the test process and generates unique credentials at runtime. Synthetic data is retained only in the disposable database. Do not use shared credentials or point tests at Supabase. The normal backend and frontend are separate from the browser harness.

## Phase 6 verification

| Area | Result | Evidence |
| --- | --- | --- |
| Schema | COMPLETED AND TESTED | 0009_officer applied to both isolated databases and Supabase. Nine migrations complete, eighteen protected tables, zero Prisma differences. |
| API workflow | COMPLETED AND TESTED | 37 Node tests passed with zero failures or skips, including all previous 29 tests. Counts include parent tests. |
| AI | COMPLETED AND TESTED | 16 Python regressions passed. Real YOLO CPU inference and measurement_cost were used. |
| Authorization | COMPLETED AND TESTED | Anonymous, other officer, other municipality, unauthorized order, provider, notification and evidence checks. Export excluded a second officer's record. |
| Frontend and backend | COMPLETED AND TESTED | Both uncached production build tasks passed. Vite retains a large-chunk warning. |
| External repair storage and real staffing | IMPLEMENTED BUT UNVERIFIED | Browser and API tests used a storage substitute. Official routing data is deferred. |

### Isolated database tests

The municipal suite in backend/tests/officer.test.ts runs with the Phase 4 environment and live local AI switch. It covers date, severity, ward and search filters, pagination, scope, notification read and deadline deduplication, competing review requests, incorrect transitions, mandatory remarks, public rejection, immutable predictions, officer override and actual Phase 3 measurement calculations. One of two concurrent review requests succeeded and one received 409.

The suite creates an engineer assignment, rejects duplicate creation, reassigns a contractor, starts work, records progress, rejects invalid images and missing evidence, verifies cleanup on a stale revision and stores two valid images. One approved image reached public tracking. An isolated two-report cohort produced a 50 percent resolution rate, INR 400 verified, INR 320 measured and INR 420 actual. ExcelJS confirmed the authorized dataset and absence of formulas.

### Edge acceptance

A separate gallery-enabled Vite build ran in headless Microsoft Edge against compiled Express, loopback PostgreSQL, synthetic polygons, real login, real YOLO and the private measurement endpoint. Image delivery and Cloudinary writes used a local memory substitute. Map tile downloads were intercepted. Location was entered manually. The ordinary development frontend was also checked after clearing a stale Vite dependency optimization for React Leaflet.

1. Local CR-XXXXXXXX was submitted, routed and displayed with two real detections. The officer viewed the notification and dashboard, opened the queue and toggled boxes. Review, confirmation, inspection, engineer assignment, work start, progress, evidence and completion succeeded. Citizen tracking displayed completion and the approved photo.
2. Local CR-XXXXXXXX was reviewed and rejected. Citizen tracking displayed the approved public explanation. Internal remarks and citizen identity were absent.
3. A second officer signed in and received 404 on direct access to the restricted record.
4. Both exports downloaded. Independent pypdf and openpyxl readers opened the final PDF and XLSX, matched both authorized codes and confirmed no citizen name or formula cells. An Excel footer compatibility warning in an earlier run was corrected before the final run.

These identifiers exist only in the isolated test database. The current Supabase administrator was verified to predate migration 0009. All seven shared complaints remained. No real municipality, staff account, complaint or field repair was created for testing on Supabase.

## Phase 7 acceptance, 25 and 26 December 2026

The baseline had administrator login, credential management, account provisioning, a protected unresolved queue and a manual assignment endpoint. The administrator screens still used sample data. Phase 7 replaced those sources with protected queries and mutations.

| Component | Classification | Evidence |
| --- | --- | --- |
| Production compilation | COMPLETED AND TESTED | Both forced build tasks passed. Vite warned about large chunks. |
| PostgreSQL and Prisma | COMPLETED AND TESTED | 0010 applied on isolated databases before Supabase. Ten completed migrations, 22 RLS application tables, no Prisma diff. Existing seven complaints and one admin preserved. No live test staff or authorities. |
| Administration, access, concurrency, dashboards and reporting | COMPLETED AND TESTED | 57 backend tests passed, none skipped, including all prior 37. Separate settings database, anonymous and officer denial, version conflicts, demo exclusion, category and area pricing, effective dates, additional contractor areas, all report families and three file formats. |
| YOLO11, OpenCV and assessment regression | COMPLETED AND TESTED | 16 Python tests passed. CPU inference, configuration versions and stored predictions checked. |
| Administrator management | COMPLETED AND TESTED | Edge scenario 1 signed in, created a municipality without coverage, ward, officers, engineer and contractor. |
| Unmatched complaint | COMPLETED AND TESTED | Scenario 2 submitted a citizen photo, checked unmatched routing, assigned the complaint, opened it as the recipient and checked public tracking. |
| Transfer | COMPLETED AND TESTED | Scenario 3 verified two decisions, old officer 404 and new officer delivery. API tests separately required explicit preservation of active repair progress. |
| Configuration | COMPLETED AND TESTED | Scenario 4 changed the coverage threshold, verified the next prediction and unchanged prior assessment, and checked audit activity. |
| Completion | COMPLETED AND TESTED | Scenario 5 verified the assessment, INR 320 inspection, order, evidence upload, INR 340 actual cost, completion on tracking and filtered dashboard. Additional checks covered AI readiness, analytics, administrator profile, order evidence and private notes. |
| Exports and notifications | COMPLETED AND TESTED | Scenario 6 downloaded filtered PDF, Excel and CSV and sent a targeted urgent inbox alert. Independent pypdf, openpyxl and CSV readers matched the completed tracking code. The workbook had no formula cells. |
| Live media and production mail | IMPLEMENTED BUT UNVERIFIED | Test photo storage was an in-memory substitute. Authentication tests used local mail capture. No external notification sent. |
| Physical GPS, live tiles and authorized municipal coverage | BLOCKED | Coordinates entered in the browser, external tile requests suppressed. No official polygons or operational staff available. |
| Formal evaluation and approved pricing | BLOCKED | No official evaluation artifacts or approved schedule supplied. |
| Phase 8 editor | NOT IMPLEMENTED | Outside the requested scope. |

### Reproduction

Use separate migrated loopback PostgreSQL databases for the ordinary tests, administrator settings tests and browser tests. Keep synthetic fixtures out of Supabase. Set DATABASE_URL and TEST_DATABASE_URL to the ordinary test database and TEST_ADMIN_DATABASE_URL to a separate test database. Run the normal CPU model on port 8000 and the development demo configuration on port 8001. Set TEST_LIVE_AI and TEST_DEMO_AI to 1 and run npm test -w @repo/api. Run Python unittest discovery under ai-service/tests.

The Edge runner is backend/tests/admin.browser.cjs. From the root, compile the API and build the gallery-enabled test web bundle into .cache/web6. The harness uses playwright-core from .cache/acceptance, local Edge and road photo fixtures in .cache/roads. Use an isolated database named adminphase7 on 127.0.0.1, point DATABASE_URL and DIRECT_URL at it and leave ports 3000 and 4174 free. Run node --require tsx/cjs backend/tests/admin.browser.cjs. These test fixtures are local and excluded from source control. Results are under .cache/phase7.*. The test API uses its own signing secret. No new application dependency was required.

### Implementation inventory

- Database schema and packages/database/prisma/migrations/0010_administration/migration.sql.
- Backend directory and oversight routes, oversight and settings services, admin, accounts and officer routes, authentication, assignment, portal, workflow, ML and export services, backend/package.json and tests/admin.test.ts, tests/admin.browser.cjs and tests/auth.test.ts.
- AI service app modules assessment_config, detection, main, schemas and severity.
- Frontend administrator pages and Common.tsx, AdminLayout, App, auth and shared officer Portal, Dashboard and ComplaintDetails.
- ADMIN_PORTAL.md, MUNICIPALITY_MANAGEMENT.md, STAFF_MANAGEMENT.md, SYSTEM_SETTINGS.md, API_DOCUMENTATION.md, DATABASE_SCHEMA.md, SECURITY.md, TESTING_REPORT.md, PROJECT_STATUS.md, DEVELOPMENT_ROADMAP.md and README.md.

Production load was not measured. Analytics and exports aggregate matching records in application memory. Additional scale testing should precede a broad rollout. No application deployment was performed.

## Phase 7A verification, 26 December 2026

- The first joined session query failed a short-lived session test because PostgreSQL was using Asia/Calcutta for timezone conversions. Comparing UTC timestamps explicitly corrected this. Final backend run passed all 57 tests with no skips. The suite includes scoped reads, replay, suspension, reassignment, historical assessments, repair costs, exports, geographic matching and citizen submission.
- AI regression passed 16 of 16. The final forced build passed both workspace tasks. React type checking includes DOM.Iterable for form entries.
- All six Edge acceptance scenarios passed on the optimized build with real authentication, local PostgreSQL and real inference. Media storage remained simulated, GPS used manual coordinates and external tiles were suppressed for the workflow checks. PDF, Excel and CSV were read independently and matched. Additional browser performance runs verified chart mounting after scrolling.
- The three isolated scale databases were migrated through 0011 and tested with 100, 1000 and 10000 synthetic records. The live database was probed only with read-only operations and remains at migration 0010. No production stress test was performed.
- [Audit](PERFORMANCE_AUDIT.md), [complete operation distributions](../../performance/before-vs-after.md), [reproduction instructions](PERFORMANCE_BENCHMARKS.md) and [change inventory](PERFORMANCE_OPTIMIZATION.md).


## Phase 8A acceptance on 26 December 2026

The isolated backend run completed 70 tests with 70 passes, no failures and no skips in 20.91 s. This includes the original 57 tests and 13 new PostGIS results including their parent. All 16 existing Python AI regression tests passed in 3.42 s. The forced production build completed both tasks. No model, severity or cost formula changed.

| Evidence | Observed result |
| --- | --- |
| PostgreSQL 17.12 and PostGIS 3.7.0 | Migrations 0001 through 0012 applied. Prisma validation and schema diff passed. A separate database upgraded from 0011 preserved two synthetic verified municipality and ward versions and the current assignment version. The initial local extension load lacked Brotli and HTTP/2 dependencies. Supplying local runtime DLLs and retrying the rolled-back migration resolved it. |
| Geometry and interchange | Polygons, multipart polygons, holes, closure, bounds, topology, degenerate areas, malformed collections, file peer conflicts, current duplicates, parent constraints, edge sharing and canonical export exercised. |
| State and access | Anonymous and officer posts rejected. Draft, verification, required official evidence, confirmation mismatch, concurrent activations with one winner, deactivation, archive, replacement, comparison and rollback exercised. Historical complaint and assignment equality checked. |
| Simulation | Synthetic point routing, shared edges, overlapping drafts, uncertainty, no coverage, demo isolation, suspended and on-leave staff, ward eligibility and no candidate tested. Snapshot counts and officer state unchanged. |
| Edge against isolated gisweb | Anonymous route redirected to login. Administrator dashboard did not request the editor chunk. Navigation, map, fullscreen toggle, coordinates, self-intersection rejection, drawing, dragging, insertion, removal, undo, redo, saving, verification, activation, history, hole editing, comparison, active and draft simulation, export and conflicting import passed. No uncaught page error. Checked 1440 x 1000 and 820 x 1024 including the tablet overflow assertion. |
| Browser providers | 28 successful distinct real OpenStreetMap tile URLs in the final run. The blue test area is offshore. GPS and the place-search response were simulated. A separate blocked tile request verified the warning. No real smartphone location or external geocoder reliability test. |
| Earlier portal | All six existing administrator Edge scenarios passed against an isolated database with only 10 migrations, including report routing, reassignment, work orders and exports. |
| Performance | Dashboard link click to visible Leaflet container took 152 ms locally, excluding tile completion. Five authenticated viewport and simulator request pairs took 183.2 ms total in the final suite. The test guard is 5 s. Initial JS measured 288,068 bytes and 95,272 gzip versus 287,768 and 95,172 in Phase 7A. The separate Boundaries JS chunk was 26,084 bytes before gzip, excluding shared dependencies. These local samples are not production percentiles. |

Editor screenshot (private local artifact) / Tablet (private local artifact) / Conflict (private local artifact) / Bundle measurements (private local artifact)

### Reproduce the spatial acceptance checks

Use synthetic fixtures only. Prepare separate empty loopback PostgreSQL databases with PostGIS available on port 55482. Use one for the API tests and a second called gisweb for Edge. Set DATABASE_URL and DIRECT_URL to each isolated connection in turn and apply migrations as in BOUNDARY_MANAGEMENT.md. Do not reuse shared accounts or production URLs.

1. For the first database set TEST_SPATIAL_DATABASE_URL to the same local URL and run `npx tsx --test backend/tests/boundaries.test.ts`. The full command `npm test -w @repo/api` also requires the existing TEST_DATABASE_URL, distinct TEST_ADMIN_DATABASE_URL, TEST_LIVE_AI and TEST_DEMO_AI configuration with local inference services on 8000 and 8001. Use separate processes and fresh isolated databases for independent runs.
2. For browser testing install Edge and provide playwright-core under .cache/acceptance. Run `npm run build -- --force` and `npm exec -w @repo/web -- vite build --outDir ../.cache/web6` with the API set to http://localhost:3000/api. Free ports 3000 and 4174. Set both database URLs to the isolated gisweb database. Run `node --require tsx/cjs backend/tests/boundaries.browser.cjs`. This creates ephemeral credentials for isolated fixtures and writes the three screenshots. The credentials are never printed. Records remain confined to that local database.
3. Run `python -m unittest discover -s tests` inside ai-service with its existing virtual environment. Use `node performance/bundle.cjs phase8a` after the production build to measure initial JS.


## Phase 8B postal routing

The full integration run passed 80 of 80 tests with no skips in 31.42 seconds, including all existing suites. The AI suite passed 16 of 16. Both uncached production builds passed. Prisma validation and migration diff passed. An early test exposed local-time versus UTC scheduling behavior. The final migration uses timezone-aware dates and was verified on fresh databases. Production mode is checked before stale configuration validation.

The automated postal suite exercised structured country and PIN validation, bad and conflicting data, timeouts, 429 Retry-After, 503 outage, malformed responses, deduplication, cache expiry, high uncertainty, concurrent registration, multiple codes, inactive owners, transfers, historical ownership, selective retries, manual assignment, role checks, RLS, privacy, no candidates, suspension, AI failure state, attempt limits, abandoned lease recovery, idempotency and latency. Restart recovery was simulated by expiring a worker lease. It was not a physical power interruption.

Microsoft Edge completed all eight requested scenarios against a fresh isolated database. Controlled GPS and geocoder fixtures, in-memory image storage and the real local CPU inference service were used. Registration of 501401, two eligible officers, exactly one assignment, administrative and officer dashboard/complaint visibility, tracking, unregistered review, 503 recovery, duplicate conflict, transfer with unchanged complaint, PIN simulation, a switch to real PostGIS routing and production rejection passed. The production lock used the production environment flag on the isolated API and a browser request that received 403. The final run made four fixture HTTP requests. The Phase 8A browser suite independently passed with 30 successful real tile URLs and a controlled forward search. Neither test used a physical smartphone.

Mapping (private local artifact) / Review (private local artifact) / Simulator (private local artifact) / Settings (private local artifact) / [Timing evidence](PERFORMANCE.md)

### Repeat isolated checks

1. Use a dedicated loopback PostgreSQL/PostGIS cluster on 127.0.0.1 port 55482 with separate databases postal8b and a fresh postalwebb followed by optional digits. Set DATABASE_URL and DIRECT_URL to each local database in turn and apply all migrations following JURISDICTION_MANAGEMENT.md. Keep application secrets out of shell history.
2. For the API test set TEST_POSTAL_DATABASE_URL to the isolated postal8b connection and run `npx tsx --test backend/tests/postal.test.ts`. To reproduce the full run, also configure the Phase 8A test URLs and AI services described above. Run `npm test -w @repo/api`.
3. Build both packages and .cache/web6 using the earlier Edge instructions with VITE_ENABLE_GALLERY=true. Use the project road sample at .cache/roads/3.jpg, Edge and playwright-core under .cache/acceptance. Keep ports 3000 and 4174 available. Run local inference on 127.0.0.1 port 8000. Point DATABASE_URL and DIRECT_URL to the fresh postalwebb database and run `node --require tsx/cjs backend/tests/postal.browser.cjs`. Use a fresh database per run to avoid re-registering the same active PIN. Test staff have random credentials and exist only in isolated fixtures.
4. Run `python -m unittest discover -s tests` from the existing ai-service virtual environment. The sole public reverse request and its documented campus source are recorded in [Reverse geocoding](../reference/REVERSE_GEOCODING.md). Do not point load tests at a public service.

## Phase 8B.1 synchronization

[Phase 8B.1 verification](../deployment/SUPABASE_SYNC_8B1.md) records the isolated recovery test, 80 backend and 16 AI passes, two successful production builds, isolated Edge workflows and read-only Supabase checks. Live staff login and complaint creation were excluded to preserve existing records.

## Local academic verification, 27 December 2026

The [final test matrix](DEMO_TESTS.md) records the latest browser, database, AI, security and export results. Use npm run quality with the demo online. Run npm run demo:health after restarting services.

Final checks also verified the generated certificate chain and private IP on a loopback TLS socket. No listener was left on Wi-Fi. The native Edge virtual camera started intermittently during retesting. The UI now times out after 15 seconds. A deterministic video stream and a simulated permission denial verified retry, preview and stream cleanup. Physical camera testing remains open. The final hosted Complaint and ComplaintStatusLog digests matched the earlier encrypted recovery snapshot. Two private walkthrough screenshots are in %LOCALAPPDATA%\CivicRoads\Private\Evidence.
