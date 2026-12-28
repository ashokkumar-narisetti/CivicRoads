# Deployment acceptance record

**BLOCKED** — No verified hosted URL, isolated cloud database or private model host. None of the 25 hosted scenarios has a passing result. The local browser login benchmark, unit suites and local CPU probe are separate evidence.

| Steps | Required verification | Hosted evidence |
| --- | --- | --- |
| 1–6 | HTTPS visitor, report route, authorized photo, demo coordinates, registration and tracking code | Pending |
| 7–11 | Cloudinary object, authenticated real detection, severity and rate provenance, PIN match and officer assignment | Pending |
| 12–15 | Assigned officer login, notification and scoped complaint, administrator login and global view | Pending |
| 16–20 | Status, work order, synthetic evidence, completion and citizen timeline in simultaneous browsers | Pending |
| 21–24 | PDF and Excel, logout and refresh rotation, cross-role denial and protected-route reload | Pending |
| 25 | Restart with outstanding work, lease recovery and absence of duplicates | Pending |

Use separate profiles, synthetic accounts and a permitted road image. Repeat on phone and desktop. Verify failed login, password change, suspension, origin rejection, session expiration and unauthorized municipality access. Record revision, UTC timestamps, status codes, latency, masked trace identifiers and aggregate counts. Keep reports, credentials, cookies and screenshots of private data outside Git.

## Historical local evidence

See the [stabilization report](PREDEPLOYMENT_STABILIZATION.md) for the updated dependency audit and concurrency checks.

- Both TypeScript builds and Prisma validation passed. Lint reported 32 warnings and zero errors. A clean export passed npm ci --dry-run.
- Two real-model predictions failed during the parallel run. After limiting test-file concurrency, CPU threads and waiting for model readiness, all 81 backend tests passed with zero skips. All 16 AI tests passed. This does not establish peak-load reliability.
- Headless Edge passed 390x844, 412x915, 915x412, 768x1024 and 1366x768 viewport checks. At 412 pixels wide the test simulated camera permission denial, retry, preview and geolocation confirmation. No physical smartphone or hosted HTTPS camera session was tested.
- The Windows academic verifier checked all five private PDFs, including the encrypted credential document. No deployed login URL was added.
- Gitleaks reported no matches for original history, exported source and staged changes. The original history contains a removed environment file. Never reuse historical development values. The production npm audit reported five high and four moderate findings involving routing, validation, image handling, spreadsheet and HTTP dependencies. Resolve and retest before release.
- GitHub denied workflow creation with the current token. The CI definition remains local pending owner authorization. The draft pull request has no Actions run. No deployment gate has been cleared.
