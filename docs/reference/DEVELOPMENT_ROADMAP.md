# Development roadmap

1. Phase 1B completed and tested with Supabase and Cloudinary.
2. Phase 2 completed and tested on CPU. Verify CUDA on suitable hardware when available.
3. Phase 3 prototype implemented and tested. Scientific validation and approved pricing remain pending.
4. Phase 4 routing and assignment implemented and tested with synthetic data. Obtain current verified boundary releases, validate known points and provision eligible officers before operational use. See [geographic routing](GEOGRAPHIC_ROUTING.md).
5. Phase 5 authentication and staff authorization completed and tested. Configure production SMTP and run one-time administrator setup before live onboarding.
6. Phase 6 officer workflows completed and tested with isolated jurisdictions and staff.
7. Administrator workflows, reporting and audit integration completed and tested on isolated fixtures.
7A. Performance audit and optimization measured. Track the remaining cold navigation, remote latency and scale risks in PERFORMANCE_AUDIT.md.
8A. Boundary management verified locally. Operational boundaries still need approved source data.
9. Expand scale tests and verify production readiness.

## Phase 8B postal routing

8B. Academic postal routing and independent boundary routing verified locally.

8B.1. [Phase 8B.1 verification](../deployment/SUPABASE_SYNC_8B1.md) confirms Supabase synchronization. Provider capacity, authorized coverage, eligible staff and physical phone testing remain outstanding. Phase 8C has not started.
