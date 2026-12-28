# CivicRoads architecture

The anonymous citizen, officer and administrator routes share a React shell. Each dashboard loads on demand. Authenticated requests use an access token held in memory, a scoped HTTP-only refresh cookie and database-backed session checks. The React query layer coalesces concurrent reads and revalidates protected data after change signals.

Express separates validation and routing from complaint, staff, geography, workflow, assessment and export services. Prisma provides transactions and migrations. PostgreSQL constraints enforce unique PIN ownership, staff identifiers and historical references. PostGIS serves boundary mode. Admin controls and version history are described in [the administrative guide](ADMIN_PORTAL.md).

The citizen request validates and strips image metadata. A random tracking code identifies each submission. A submission fingerprint limits duplicates. The database retains registration independently of inference and assignment. The worker uses leases, retries and review outcomes. Provider requests use a persistent cache and a shared rate gate. The academic district check applies to the local routing worker and simulation. Details appear in [postal routing](POSTAL_CODE_ROUTING.md).

The local launcher serves only the built UI, API, health and randomly named media on loopback by default. The PostgreSQL cluster, signed sessions, mail configuration, storage and CPU service are separate. The normal backend uses Cloudinary. Demo uploads are converted to JPEG and stored in the Windows profile. Treat anyone who has a media URL as able to open that asset. Never use sensitive photos for the presentation.

See [setup](../testing/DEMO_SETUP.md), [live updates](REALTIME_UPDATES.md), [AI](AI_INTEGRATION.md), [assessment](SEVERITY_ASSESSMENT.md) and [cost](COST_ESTIMATION.md).
