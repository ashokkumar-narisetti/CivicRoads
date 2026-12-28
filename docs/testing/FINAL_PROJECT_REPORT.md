# CivicRoads local project completion

## Executive assessment
The isolated academic installation runs on the project laptop. It is ready for supervised local rehearsal. Verified coverage is partial. Physical smartphone validation and full production security clearance remain open. No application deployment, Git publication or operational migration was performed.

## COMPLETED AND TESTED
The persistent demonstration uses React, TypeScript, Tailwind and Vite on the frontend. Express serves a same-origin API and the built UI. JWT staff authentication, Argon2id, Prisma, PostgreSQL 17 and PostGIS support role-based workflows. FastAPI, PyTorch, YOLOv11 and OpenCV run locally on CPU. Leaflet presents locations. Synthetic Cloudinary uploads were separately verified.
Citizen submission, gallery preview, receipt, public tracking, live refresh, dispatch, least-active-work allocation, officer notification, review, verification, measured estimate, work order, progress, repair evidence, expenditure, completion and rejection were exercised in Edge. The public projection excludes citizen identity and internal remarks. Citizens provide a name and do not provide a mobile number.
The staff test suite covers role restrictions, credential rotation, suspension, recovery, assignment safeguards, inspection and report exports. Operational routing remains boundary-based. Local postal assignment checks country, state and district. Missing or conflicting district context requires review. No official polygons were invented.
The local database has 29 public tables, 87 indexes, 85 constraints and 13 migrations. RLS is enabled on 28 application tables. A separate local academic schema holds source records. The protected Supabase counts remain seven complaints, seven status logs, one administrator and zero demonstration records. Hosted authentication activity differed from the earlier backup. No identity information was exported for the presentation.

## Postal coverage and staffing
The district source lists 180 mandal and village entries across 15 mandals. The 28 supported matches represent 15.56 percent of entries. 152 remain in review. There were zero duplicate mandal plus village keys and zero conflicting PIN allocations among accepted records. The number of distinct physical villages is uncertain due to overlap and spelling differences. The counts are not population, land area or legal jurisdiction coverage.
The district directory, revenue mandal list, dated India Post Telangana directory and CMR Technical Campus address are recorded in demo/district.json. A postal office is evidence of locality service, not a district-wide delivery guarantee. The source list contains historical mandal overlaps. Generic names and uncertain matches were held back. No competing delivery PIN was accepted without sufficient evidence.
Fourteen unique postal codes produced fourteen demo municipalities. Seventeen fictional municipal officers, fourteen non-login field engineers, fourteen asphalt contractors and one separate administrator were provisioned. Each zone has a provider of each kind. The directory contains the complete review list and employee codes.
500010   Ananya Sharma
500043   Nikhil Reddy
500047   Kavya Nair
500055   Arjun Patel
500072   Meghana Rao
500076   Rohan Sharma
500078   Varsha Reddy
500087   Kiran Nair
500090   Deepak Patel and Riya Rao
500092   Avinash Sharma
500100   Sahana Reddy
500101   Rahul Nair
501301   Charan Patel and Isha Rao
501401   Divya Sharma and Teja Reddy

## Performance evidence
The original four to five second hosted login was not directly reproduced. Hosted login would modify protected records. A read-only hosted connection took 2337 ms and separate remote reads commonly took hundreds of milliseconds. The former login required repeated database operations. Local traces showed a single login request with no redundant current-user call or preflight. The password check remains intentionally expensive.
One local pre-change administrator run reached a usable dashboard in 1101 ms. The officer login responded in 190 ms server time but its dashboard returned 500 because the launcher could not resolve a dynamic module. The import was corrected. Successful persistence now combines the account update, session, refresh digest and audit into one SQL statement after the locked recheck. Six traced Prisma operations fell to four. Authorization checks and password hashing were preserved.
Eight local production-bundle runs per role included cold and warm requests in new Edge contexts. Median and nearest-rank P95 usable times were 338 and 544 ms for admin, 310.5 and 473 ms for officer. Feedback medians were 9.1 and 9.6 ms. Navigation medians were 225.5 and 202 ms. First runs were 544 and 338 ms. Vite preview checks took 697 and 472 ms respectively. The small sample P95 equals the maximum. These measurements include automation scheduling.
First administrator trace in ms included parse 18.7, lookup 7.9, Argon2 147.3, transaction start 1.8, combined writes 13.2, JWT 4.4 and total server 227.2. Officer equivalents were 0.9, 6.6, 129.3, 0.9, 3.3, 1.1 and 149.3. Audit and session writes share a statement. Browser state update and rendering were measured together.
Five-read service medians in ms, in the order prior Supabase / current Supabase / local replay. Datasets, caches and network conditions differ. These are not full browser load times.
Dashboard                    474 / 334 / 6
Complaint list               356 / 325 / 4
Municipalities               308 / 233 / 2
Boundary workspace          2047 / 1532 / 2
Postal management            349 / 238 / 3
Boundary simulation         2351 / 1519 / 3
Routing settings            1107 / 727 / 10
Review                       326 / 273 / 2
The simulator skips an empty selection lookup. Settings reuse the latest history row and consolidate counts. Hosted boundary reads still exceed one second. No connection pool failure was observed. There was no live stress test.

## Verification and deliverables
Final sample totals were five complaints, ten pothole detections, two completed repairs, two rejections, one open submission, two evidence records, ten notifications and INR 680 actual sample spend. Five worker jobs had no pending retries. Both dashboards matched the database 296 ms after the final receipt. The detailed testing report covers 80 backend tests, 16 AI tests, builds, browser scenarios, security checks and limitations.
Start with npm run demo:start in the repository root. Visit http://127.0.0.1:5191/ and follow the demonstration guide. Use npm run demo:health and npm run demo:verify. The confidential file is %LOCALAPPDATA%\CivicRoads\Private\CivicRoads_Officer_Credentials.pdf. Use npm run demo:unlock privately. The four shareable PDFs are in %LOCALAPPDATA%\CivicRoads\Reports.
Implementation files include demo scripts and data, root and workspace npm scripts, the lockfile, Express environment and session services, routing, updates, citizen watch authorization, directory filtering and pagination, and React portal hooks, profiles and management pages. Supporting documentation includes DEMO_SETUP.md, DEMO_TESTS.md, REALTIME_UPDATES.md and the portal guides. Existing uncommitted project work was retained.

## PARTIALLY IMPLEMENTED
District-wide postal verification, exhaustive interaction coverage for every staff control and the security remediation backlog are partial. The demo uses local media and separately tested Cloudinary. Live providers can time out. Public tracking still relies on possession of the tracking ID. The audit retains five high and four moderate findings. Do not treat this demonstration as production-cleared.

## IMPLEMENTED BUT UNVERIFIED
Trusted Wi-Fi HTTPS and certificate generation are prepared. End-to-end Android trust, camera and physical location behavior need a real device. The credential recovery procedure handles interrupted provisioning, but destructive crash testing of the persistent demo was excluded.

## BLOCKED
Complete geographic verification needs current authoritative village delivery evidence. No held-out labeled dataset, training history or evaluation results were found. Detection confidence does not establish accuracy. Image-based severity and cost are preliminary. No model or formula was changed.

## NOT IMPLEMENTED
Government deployment, legal boundary certification and operational data onboarding are outside the academic installation. Future integration needs authorized coverage, staff, rates, a supported geocoder and privacy review.