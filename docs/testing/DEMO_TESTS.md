# CivicRoads testing evidence

## Scope and method
27 December 2026. Real Windows PostgreSQL 17.12 and PostGIS, Express, Vite, Edge and the existing single-class CPU model. The protected Supabase project received read-only verification queries from this work. Staff mutations, samples and automated tests ran locally. QA databases were separate from the persistent demonstration.

## Automated checks
80 backend tests passed with zero skips. 16 Python tests passed. Both production builds, TypeScript compilation, Prisma validation and four workspace lint tasks passed. Lint issues remain as warnings. The regression suite uses a separate development model configuration for sample rates, controlled geocoder fixtures and test storage. Negative tests deliberately exercise unavailable services.
The full local quality command is npm run quality. It needs idle test ports 55482 and 8001. Normal AI on 8000 can be reused. Run npm run demo:test with the demo online only when adding two more synthetic workflows is intended. The browser tests use the existing public test image fixture and avoid third-party map tiles. Use npm run demo:device for layout and emulated sensors.

## Scenarios 1 to 4
1. Edge used a genuine test image, campus coordinates and the real cached provider result for PIN 501401. The model identified two potholes with a moderate preliminary assessment and a demonstration range of INR 2,000 to 5,000. The complaint reached an eligible officer. A receipt PDF opened independently.
2. Begin review, confirmation, field inspection, engineer, deadline, start, progress, evidence, completion and expenditure all passed in Edge. Measurement estimate INR 320 and actual INR 340 were visible. Images for the repair exercise are test fixtures, not field evidence.
3. Public rejection explanations appeared in tracking. Internal remarks did not. The original owner could not access a different officer's case in the same municipality.
4. Each of two pairs went to different officers. With equal active load, the least recently assigned eligible officer was selected. One additional sample remains submitted for presentation.

## Scenarios 5 to 9
5-7. Isolated integration tests exercise unregistered PINs, unavailable services, geocoder retries, invalid model responses and preserved complaints. These are controlled failures. No external service outage was induced.
8. Administrative reassignment, authorization and history were exercised in isolated integration tests. The persistent sample history was retained.
9. Edge verified invalid login, visibility toggle, protected routes, session restoration, profile PIN, password change, failure of the old password, suspension, revocation, denied login and reactivation. Recovery email was tested through the local test mail server only.

## Scenarios 10 to 14
10. The final administrator PDF, Excel and CSV exports matched five complaint codes, two completions and INR 680 recorded. The officer PDF and Excel exports matched two scoped complaints. Reopen the latest files with python demo/exports.py. All amount checks refer to the test date.
11. Independent citizen, two officer and administrator sessions were open together. Both dashboard totals reached the database counts 296 ms after the last receipt. Completion and rejection appeared in tracking without manual refresh. The observed latency is a single measurement.
12. Restart and repeat setup retained accounts, assignments, completed cases, mappings and credentials. No duplicated staff or zones appeared.
13. Hosted checks found seven complaints, one administrator, no staff rows in Officer, no municipalities, no mappings and boundary mode. Local accounts use a separate signing key, refresh cookie and database.
14. The credential PDF rejected empty-password access, accepted the protected key and included the checked employee IDs and login values. All 18 interactive accounts authenticated and signed out locally. Directory-only engineers cannot sign in.

## Presentation and residual risk
Admin screens visited included municipalities, staff, postal, boundary, assignment review, complaints, work orders, analytics, monitoring, notifications, audits, settings, reports and profile. All returned successful reads. Not every control or edit combination was exercised in Edge. Officer analytics, profile, notifications, filtering controls, evidence and reports were inspected. Deeper authorization and validation are covered by the isolated suite.
Edge layouts passed at 390x844, 412x915, 915x412, 768x1024 and 1366x768. Camera, preview, GPS and confirmation used emulation. Live Android, trusted network access, physical GPS quality and real camera behavior remain unverified.
Two synthetic Cloudinary uploads in a unique verification namespace succeeded and were deleted. Persistent demo images stay on the laptop. No historical photos were uploaded. The npm audit fell from 23 findings to nine, including five high and four moderate. No critical finding remained. An audit does not certify security.