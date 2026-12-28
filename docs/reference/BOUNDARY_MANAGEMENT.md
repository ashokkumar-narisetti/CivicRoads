# Boundary management

## Start in an isolated installation

Use a migrated PostgreSQL database with PostGIS available before migration 0007. Check both database URLs point to the same isolated database. Run the API as the backend role with access to the RLS-protected tables. Keep credentials outside version control. Do not apply these migrations to Supabase without explicit approval.

1. From the repository root run `npx prisma migrate deploy --schema packages/database/prisma/schema.prisma` with the isolated URLs, then `npx prisma generate --schema packages/database/prisma/schema.prisma`.
2. Run `npm run dev -w @repo/api` and `npm run dev -w @repo/web` in separate terminals. Use the configured administrator login at `/admin/login`. For an empty local installation follow the existing administrator provisioning procedure in AUTHENTICATION.md.
3. Under Municipalities select an existing active municipality. Open **Boundary management** in the sidebar or at `/admin/boundaries`. Select that municipality and optionally one of its wards. Selecting another target clears the current drawing. Save first.
4. Keep academic work in **Demo / simulation only**. Both administrator-defined and official versions share operational coverage. Official requires a reference and document date before submission. Classification describes the source, verification records a separate human decision. Never infer authority from a basemap.
5. Use Find with a place name or latitude, longitude. Locate me needs browser permission and a secure context. Verify coordinates independently when tiles fail. Use the full screen toggle for more space. The legend controls active city, ward and demo layers. Zoom in when the viewport exceeds 100 records.

## Draw, edit and review

- In **Draw**, click vertices in order. The closing segment is automatic. Drag a blue vertex, click a midpoint plus to insert, or turn on Remove vertex and click a vertex. Finish removal to resume drawing. Undo and Redo retain up to 40 drawing changes. Cancel editing discards the current drawing.
- Use Add hole for exclusions within the selected polygon. Add part creates a separate polygon. Select a ring before editing it. Delete ring removes an exterior and all its holes, or just the selected hole.
- Choose Validate and preview. Inspect the exact outline, geodesic area and perimeter below the map. Purple shows the proposal, dashed slate shows the comparison footprint and red shows conflicting jurisdictions. Demo outlines are dashed amber. Shared edges are allowed. Resolve crossings, invalid holes and overlapping parts yourself. No silent repair.
- Supply a description and modification reason of at least three characters each. Include the release reference and document date where available. Save as draft. Valid geometry with jurisdiction conflicts can stay in draft for simulation. It cannot advance while conflicts persist.
- In **History**, open the version, enter fresh review remarks and choose SUBMIT, then VERIFY after checking evidence, then ACTIVATE after reading the impact and confirming. The same administrator can perform these steps. Follow any local independent-review procedure. Activate the parent before its wards.
- Review counts for confirmed points, unresolved reports and open work orders. Reports inside counts the proposed geometry, or current coverage for deactivation. Unresolved reports and orders use the union of footprints. Changed points count differences in coverage, not guaranteed changes of officer. The directory lists active wards and officers registered in scope, including municipality-wide officers for a ward. Eligibility is calculated separately in the simulator.
- Activation retires the prior active version of the same jurisdiction and environment. Deactivation removes the entire selected footprint. Resolve active child coverage first. If another change makes the impact stale, reload the version and review again. Archive only non-active versions.
- For a comparison with another historical version, check one version and open a different version of the same target. Choose Compare with checked version, then Reload impact to return to the current activation baseline. For rollback open the previous version and choose Edit or restore as new draft. Preserve the original coordinates or make deliberate changes, enter a new reason and repeat validation and approval. The old version and assignments stay intact.

## Providers and limits

VITE_TILE_URL and VITE_TILE_ATTRIBUTION control the editor tile template and trusted provider attribution. Defaults use OpenStreetMap. VITE_GEOCODER_URL accepts a separate non-public Nominatim-compatible search endpoint. Phase 8B routes public place search through the server provider gate. See REVERSE_GEOCODING.md. Find sends explicit text searches only, with a short cooldown. Coordinate pairs stay local. Searches disclose the search text and tile requests disclose the viewed area. Use an appropriately licensed provider for production volume.

See [import and export](GEOJSON_IMPORT_EXPORT.md), [simulation](ROUTING_SIMULATOR.md), [API](API_DOCUMENTATION.md) and [verification](../testing/TESTING_REPORT.md).

## Phase 8A delivery record

| Major feature | Classification | Verification |
| --- | --- | --- |
| Administrator navigation, map drawing, dragging, insertion, removal, undo, redo, holes, fullscreen toggle and responsive layout | COMPLETED AND TESTED | Edge at desktop and tablet widths |
| Multipart geometry and holes, topology checks, geodesic measures, administrative boundaries and shared edges | COMPLETED AND TESTED | PostGIS and API integration. Multipart drawing itself was not separately exercised in Edge. |
| Import, file validation, mapping and selected export | COMPLETED AND TESTED | Edge round trip, conflicting file fixtures and multi-version API export |
| History, comparison, audit, impact review, verification, activation, deactivation and rollback | COMPLETED AND TESTED | Local database and API, including concurrent requests. Edge covered activation and historical comparison. |
| Read-only simulator, eligibility, workload and demo isolation | COMPLETED AND TESTED | Local fixtures and Edge active versus draft |
| Authorization, migration, earlier workflows and performance checks | COMPLETED AND TESTED | Local tests and [measured results](../testing/TESTING_REPORT.md) |
| Physical GPS, live text-geocoder reliability and production-scale latency | IMPLEMENTED BUT UNVERIFIED | Simulated browser geolocation and search response, real map tiles and local timings only |
| Live Supabase migration | VERIFIED | [Phase 8B.1 verification](../deployment/SUPABASE_SYNC_8B1.md) covers migrations through 0013. |
| Official datasets, academic demonstration zones and new live accounts | NOT IMPLEMENTED | Deliberately outside Phase 8A |

The application reuses React Leaflet, Leaflet, the portal request and auth stack, shared Zod, JSTS, Prisma, the existing assignment selector and routing decision, and PostGIS. [Geoman Free package metadata](https://raw.githubusercontent.com/geoman-io/leaflet-geoman/develop/package.json) was evaluated for its MIT license and Leaflet peer compatibility. Existing Leaflet handlers and draggable markers keep the editable coordinates and undo history in React without an additional editing dependency. No application package was added. Local test tooling used the embedded Windows PostgreSQL 17 package and the [PostGIS Windows distribution](https://download.osgeo.org/postgis/windows/pg17/) under ignored .cache/gis8 because the earlier test runtime lacked PostGIS.

### Created files

- frontend/src/pages/admin/Boundaries.tsx and CoverageMap.tsx
- backend/src/routes/boundaries.routes.ts and backend/src/services/coverage.service.ts
- packages/shared/src/schemas/boundary.ts and packages/database/prisma/migrations/0012_boundaries/migration.sql
- backend/tests/boundaries.test.ts and boundaries.browser.cjs
- BOUNDARY_MANAGEMENT.md, ROUTING_SIMULATOR.md and GEOJSON_IMPORT_EXPORT.md
- performance/phase8a-bundle.json, phase8a-editor.png, phase8a-tablet.png and phase8a-conflict.png

### Updated files

- frontend/src/App.tsx, components/admin/AdminLayout.tsx and pages/admin/Officers.tsx under frontend/src
- backend/package.json and backend/src/index.ts, import-boundaries.ts, middlewares/error.middleware.ts, routes/admin.routes.ts and routes/directory.routes.ts
- backend/src/services/assignment.service.ts, boundary.service.ts, jurisdiction.service.ts and portal.service.ts
- packages/database/prisma/schema.prisma and packages/shared/src/index.ts
- GEOGRAPHIC_ROUTING.md, MUNICIPALITY_MANAGEMENT.md, ADMIN_PORTAL.md, DATABASE_SCHEMA.md, API_DOCUMENTATION.md, SECURITY.md, TESTING_REPORT.md, PROJECT_STATUS.md and DEVELOPMENT_ROADMAP.md

The editor and postal management screens passed isolated browser checks. Live routing still needs reviewed geographic data, staff and scale checks.
