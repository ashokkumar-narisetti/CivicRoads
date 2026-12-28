# Geographic routing

## Capture and confirmation

On /report, capture a photo or use the development gallery picker. The picker respects VITE_ENABLE_TEST_UPLOAD=false. To explicitly enable gallery selection in a production build set VITE_ENABLE_GALLERY=true before building. Use a secure browser context for camera and GPS. The high-accuracy request times out after 15 seconds. The map opens at world extent with no point selected. A GPS reading shows its accuracy radius and warns above 50 metres. The warning threshold is a UI choice. Routing uses the reported uncertainty even below that threshold.

A pin drag, map click or coordinate edit changes the source to MANUAL_MAP_SELECTION and clears GPS accuracy. Changes to either photo or point clear confirmation. Current location is never inferred from gallery data. A missing map still permits coordinate entry. VITE_TILE_URL defaults to OpenStreetMap tiles. Tile requests disclose the viewed area and network address to the provider. Review capacity, privacy and attribution before production use.

## Spatial decisions

Leaflet uses [latitude, longitude]. Store and import WGS84 GeoJSON as [longitude, latitude]. The server independently validates both numbers, discards client assignment fields and runs routing alongside AI after persistence. The tracking receipt survives either failure. Submission retries reuse the original report, ignoring volatile capture metadata. No automatic reassignment on duplicate submissions.

The service checks active verified shapes only. PostgreSQL derives SRID 4326 geometry from the canonical JSONB using generated columns and GiST indexes. Parameterized ST_Covers includes ring edges. Positive accuracy invokes ST_DWithin in metres on geography, checking edges including holes and adjacent polygons. Plain PostgreSQL uses Turf point-in-polygon and point-to-line distance over validated rings. This fallback scans boundaries and is intended for small datasets. Check jurisdiction data locally before import, especially projection, axis order, gaps, effective dates and shared borders. Split antimeridian crossings before import.

| Condition | Result |
| --- | --- |
| New report or unfinished transaction | PENDING |
| No municipality covers the point, including a hole | UNMATCHED |
| Multiple municipalities cover the point, including a shared edge | AMBIGUOUS |
| One municipality and the accuracy radius reaches an edge | MANUAL_REVIEW |
| One municipality and uncertain or overlapping wards | Keep municipality, require MANUAL_REVIEW or AMBIGUOUS |
| One municipality and no matching ward | Only municipality-wide officers eligible |
| One municipality and one ward | Officer may be municipality-wide or assigned to that ward |
| No eligible officer | NO_OFFICER_AVAILABLE with matched geography |
| Successful selection | ASSIGNED with complaint status unchanged |
| Transaction failure | FAILED if the database is writable, otherwise PENDING |

A point exactly on a single edge is covered when accuracy is absent or zero. GPS metadata is a citizen assertion. Confirmation cannot authenticate where a photo was taken. Historical reports retain their original fields and start unconfirmed. Admin review covers unresolved reports, including those submitted before boundary imports.

## Officer workload and review

Within a READ COMMITTED transaction the service locks the complaint, holds shared locks against boundary edits and locks the matched municipality row. A separate query then sees the preceding committed workload. Active, available OFFICER accounts in scope qualify unless suspended or on leave. Count SUBMITTED, UNDER_REVIEW, ASSIGNED and IN_PROGRESS. Break equal loads by earliest lastAssignedAt, null first, then ID. One transaction updates the officer timestamp, complaint and unique history revision. This municipal assignment never advances the repair lifecycle. AI processing uses a separate claim timestamp.

See [protected endpoints](API_DOCUMENTATION.md) for administrative review. Manual assignment requires an eligible officer, a reason and the current revision. Review superseded geographies and past unassigned reports explicitly after an import. A database outage may require a later administrator action. There is no background retry worker.

## Sources and import

The district pages for [Gundlapochampally](https://medchal-malkajgiri.telangana.gov.in/gundlapochampally-municipality/) and [Medchal](https://medchal-malkajgiri.telangana.gov.in/medchal-municpality/), [ward descriptions](https://gundlapochampallymunicipality.telangana.gov.in/assets/243/2019/12/mediafiles/Gundla_pochampally.pdf) and [Telangana Web GIS](https://tgrac.telangana.gov.in/trac/webgis.php) provide research leads. The review did not establish a current, authoritative polygon dataset for Kandlakoya, Medchal, Gundlapochampally, Kompally or surrounding Hyderabad jurisdictions. No official polygons were imported. Never infer assignment from a name, a tile, a postal address or nearest office.

1. Obtain a current licensed jurisdiction release and verify the issuing authority and date. Confirm that each ward belongs to the specified municipality. Reproject to WGS84. Use a GeoJSON FeatureCollection without CRS overrides. Each Feature needs Polygon or MultiPolygon geometry. Each polygon consists of a closed exterior ring and optional closed hole rings. Each ring contains at least four two-number positions, including the repeated first point.
2. Use [Boundary management](BOUNDARY_MANAGEMENT.md) to map each feature to existing jurisdictions and save a draft. Raw verified upserts are limited to the isolated routing test harness. Validate representative interior, exterior, shared-edge and uncertain points with the [simulator](ROUTING_SIMULATOR.md).
3. Record source evidence, submit, verify and review the impact before activation. Only active operational versions update the existing verified routing geometry. Activation and deactivation serialize with automatic assignment. A separate demo partition only participates in simulation. Display simplification never changes routing coordinates.
4. Each new assignment records municipality and ward boundary versions when available. No boundary action reroutes past complaints. Versions captured before the upgrade retain their original identifiers. Earlier revisions for which the original geometry cannot be established remain unknown.

## Phase 8B postal routing

Phase 8B retains the existing geographical resolver. Submission snapshots either BOUNDARY_BASED or PIN_CODE_BASED, without fallback between them. Postal regions are academic and cannot establish official municipal boundaries. See [the routing path](POSTAL_CODE_ROUTING.md) and [returning to operational coverage](POSTAL_CODE_ROUTING.md#returning-to-operational-coverage).
