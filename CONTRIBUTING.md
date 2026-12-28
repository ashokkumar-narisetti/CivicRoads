# Contributing

Start from current main on a topic branch. Install from the lockfile and use disposable PostGIS databases. Keep credentials, photos, test results with identifiers, model weights and generated reports outside Git. Use synthetic fixtures.

Before review run lint, builds, Prisma validation and applicable tests described in the README. Document skipped tests. Include migration scope, access-control effects and a rollback plan. Confirm the staged diff and run Gitleaks with redaction. Submit a pull request and wait for review and passing checks before release. Keep protected credentials out of fork builds.
