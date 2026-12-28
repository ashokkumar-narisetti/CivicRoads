# Running the benchmarks

## Setup

Use the repository workspace dependencies with Prisma Client generated, Edge, the existing playwright-core installation under .cache/acceptance/node_modules and the local CPU inference service at 127.0.0.1 port 8000. Use only a disposable loopback PostgreSQL cluster supporting the existing migrations. Create a dedicated empty database named perf7 on 127.0.0.1 port 55472. Supply DATABASE_URL and DIRECT_URL through the process environment. The harness checks the database name, loopback host and port before connecting. The local role needs permission to create fixture databases. Never point a performance command at a hosted application database.

The harness creates or reuses perf7_100, perf7_1000 and perf7_10000. Those databases are reserved exclusively for tests. It rotates generated test credentials and reuses deterministic IDs without deleting complaints. It starts the API on 3117, Vite on 4177 and preview on 4178, all on loopback. Run from the repository root.

- npm run perf:baseline builds and writes a new reference pair without overwriting the original before measurements.
- npm run perf:test builds and measures current results against the saved optimized after snapshot. Set PERF_STRICT=1 to fail on warnings in a controlled runner. Keep the default warning mode on variable machines.
- npm run perf:report compares before with after and regenerates [the full table](../../performance/before-vs-after.md) and JSON.
- node performance/report.cjs reference current compares independently collected snapshots.
- npm run analyze:bundle builds and reports initial scripts and module preloads, raw and gzip.
- Run performance/inference.py with the project Python environment and existing local road photo for stage timings.
- Read-only remote probes are separate. After building the API, node performance/remote.cjs uses its configured TLS pooler. Set DB_POOL_MODE=transaction for the original port. The --session flag selects the session comparison. These probes update the corresponding remote JSON. Do not use them as CI gates.

## Method and interpretation

Three new Edge contexts per mode. Each visits the citizen flow and authenticated portals and returns to dashboards, with explicit session restores. Initial navigation is browser-cold, the API and model can already be warm. Repeat visits within each context reuse assets. Each operation waits for a destination marker and outstanding local API calls plus paint frames. This includes automation, polling and scheduling overhead. The first DOM mutation followed by an animation frame estimates feedback. It is not field INP. The eight-character search includes typing and debounce. Browser waterfalls store sanitized paths and relative starts and durations. Each database operation has one untimed warmup and five measured runs per size. The last-page benchmark uses an offset. Results in milliseconds show min, mean, median and max. P95 appears only for 20 or more samples.

The historical before run used Vite development serving after a programmatic production build. The Vite process inherited production React behavior and returned no React Profiler events. The final harness explicitly sets development mode before starting Vite. Use pre-charts.json for a comparable instrumented development run before chart deferral. Treat the original development columns as diagnostic only. Production is the main comparison. Historical runs allowed external asset requests. Future runs block HTTPS in the browser by default to avoid depending on network conditions. Set PERF_ALLOW_NETWORK=1 only to repeat the historical setting. Variability in external fonts and tiles affects visual timing.

PERF_LOG=1 enables correlated, development-only API logs and Server-Timing. Only route templates, method, counts, bytes and timings are included. Handler wall time includes services and database calls. Prisma durations include transport, queueing and decoding and can overlap. They are not additive. Counts are Prisma operations, not PostgreSQL statement counts. SQL events are separately summarized in the isolated scale runs. VITE_PERF=1 enables React Profiler measurements for development builds. The JSON contains no headers, cookies, request bodies, row values or SQL parameters.

The runner warns on median budget misses, relative regressions above a noise allowance, increases in duplicate requests, refreshes, aggregate database operations, JS bundle growth beyond 350 KB and substantial memory growth. Memory is sampled, not a leak proof. For CI, provision the local services and Edge, record a same-machine reference and compare current results under identical settings.
