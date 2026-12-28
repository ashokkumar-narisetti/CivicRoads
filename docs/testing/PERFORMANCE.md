# Phase 8B performance

## Measurements on isolated local databases

The standalone postal benchmark used 20 samples per operation with the Prisma query event counter. Times are milliseconds. P50 and P95 use sorted observations 10 and 19. SQL counts are observed client statements per operation on the last iteration, including transaction control when emitted. The fixture-only helper clears the test rate slot before each deliberate miss. No public provider received benchmark traffic.

| Operation | P50 | P95 | SQL statements |
| --- | ---: | ---: | ---: |
| Active mapping with municipality | 1.65 | 2.56 | 1 |
| Reverse geocoding cache hit | 1.44 | 2.85 | 1 |
| Reverse miss including loopback HTTP | 11.43 | 14.55 | 6 |
| Provider request and normalization within miss | 3.85 | 4.96 | 0 |
| Synthetic database complaint insert with enqueue trigger | 3.27 | 5.20 | 1 |
| Cached worker through no-officer decision | 29.99 | 37.46 | 17 |
| Combined insert and routing | 33.52 | 41.08 | 18 |

The worker benchmark used the transferred mapping without eligible staff. It excludes browser upload, inference and network storage. There were 20 controlled HTTP calls for 20 uncached lookups and none for warmed routing. With the full backend suite and production build running together, the final 20-sample combined result rose to 99.30 ms P50 and 173.00 ms P95. Local contention matters. These samples cannot predict Supabase latency.

In one Edge run, opening the postal page took 138 ms from link click to visible empty list. Submit-to-receipt observations were 282 ms for assigned, 264 ms for unregistered, 404 ms for provider failure and 405 ms for boundary mode. These include local CPU inference, simulated GPS, memory storage and a separate location preview completed before the submit click. Four fixture calls covered three postal submissions, one recovery retry and a boundary report. A successful cached postal assignment logged 78 ms from worker start to decision. These individual samples are too few for percentiles.

## Constraints

The production bundle (private local artifact) measured 288,248 initial JS bytes and 95,325 gzip, up 180 bytes and 53 gzip from Phase 8A. The postal route and map remain lazy. Directory reads use the existing request cancellation and search debounce. Indexed PIN lookup is independent of the geocoding cache. History, settings and review queries are bounded. Mapping counts are computed by a single SQL query. Navigation never reverse-geocodes a location. The worker uses a two-second poll with a partial unique ownership index and indexed scheduling. A public provider's one-request-per-second limit remains a hard throughput constraint. No production-scale claim is made.

## Phase 8B.1 Supabase measurements

[Phase 8B.1 verification](../deployment/SUPABASE_SYNC_8B1.md) compares five samples per operation against local PostgreSQL. Hosted boundary workspace and simulation medians were 2047 and 2351 ms. These are service measurements excluding browser rendering and HTTP middleware.

## Local academic verification, 27 December 2026

See [measured login and data service comparisons](FINAL_PROJECT_REPORT.md). Run npm run demo:benchmark on an idle demo. It consumes eight login attempts per role. Respect the 15 minute rate window. The endpoint samples and dashboard timings have different scopes.
