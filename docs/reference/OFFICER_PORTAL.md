# Municipal officer portal

Sign in at /officer/login with a provisioned, active municipal officer account. The existing Phase 5 session and role checks apply. The dashboard, queue, detail, analytics, reports, notification center and profile use authenticated APIs. Citizens have no staff account. Officer responses omit citizen names and historical phone numbers.

## Daily workflow

1. Open the notification bell or complaints queue. Search by tracking code or location. Filter by date, ward, preliminary severity, verification state, complaint status or overdue work. Sorting and pagination are performed by PostgreSQL. The header search opens the queue.
2. Open a complaint. Check the mapped point, GPS accuracy, location notes, routing and original photograph. Toggle detections, zoom or open fullscreen. Box coordinates are fractions of the rendered photo bounds. The label identifies the detection. The image and boxes scale together.
3. Begin review with an internal remark. Inspect model version, confidence, count, normalized coordinates, image coverage and visual severity. Missing output remains unavailable. Pixel coverage supplies no physical dimensions.
4. Confirm, correct, mark a false positive or request inspection. Use Modified for missed detections and enter a corrected count. Document observations and specific reasons. Confirmation of an original price range requires a genuine non-demo estimate. Recording a revised estimate is a separate decision. All decisions append snapshots.
5. Record field measurements when available. Follow [work order management](WORK_ORDER_MANAGEMENT.md) to assign a provider, record work, add completion evidence and close the complaint. Use the rejection path for unsuitable reports. Public messages and internal notes have separate fields.
6. Open the profile for active and completed totals, account details and password management. Jurisdiction and role changes are administrative operations.

## Metric definitions

All metrics use the officer's currently assigned complaint cohort within the current municipality and authorized ward, filtered by submission date. Calendar boundaries use REPORT_TIMEZONE, default Asia/Kolkata. Set VITE_REPORT_TIMEZONE to the same IANA zone for browser dates. Today, rolling 7 or 30 days including today, month to date, year to date, all dates and inclusive custom ranges are supported. The upper query bound is the next local midnight.

- Pending includes SUBMITTED, UNDER_REVIEW, ASSIGNED and IN_PROGRESS. Rejections remain outside the pending and completed totals.
- Resolution rate equals 100 times the completed count divided by all cohort reports. An empty cohort returns zero and an empty-state message.
- Mean resolution time uses hours between complaint creation and recorded completion, falling back to a historical completion log. Missing or negative durations are excluded.
- Severe counts use original SEVERE or historical CRITICAL. Pending verification includes open PENDING and FIELD_INSPECTION_REQUIRED cases.
- Monthly submissions use filing month. Monthly completions and actual cost use completion month for that same cohort. Preliminary high bounds and verified individual amounts use submission month. Only known amounts are summed. Demo pricing is excluded. A confirmed range stays a range unless both endpoints coincide. Field estimates and order budgets do not enter actual expenditure.
- Recurring locations group trimmed, case-normalized landmark text or exact coordinates when absent. They are descriptive counts, with no inferred boundaries. Orders are overdue after their recorded deadline while incomplete. No SLA is assumed.

## Notifications and reports

Assignments and manual routing changes request notification generation. Opening the portal, navigation and a one-minute poll reconcile open assignments, pending verification, severe assessments and deadlines. Due reminders begin within 48 hours. Keys include officer, complaint, routing revision, event and deadline where relevant. Repeated polling cannot duplicate the same reminder. Old notices retain their timestamp. Read state is private. An announcement can be stored for one recipient with a null complaint link. Authoring is deferred to Phase 7. There is no scheduled out-of-app delivery.

Choose a report type and submission period on /officer/reports. Today provides the daily report and Last 7 days provides a rolling week. PDF and XLSX contain the reporting officer, municipality, time, period, totals and selected record fields. All costs are INR. No citizen contact columns are included. See [API contracts](API_DOCUMENTATION.md) and [verification](../testing/TESTING_REPORT.md).

## Operational limits

Production operation requires reviewed service areas and real staff and repair providers. The current release exposes provider lookup only. Analytics and export generation materialize the scoped cohort on the API server. Use bounded periods for large datasets. PDF uses built-in fonts with limited non-Latin coverage. Use XLSX for full Unicode text.

## Local academic verification, 27 December 2026

Profile now lists registered postal coverage. Login, refresh, access restrictions, notification, repair, rejection, report downloads and logout were checked in Edge. See [the presentation sequence](../testing/DEMO_SETUP.md) and [verification](../testing/DEMO_TESTS.md).
