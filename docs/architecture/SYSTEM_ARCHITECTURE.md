# System architecture

Vite builds three role-specific React experiences. Express validates contracts shared through packages/shared. The staff API verifies signed access tokens and current session state. Rotating refresh cookies stay on the same browser origin through the API rewrite. Municipality and assignment checks apply on the server.

PostgreSQL stores the complaint, spatial jurisdiction, versioned postal mappings, lifecycle history, assignments, notifications and work orders. Legacy contact data remains private. PostGIS indexes support containment and overlap checks. The academic directory provides village lookup and PIN coverage. PIN 501401 maps to a demonstration zone. A postal address alone cannot establish legal municipal jurisdiction.

The upload path validates one photo, removes metadata, uploads it and commits a complaint with a submission hash. Analysis and routing can proceed independently. AI uses an atomic claim and timestamp to prevent conflicting writes. With RECOVER_AI enabled, the worker periodically reads old pending or interrupted claims and retrieves matching Cloudinary IDs from a fixed host. Completed failures require an explicit retry. Investigate persistently inaccessible images. Recovery fetches share the embedded worker and can delay routing.

Routing jobs persist in the database with leases and retries. Geocoder throttling and cache validity limit repeated calls. Missing, conflicting or inactive mappings require review. The web process can run the worker or hand it off to a separate process. Idle hosts suspend polling. Clients poll for updates while active. Validate simultaneous sessions and crash recovery before promising delivery times.

The model is read-only and separate from the Node image. Use one inference worker, private transport and a service credential. The detector checks the approved digest and enforces concurrency controls. See [severity](../reference/SEVERITY_ASSESSMENT.md), [cost](../reference/COST_ESTIMATION.md) and [routing](../reference/POSTAL_CODE_ROUTING.md).
