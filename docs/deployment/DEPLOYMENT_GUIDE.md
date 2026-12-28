# Controlled deployment

**Current state** — No hosted rollout or cloud test has been verified. Keep all provider auto-deploys off. Use a reviewed commit from the intended repository. Run the checks below on a clean export. Keep credentials in provider settings, never in build logs or source.

## Capacity and cost gate

Target monthly spend is $0. No payment details, trial conversion, paid disks, background worker plans or additional compute are authorized. Confirm each account has a free allocation, a hard stop on overage and sufficient remaining capacity before creating resources.

- [Render Free](https://render.com/docs/free) shares 750 instance hours per workspace per month and suspends idle web services after 15 minutes. Expect cold starts. Run the embedded worker on this tier. A guaranteed always-on worker requires a separately approved host. Never use synthetic keep-alive traffic.
- Check [Vercel Hobby](https://vercel.com/docs/plans/hobby) eligibility and limits before connecting this academic project. Validate proxy upload size and timeout with a real test image.
- [Supabase Free](https://supabase.com/pricing) lists 500 MB database capacity. Check project slots, pause policy, network egress and backup arrangements. Verify Cloudinary quotas separately. Do not transfer real citizen photos.
- Local Windows peak memory does not demonstrate a safe container fit. Allow space for the OS, library imports, simultaneous uploads, decoded images and cold starts. Require a private zero-billing CPU host with a protected model mount. If unavailable, present the prepared Windows demo offline.

## Release procedure

1. Confirm the owner has authorized model use and reviewed [Ultralytics terms](https://www.ultralytics.com/license). Resolve dependency findings. Check GitHub CI on the exact revision and run the trusted local suite. No automatic promotion is configured.
2. Create a separate free Supabase project only after the billing check. Provision an empty civic_demo database there with PostGIS support. Verify the database accepts both required connection modes. Stop if custom databases are unsupported. Never rename or repurpose the protected database. Check privileges, TLS identity and the project references. Configure [environment settings](ENVIRONMENT_CONFIGURATION.md).
3. Apply reviewed SQL through Prisma migrate deploy once using a migration identity. Never use schema reset or db push. On the prepared Windows host, `node --require tsx/cjs demo/setup.cjs setup --cloud` uses explicit process environment, applies pending migrations and seeds the academic directory. Run only against the dedicated empty schema after verifying FRONTEND_URL. It requires the local pg helper under .cache/acceptance, PyMuPDF and Windows DPAPI. The cloud vault is distinct from the local vault. Verify with `node --require tsx/cjs demo/setup.cjs verify --cloud`. Check migrations, PostGIS, indexes, constraints, row security and denial of anonymous access including academic.directory. Confirm sample contacts cannot receive mail. Test 501401 assignment. Never import production rows.
4. Build `docker build -t civicroads-ai ai-service` on an authorized private host. Mount best.pt at /run/secrets/best.pt. Keep ingress restricted to the API. Confirm /ready, /health, an unauthorized 401 and a real prediction using the configured service token. Measure image size with docker image inspect, cold and peak memory with docker stats. Reject the host on memory pressure or missing private storage.
5. Build `docker build -t civicroads-api .` at the repository root. Review render.yaml and select the approved branch and free web service. Bind the assigned PORT. Configure HTTPS at the edge. Check /health for liveness and /ready for database access. Confirm an invalid origin cannot perform staff requests. For a separately authorized worker use `npm run worker -w @repo/api` and set ROUTING_WORKER=external on the API. Confirm a pending job survives process replacement and is assigned only once.
6. In a clean source export set API_ORIGIN to the verified HTTPS Render origin. Run `node scripts/vercel-config.cjs` to produce vercel.json before Vercel upload. Use the repository root, npm ci, generate the database client, build @repo/web and publish frontend/dist. Configure only public Vite settings. Use the verified browser origin in the API. Check SPA refresh, immutable hashed assets, no API caching, refresh-cookie rotation, CSP and HTTPS redirects. Ensure no direct inference URLs or secrets appear in the bundle.
7. Follow the [acceptance matrix](../testing/DEPLOYED_TESTING_REPORT.md). Record actual URLs and revision privately until verified. Publish only verified entry points. Regenerate private credential documents only after confirming both login routes.

## Release controls

The CI definition uses disposable PostGIS on the runner and model-independent Python tests. Private inference and staff fixtures remain on a trusted local host. Keep workflow permissions read-only. Review failures and run the full quality command before approving a manual deployment. Roll back using the [recovery procedure](ROLLBACK_GUIDE.md).
