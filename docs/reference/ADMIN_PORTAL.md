# CivicRoads administrator portal

Use /admin/login with an existing active administrator. The first administrator can be provisioned once by the trusted operator described in [authentication](AUTHENTICATION.md). No public registration is available.

## Daily review

1. Open Dashboard for submitted, open, reviewed, repair-assigned, completed and rejected complaints. Dates filter submissions in the reporting time zone. Directory totals always describe the current system.
2. Open Reassignment for unresolved routing, or use Show all complaints for transfers. Open a tracking code to inspect coordinates, accuracy, landmark, photo, boxes and the routing reason. Leave the record unchanged when the location or eligible authority is uncertain.
3. Choose an active municipality and optional ward. Only available, active municipal officers covering that jurisdiction can receive the case. Review workloads, enter a reason and confirm the preview. An order in progress requires explicit preservation and the same municipality and ward. The previous officer loses complaint access. Both officers receive inbox updates.
4. Work orders uses assignment dates. Select a complaint to inspect instructions, team, measurements, evidence, assessment history, internal notes and timeline. Officers remain responsible for verification and repair transitions.

## Interpretation

Resolution rate is completed divided by total submissions in the selected cohort. Average resolution runs from submission to recorded completion. Repair hours start at order assignment. Overdue means open past the expected date. The unassigned trend groups currently unassigned complaints by submission date. Map circles group coordinates rounded to three decimals and do not define a jurisdiction.

Preliminary and confirmed ranges are distinct from actual recorded expenditure. Differences compare actual costs against verified point estimates on the same records. Demonstration ranges are excluded. AI monitoring uses stored request outcomes, mean image confidence, timings and the latest officer decision. Incorrect detection flags and count increases are proxies. No formal model evaluation is available.

## Reports and activity

Reports offers PDF, Excel and CSV. Daily covers today, weekly covers the last seven calendar days and monthly covers the current month. Audit logs combines authentication, administration, routing, status, verification and work events. Filter by event, actor, text and dates. Notifications previews recipients before sending in-app announcements. Overdue targets officers responsible for open late work. History shows read counts.

See [municipalities](MUNICIPALITY_MANAGEMENT.md), [staff](STAFF_MANAGEMENT.md), [settings](SYSTEM_SETTINGS.md) and [testing](../testing/TESTING_REPORT.md).

## Phase 8A boundary management

Use the Boundary management sidebar link or the link under Municipalities. Draw and Import create drafts. History contains review, activation, comparison, restoration and export. Simulator is read-only. The map bundle loads only on the protected route. Follow [the operator guide](BOUNDARY_MANAGEMENT.md).

## Phase 8B postal routing

Postal codes opens mapping history, review, settings and a link to the two-strategy simulator. System settings links to Jurisdiction routing settings. Assignment review links to the postal queue. Provider readiness is configuration plus observed results, without external dashboard probes. Inspect the recent decisions, worker backlog, missing officers and assignment/outage counters. See [administrator instructions](JURISDICTION_MANAGEMENT.md).

## Local academic verification, 27 December 2026

Directory pages request 25 rows at a time and retain jurisdiction and status filters. Search for Kandlakoya to locate Medchal Demo Zone. The reports and assignment screens use scoped live revalidation. [Demo checks](../testing/DEMO_TESTS.md).
