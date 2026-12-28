# Live portal updates

One polling mechanism serves the three browser views. With the academic build visible it waits 1,050 ms after each result. Other builds wait five seconds. Hidden tabs skip requests. Transient failures back off to 30 seconds and a successful request restores the normal interval. Switching views or ending a session cancels subscriptions.

Staff GET /api/admin/changes and GET /api/officer/changes require the usual session and role checks. The digest covers complaint and order counts and latest updates. Officer notifications include creation and read markers. Scope includes ownership, municipality and ward. A marker change clears cached reads and the active hooks fetch their authorized projections. A digest coalesces intermediate changes. This is current-state synchronization, not an event archive. Raw SQL updates must advance update timestamps. Large populations may need a dedicated change log.

Successful rate-limited tracking returns a short-lived X-Tracking header. The browser holds this signed capability only in page memory. POST /api/citizen/watch accepts only the signed report scope and returns the existing public projection. New tracking codes cannot be guessed using the watch endpoint. A separate request budget applies. The capability expires after 30 minutes or a process restart. Search again to resume. The single-process signing key would need coordination before horizontal scaling.

The final simultaneous Edge run compared both dashboard counts with database values. The original officer and administrator views reached the expected counts within 296 ms of receipt. Both completion and public rejection were observed on open tracking pages.
