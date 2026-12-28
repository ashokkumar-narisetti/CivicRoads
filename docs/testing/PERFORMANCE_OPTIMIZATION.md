# Phase 7A implementation

## Runtime database path

The persistent, nonproduction API uses the session pooler on port 5432 when the existing direct URL advertises that port on the same Supabase pooler host. It retains the runtime URL's identity, TLS settings and CA. It defaults to three connections per process unless connection_limit is specified. DB_POOL_MODE=transaction restores the original 6543 behavior. Production retains transaction pooling. No hosted plan, region, database data, RLS rule or production configuration changed. Review the available session capacity before running additional API processes.

The API continues to use the shared Prisma client. Prisma 5.22 relationJoins enables joined nested reads. The middleware checks the unexpired, unrevoked session, active account, role, municipality and ward in one database snapshot on every request. UTC conversions are explicit for timestamp columns. No changes to hashing, JWT verification, CSRF or rotation. The existing interceptor shares pending refresh work. Focus, profile and periodic session checks remain.

The common dashboard path uses one aggregate statement and bounded directory counts. Monetary totals use PostgreSQL numeric arithmetic. Groups and series are calculated over one filtered cohort, with officer scope enforced in SQL. Detailed exports and unusual combined admin filters retain the original record-based path. Paginated admin lists overlap count and data reads. Deep pages select IDs first to avoid doing lateral joins for discarded rows. Migration 0011_complaint_page adds one descending createdAt and ascending id index to support the measured global queue order. It was applied only to isolated fixtures. Generating the Prisma client is required for the joined query strategy.

## Browser behavior

The citizen shell ships independently of staff routes. Each page module loads on demand. Login overlaps loading the destination code with credential checks. The layout remains mounted. Maps, chart plots and receipt tools load only where needed. Chart containers reserve space and use IntersectionObserver to mount plots when visible. Bars do not animate on each remount. The hero asset is preloaded. External fonts load after the page load event. Cloudinary public upload thumbnails in the review queue use constrained transformations with lazy loading. The original remains available for inspection. Report submission shows transfer progress and then processing status.

The existing Axios layer shares concurrent reads. Cleanup cancels requests when the last subscriber leaves. React StrictMode remains active. Search waits for a 170 ms pause. No artificial wait is added to normal page changes. The filter dropdowns share one compact administrator-only lookup response. It lives in memory for 30 seconds at most for reuse, with no persistent browser storage. Every accepted session, logout, cleared identity or successful mutation discards the lookup map. Account, case, assignment, evidence and financial responses are never reused after a page unmount. A warm route must still pass server authorization. The officer bell reads the scoped count on mount, on inbox updates and periodically. The full notification screen also reconciles deadline reminders. The bell may lag new activity until the next refresh.

## Main affected files

- backend/src/env.ts, index.ts, performance.ts and middlewares/auth.middleware.ts.
- backend/src/services/dashboard.service.ts, portal.service.ts, oversight.service.ts, complaint.service.ts and ml.service.ts. The directory, officer and oversight routers consume the optimized paths.
- packages/database/prisma/schema.prisma and migrations/0011_complaint_page/migration.sql.
- frontend/index.html, tsconfig.app.json, src/main.tsx, App.tsx, lib/api.ts, lib/auth.tsx and lib/queries.ts.
- OfficerLayout, officer Portal, Dashboard, ChartPlot and login. Administrator Common, Dashboard, Hotspots, Complaints, Profile and login. Citizen ReportDefectPage.
- Root package scripts, performance harness, sanitized snapshots and performance documentation.

No application dependency added or removed. The existing offline test tools, Edge, Python environment and PostgreSQL were reused. No model, pricing formula, routing algorithm or boundary editor change.
