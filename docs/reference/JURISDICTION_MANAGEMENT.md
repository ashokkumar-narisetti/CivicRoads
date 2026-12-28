# Administrator guide to demonstration jurisdictions

## Independent setup

1. Use a dedicated, isolated PostgreSQL instance with PostGIS available before migration 0007. Verify that both DATABASE_URL and DIRECT_URL refer to that instance. Never run test commands against Supabase.
2. From the repository root run `npm ci`, `npx prisma migrate deploy --schema packages/database/prisma/schema.prisma` and `npx prisma generate --schema packages/database/prisma/schema.prisma`. Restart the API after migration. The initial configuration is BOUNDARY_BASED. Earlier databases can continue existing routing until authorized upgrades are applied.
3. Use the existing administrator setup from AUTHENTICATION.md. Set NODE_ENV=development and CIVIC_ENV=academic in the isolated backend. Configure an approved provider using [Reverse geocoding](REVERSE_GEOCODING.md). Never enable an academic environment against operational data.
4. Start the existing AI service following AI_INTEGRATION.md. Start `npm run dev -w @repo/api` and `npm run dev -w @repo/web` in separate terminals. Use the existing storage configuration for manual report testing. Automated browser checks substitute memory storage.
5. Sign in at /admin/login. Select an active municipality under Municipalities. Ensure at least one available municipal officer is active, not suspended, not on leave and has no ward restriction.

## Registration and management

- Choose Postal codes from the sidebar or Municipalities. Register PIN accepts an Indian PIN as a string, display name, district, state, existing municipality and reason. Confirm the destination. Register each additional PIN separately.
- A PIN is unique across this academic installation. Search by PIN or municipality. Combine district, state and status filters. All shows the latest version per PIN. History includes superseded records. Export page saves the current filtered page as JSON, up to 20 records.
- Edit replaces metadata while preserving the version linked to past decisions. Deactivate closes a version. Activate creates a new version under the same owner. To transfer an inactive code, reactivate it first.
- Transfer opens an impact summary showing the current municipality, historical version counts, unresolved reports and active orders. Select a different active municipality, enter the reason and check the confirmation. The old version closes in the same transaction as creation of its replacement. No report automatically moves. The new owner receives subsequent resolutions. A queued complaint uses its original routing method and the active mapping at decision time.
- Open Postal codes > Settings or System settings > Jurisdiction routing settings. Review provider configuration, recent results, coverage gaps and officers. Enter a reason and choose Switch to PIN_CODE_BASED. The server requires a configured provider, active mapping and academic installation. Configuration history records each change. Boundary activation requires verified active municipal coverage.
- Test the setup in [Routing simulator](ROUTING_SIMULATOR.md). Submit a road photo with confirmed coordinates. No PIN entry is required. Keep the tracking ID and check the assigned municipality in Track Complaint.

## Review and recovery

Open Postal codes > Review or Assignment review > Postal routing review. Filter by reason. Each record shows its confirmed point, address when available, attempts, pending time and a link to view the point on the map. Open Inspect and assign to use existing eligibility, revision and work-order checks. Document the reason for any manual decision.

For an unregistered PIN, use Register PIN from the review row. After saving, choose Preview unassigned reports. Select the specific idle complaints to retry, enter a reason, submit and refresh. Jobs use the current mapping. A valid cached PIN avoids a redundant provider call. Missing or invalid PINs are looked up again on an explicit retry. Fix an outage, bad provider configuration or unavailable staffing first. For uncertain coordinates, verify the location manually. The existing tracking ID and AI assessment stay intact.

Assignment and review records are protected. Never export precise citizen locations or personal information to demonstrate a jurisdiction. See [architecture and failure handling](POSTAL_CODE_ROUTING.md).
