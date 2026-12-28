# Pre-deployment stabilization

## Dependency review

Both npm audit scopes initially reported 5 high and 4 moderate package findings. The table counts affected packages, including inherited advisories. All are runtime dependencies. The full audit added no development-only findings. A clean npm ci, full audit and production-only audit with the updated lockfile returned zero known findings. The result covers the registry advisories available during the audit.

| Dependency path | Installed → tested | Exposure and resolution |
| --- | --- | --- |
| API → exceljs (direct, high) | 4.4.0 → 4.4.0 | The report writer inherits unzipper and uuid findings. Kept the workbook API and overrode only those children. Avoid the suggested downgrade to ExcelJS 1.x. |
| API → exceljs → unzipper (transitive, high) | 0.10.14 → 0.12.5 | [Archive path traversal](https://github.com/advisories/GHSA-2756-j7rr-9464). No untrusted spreadsheet extraction in the report export path. Pin the fixed version and retest exports. |
| API → exceljs → uuid (transitive, moderate) | 8.3.2 → 11.1.1 | [Caller-provided buffer bounds](https://github.com/advisories/GHSA-w5hq-g745-h8pq). The app does not supply such buffers. Use the patched CommonJS-compatible line. |
| API → express (direct and rate limiter peer, moderate) | 4.22.2 → 4.22.3 | Inherited qs risk. Align the peer copy as well as the main dependency to avoid retaining a vulnerable parser. |
| API → express → qs (transitive, moderate) | 6.15.5 → 6.16.3 | [Buffer handling](https://github.com/advisories/GHSA-4mjr-xmp4-gh2g) and [comma serialization](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw). Query data is untrusted, though the reported stringify options are not directly used. Deduplicate to 6.16.3. |
| Web → react-router-dom (direct, moderate) | 6.30.6 → 7.18.8 | Browser routing inherits router advisories. Upgrade both packages together and verify browser navigation. |
| Web → react-router-dom → react-router (transitive, high) | 6.30.6 → 7.18.8 | [Link redirects](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6), [redirect normalization](https://github.com/advisories/GHSA-7m2v-44vx-v55w), [path matching](https://github.com/advisories/GHSA-x8j4-g9rr-8j87) and [SSR hydration](https://github.com/advisories/GHSA-337j-9hxr-rhxg). Browser paths matter here. SSR hydration is unused. |
| API → sharp (direct, high) | 0.34.5 → 0.35.6 | [libvips](https://github.com/advisories/GHSA-f88m-g3jw-g9cj), [libheif](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c) and [librsvg](https://github.com/advisories/GHSA-wq5f-xc86-pv6w). Public uploads reach the native decoder. Restrict formats and dimensions and use the patched native binaries. |
| API and shared → zod (direct, high) | 3.25.76 → 4.6.7 | [Oversized constrained collections](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Boundary submissions include arrays. Retain request size limits and update record validation and issue handling for v4. |

Use Node 22 for deployment. Follow lockfile updates with npm ci, npm audit, npm audit --omit=dev and the complete quality suite. Review the ExcelJS overrides when an upstream version adopts compatible patched dependencies. The audit covers npm packages only. Private model and Docker verification remain separate.

## CPU inference and concurrency

The earlier run recorded FAILED on two rows without recording the upstream status or elapsed time. A historical cause cannot be proved from that evidence. The old detector waited five seconds for its lock. Before the lock, each caller could decode a full-size image. The API has its own 12-second default deadline. The baseline passed ordinary simultaneous traffic. Under controlled contention the old service returned HTTP 503 to the second caller after 5.23 seconds, independently of the API deadline.

The revised service initializes one detector and warms it before reporting ready. A single ASGI worker admits one active prediction and four waiting requests before parsing their photos. The queue timeout is nine seconds. Excess traffic gets HTTP 503 with Retry-After. The detector lock still protects the model. Multipart files are per request, no shared output path is written, and decoded arrays are request-local. Keep one Uvicorn worker. Multiple replicas have independent limits and models.

The controlled test delayed one real model call by 5.3 seconds. Five admitted calls returned 200. The excess request returned 503, readiness remained responsive and a later call succeeded. The API persists the complaint before inference. Failed analysis can be retried through the existing idempotent submission path. Routing uses independent persistent claims.

### Single-process Windows results

Two authorized photos with different detection counts, one burst per level. Time is wall-clock HTTP latency. CPU is average process CPU seconds per wall second across cores. Sampled peak is working set, not container memory. The first request is included. Startup and load varied between runs, so timing changes cannot be attributed solely to the queue.

| Simultaneous | Baseline peak MiB | Updated successes | Error rate | Updated latency ms | Updated peak MiB | CPU cores |
| ---: | ---: | ---: | ---: | --- | ---: | ---: |
| 1 | 411.1 | 1/1 | 0% | 167 | 436.2 | 7.12 |
| 2 | 456.2 | 2/2 | 0% | 145, 288 | 448.8 | 7.80 |
| 3 | 498.9 | 3/3 | 0% | 149, 317, 432 | 452.1 | 7.27 |
| 5 | 548.6 | 5/5 | 0% | 142, 262, 415, 587, 769 | 454.0 | 6.67 |

Baseline readiness took 18.83 s with 355 MiB idle. The warmed service took 8.54 s with 417 MiB idle. The second run used OMP_NUM_THREADS=1 and MKL_NUM_THREADS=1. Native libraries still used multiple cores. The local probe checked stable detection results per image and observed one inference process. No weights or formulas were changed.

Run performance/capacity.py and performance/contention.py with the Windows AI virtual environment and local authorized samples. The latter intentionally holds the model critical section on an isolated TestClient. Use PROBE_DIR to point at the original ai-service source for comparison. The citizen integration suite uses local PostGIS, simulated image storage and real model inference. Its five distinct submissions plus one duplicate must yield five persisted reports, correct detection counts and at most one assignment history row per report. A separate assigned-jurisdiction test exercises concurrent assignment and retries.

## Local regression results

Both builds, Prisma validation and lint completed. Lint reported 32 warnings and zero errors. All 82 isolated backend tests passed serially and again with four test files in parallel using node demo/regression.cjs --parallel. Neither run skipped tests. The AI suite passed all 16 tests. The missing-checkpoint case deliberately checks failed readiness. The local academic verifier validated five PDFs. Both staff roles signed into the rebuilt app. Five emulated viewports passed, including simulated permission denial, camera retry, preview and GPS confirmation. Physical-device and public HTTPS testing remain pending.

## Hosting and readiness

Docker Desktop, the Docker engine CLI, Podman and installed WSL were unavailable on the verification host. No image size, Linux startup, cgroup CPU or RAM, container health or restart measurement is available. A provisional AI test target is 2 GiB RAM and two vCPUs for one worker. A 50-megapixel image alone can require about 143 MiB for one decoded RGB array, with additional decoder, annotation and inference buffers. Test the API separately starting at 1 GiB and one vCPU. These are test reservations, not measured minimums or authorization to provision paid services.

Before release, build both Dockerfiles on a trusted Docker host, mount the private checkpoint read-only, measure image sizes and container RSS/CPU, and repeat the bursts including maximum supported image sizes. Confirm unauthorized requests, readiness while busy, graceful restarts, database reconnection and assignment recovery. Require headroom under the actual provider limit and retest the 12-second API deadline at the intended CPU quota. Check available workspace hours before scheduling. Keep the pull request in draft until CI on its head revision and all release checks pass.
