# Configuration by trust boundary

| Context | Runtime | Data and routing |
| --- | --- | --- |
| Development | NODE_ENV=development | Local development database, ordinary routing |
| Automated tests | NODE_ENV=test | Disposable loopback databases only |
| Prepared Windows demo | demo/local.cjs | Dedicated civic_demo on port 55491, Windows DPAPI |
| Hosted academic | NODE_ENV=production, CIVIC_HOSTED=1, CIVIC_ENV=academic | New project and dedicated civic_demo database, no outbound mail |
| Future operations | NODE_ENV=production, CIVIC_HOSTED=1, CIVIC_ENV=operational | Reviewed production configuration and verified rates only |

**Browser** — Every VITE_ value is public. Set VITE_API_URL=/api, VITE_ACADEMIC=1 for the demo, VITE_REPORT_TIMEZONE=Asia/Kolkata and an authorized VITE_TILE_URL. Keep VITE_ENABLE_GALLERY disabled. Enable VITE_ENABLE_TEST_UPLOAD only for supervised academic testing. Verify the camera and test picker separately. Rebuild to change public values.

**API** — FRONTEND_URL must be the exact HTTPS browser origin without a trailing slash. FRONTEND_ORIGINS accepts a comma-separated list of additional trusted origins. COOKIE_SECURE=true. Configure JWT_SECRET and AI_SERVICE_TOKEN independently with at least 32 random bytes. ACCESS_TOKEN_SECONDS and REFRESH_SESSION_DAYS set session lifetimes. Never reuse local signing keys. TRUST_PROXY_HOPS=1 is appropriate only behind exactly one trusted edge which replaces forwarding headers. Check client IP and rate limiting through both the rewrite and direct API path. Leave at zero until the chain is verified.

**Data** — Set DATABASE_URL for runtime and DIRECT_URL for migrations. Use TLS with sslmode=require and the project CA, supplied via SUPABASE_CA_PATH and the Prisma sslcert parameter on the direct connection. Limit the runtime connection pool and use transaction mode on port 6543, session mode on 5432 for migrations. Set DEMO_PROJECT_REF and PROTECTED_PROJECT_REF from independently verified project settings. Both connections must resolve to the demo reference and database. Use separate limited runtime permissions and an administrative migration identity.

**Media and AI** — CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET belong to a dedicated test account. ML_SERVICE_URL is the private HTTPS prediction endpoint ending in /predict. ML_TIMEOUT_MS defaults to 12000. Match the API token on the AI server. Set AI_ENV=academic-hosted only on the isolated academic service. AI_ENV=hosted disables sample pricing. Mount AI_MODEL_PATH read-only. AI_ASSESSMENT_CONFIG may select demo.json in academic mode. Verify the configuration version returned by the API. Keep stock thresholds.

**Jobs and external services** — Set RECOVER_AI=1 to recover interrupted claims. ROUTING_WORKER=external requires a separately running worker. Configure GEOCODER_URL, GEOCODER_AGENT, GEOCODER_TIMEOUT_MS, GEOCODER_TTL_SECONDS and GEOCODER_CACHE_VERSION. Only set PUBLIC_OSM_POLICY_ACCEPTED after verifying the provider policy and an identifiable agent. Keep SMTP_HOST unset on demo deployments. For operations provision SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and EMAIL_FROM through a verified provider and test recovery privately.
