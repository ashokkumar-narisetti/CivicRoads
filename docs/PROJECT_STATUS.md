# Release status

See the [pre-deployment stabilization report](testing/PREDEPLOYMENT_STABILIZATION.md) for resolved npm findings and measured CPU inference limits.

Local academic demonstration. No public endpoints verified. See [deployment tests](testing/DEPLOYED_TESTING_REPORT.md) and [operating limits](deployment/DEPLOYMENT_GUIDE.md). Earlier phase notes below describe their own test environments.

# CivicRoads status

Updated 27 December 2026. The [local demo](testing/DEMO_SETUP.md) has 14 academic zones, 17 officers, 14 engineers, 14 contractors and five sample complaints. The [completion report](testing/FINAL_PROJECT_REPORT.md) supersedes historical phase counts and lists incomplete items.

| Scope | Status | Evidence |
| --- | --- | --- |
| Phase 1A build | COMPLETED AND TESTED | Both uncached build tasks passed. |
| Phase 1B citizen workflow | COMPLETED AND TESTED | Edge, Cloudinary, Supabase, initial SUBMITTED history and public tracking confirmed. |
| Database migrations | COMPLETED AND TESTED | Ten applied entries, no Supabase drift, twenty-two protected application tables. |
| Phase 2 CPU inference and integration | COMPLETED AND TESTED | YOLO11n, OpenCV, Swagger, real boxes, zero detections, failure preservation and retry. |
| CUDA selection | IMPLEMENTED BUT UNVERIFIED | CPU-only PyTorch here. |
| Development startup | COMPLETED AND TESTED | All three services started with npm run dev. |
| Visual assessment | COMPLETED AND TESTED | Real inference, geometric rules, union coverage and review flags. |
| Category pricing | COMPLETED AND TESTED | Default unpriced and explicit demonstration profiles. |
| Measurement calculation functions | COMPLETED AND TESTED | Decimal area and volume unit tests. |
| Officer assessment display | COMPLETED AND TESTED | Scoped endpoint and overlay tested using local officer fixtures. |
| Approved operational rates and scientific validation | BLOCKED | Require reviewed field data and an approved schedule. |
| GPS capture, map correction, receipt and tracking | COMPLETED AND TESTED | Edge simulation with tile failure and local API. |
| PostGIS, Turf and boundary importer | COMPLETED AND TESTED | Temporary spatial tables and local synthetic fixtures. |
| Automatic assignment, workload, history and access checks | COMPLETED AND TESTED | Concurrent PostgreSQL integration tests. |
| Protected administrator queue and manual decisions | COMPLETED AND TESTED | Signed test tokens and database roles. |
| Official local coverage and live officer routing | BLOCKED | Verified geometry and operational staff accounts absent. |
| Live GPS field accuracy and production tile delivery | IMPLEMENTED BUT UNVERIFIED | Browser simulations only. |
| Staff authentication and route guards | COMPLETED AND TESTED | Both roles tested through Edge and Express. |
| Initial admin and protected officer provisioning | COMPLETED AND TESTED | Isolated setup, duplicate prevention and account management. |
| Session management, revocation, passwords and audit events | COMPLETED AND TESTED | PostgreSQL, real JWTs, rotation and replay checks. |
| Password recovery | COMPLETED AND TESTED | Local SMTP capture and browser reset. |
| Production mail | IMPLEMENTED BUT UNVERIFIED | SMTP credentials and approved sender absent. |
| Live staff onboarding | BLOCKED | One existing admin. Municipalities, wards and officers remain absent. |
| Officer dashboard, queue, analytics, notifications and profile | COMPLETED AND TESTED | Scoped database queries and Edge acceptance. |
| Assessment, inspection and repair lifecycle | COMPLETED AND TESTED | Genuine YOLO, Phase 3 measurements, concurrent writes and evidence checks. |
| Citizen completion and rejection | COMPLETED AND TESTED | Approved photos and public explanations checked in Edge. |
| Officer PDF and Excel exports | COMPLETED AND TESTED | Independent document readers verified records. |
| Live repair media and production volume | IMPLEMENTED BUT UNVERIFIED | Acceptance substituted local image storage. No scale test. |
| Administrator portal | COMPLETED AND TESTED | Isolated Edge and API workflows covering management, routing, assessment configuration, reports, inbox and audit history. See ADMIN_PORTAL.md. |
| Phase 7A performance | IMPROVED | See PERFORMANCE_AUDIT.md. Isolated scale and browser benchmarks completed. Remote latency and several local interactions remain above baseline. |
| Boundary editor, history, impact and routing simulator | COMPLETED AND TESTED | Isolated PostGIS, API tests and Edge. See BOUNDARY_MANAGEMENT.md and TESTING_REPORT.md. |
| Academic PIN routing | COMPLETED AND TESTED | 80 backend tests, 16 AI tests and eight Edge scenarios passed locally. Academic routing remains disabled on Supabase. See POSTAL_CODE_ROUTING.md. |
| Supabase synchronization | VERIFIED | All 13 migrations applied. Original records preserved. See [Phase 8B.1 verification](deployment/SUPABASE_SYNC_8B1.md). |
| Live geographical coverage | BLOCKED | Verified coverage and staff are required. The isolated demonstration zones have no operational authority. |

The protected Supabase project retains seven historical complaints. Their origin is not assumed. Pre-integration reports remain PENDING until retried. Tracking requires only the report ID. New reports collect no phone numbers. Historical numbers are retained privately outside Prisma Client. Production defaults to the camera and the development site has a temporary picker. New IDs use CR- and eight random digits. Older IDs still work. The report page previews the photo and generates a private PDF receipt in the browser. Refreshing or leaving clears the receipt. Rate limits are per process. Image cleanup is best effort if a commit is uncertain. See [testing](testing/TESTING_REPORT.md) for real observations including a false positive and network latency. No production deployment.
