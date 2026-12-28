# Configuration by trust boundary

| Context | Runtime | Data and routing |
| --- | --- | --- |
| Development | NODE_ENV=development | Local development database, ordinary routing |
| Automated tests | NODE_ENV=test | Disposable loopback databases only |
| Prepared Windows demo | demo/local.cjs | Dedicated civic_demo on port 55491, Windows DPAPI |
| Hosted academic | NODE_ENV=production, CIVIC_HOSTED=1, CIVIC_ENV=academic | New project and explicitly isolated database, no outbound mail |
| Future operations | NODE_ENV=production, CIVIC_HOSTED=1, CIVIC_ENV=operational | Reviewed production configuration and verified rates only |

**Browser** — Every VITE_ value is public. Set VITE_API_URL=/api, VITE_ACADEMIC=1 for the demo, VITE_REPORT_TIMEZONE=Asia/Kolkata and an authorized VITE_TILE_URL. Keep VITE_ENABLE_GALLERY disabled. Enable VITE_ENABLE_TEST_UPLOAD only for supervised academic testing. Verify the camera and test picker separately. Rebuild to change public values.

**API** — FRONTEND_URL must be the exact HTTPS browser origin without a trailing slash. FRONTEND_ORIGINS accepts a comma-separated list of additional trusted origins. COOKIE_SECURE=true. Configure JWT_SECRET and AI_SERVICE_TOKEN independently with at least 32 random bytes. ACCESS_TOKEN_SECONDS and REFRESH_SESSION_DAYS set session lifetimes. Never reuse local signing keys. TRUST_PROXY_HOPS=1 is appropriate only behind exactly one trusted edge which replaces forwarding headers. Check client IP and rate limiting through both the rewrite and direct API path. Leave at zero until the chain is verified.

**Data** — Set DATABASE_URL for runtime and DIRECT_URL for migrations. Use TLS with sslmode=require and the project CA, supplied via SUPABASE_CA_PATH and the Prisma sslcert parameter on the direct connection. Limit the runtime connection pool and use transaction mode on port 6543, session mode on 5432 for migrations. Set DEMO_PROJECT_REF and PROTECTED_PROJECT_REF from independently verified project settings. Both connections must resolve to the demo reference and the same explicitly selected database. Use separate limited runtime permissions and an administrative migration identity.

**Media and AI** — CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET belong to a dedicated test account. ML_SERVICE_URL is the private HTTPS prediction endpoint ending in /predict. ML_TIMEOUT_MS defaults to 12000. Match the API token on the AI server. Set AI_ENV=academic-hosted only on the isolated academic service. AI_ENV=hosted disables sample pricing. Mount AI_MODEL_PATH read-only. AI_ASSESSMENT_CONFIG may select demo.json in academic mode. Verify the configuration version returned by the API. Keep stock thresholds.

**Jobs and external services** — Set RECOVER_AI=1 to recover interrupted claims. ROUTING_WORKER=external requires a separately running worker. Configure GEOCODER_URL, GEOCODER_AGENT, GEOCODER_TIMEOUT_MS, GEOCODER_TTL_SECONDS and GEOCODER_CACHE_VERSION. Only set PUBLIC_OSM_POLICY_ACCEPTED after verifying the provider policy and an identifiable agent. Keep SMTP_HOST unset on demo deployments. For operations provision SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and EMAIL_FROM through a verified provider and test recovery privately.


## Supabase identity gate

A distinct Supabase project provides the isolation boundary. The [standard connection examples](https://supabase.com/docs/guides/database/connecting-to-postgres) use postgres. A custom name is optional on a dedicated project. DEMO_DATABASE_NAME defaults to civic_demo and the original Windows loopback requirements are unchanged.

Only for an independently verified empty free project, compare the dashboard project ID with the protected connection and the intended demo project. Verify that the direct and pooler identities agree, no application tables or records are present and TLS is enabled. Never use an existing application project. For the default database option, an owner must create a private academic.demo_identity table in the new project containing exactly one project_ref text row with that project's actual ID. Revoke access from public, anon and authenticated roles. Grant only schema usage and marker read access to the trusted runtime role. Enable row security and authorize that role as needed. Do not expose this schema via the Data API.

Set DEMO_DATABASE_NAME=postgres for provisioning, API and worker, with both URLs pointing to /postgres. The cloud preflight, API and worker check the marker. Missing or mismatched identity fails closed. Do not change the protected project settings or install the marker there. These checks have local synthetic coverage only. Verify them against the new project before release.
