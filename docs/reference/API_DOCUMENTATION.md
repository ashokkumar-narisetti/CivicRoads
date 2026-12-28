# CivicRoads API

Responses use success, message, data and error. Health is available at GET /health and only confirms process liveness.

## POST /api/citizen/report

Send multipart/form-data with citizenName (2 to 100 characters), latitude (-90 to 90), longitude (-180 to 180) and one image. Optional address and description allow 300 and 2000 characters. JPEG, PNG and WebP are decoded and re-encoded with orientation applied and metadata removed. Limit 5 MiB, one frame and 50 million pixels.

Required location fields are locationConfirmed=true, locationSource (DEVICE_GPS or MANUAL_MAP_SELECTION) and locationCapturedAt (ISO 8601 timestamp including timezone). Optional locationAccuracyMeters must be finite and nonnegative. Confirm again after correcting coordinates. Municipality, ward and officer IDs are ignored. A multipart request can include all nine report fields plus one image.

HTTP 201 returns data.complaintCode such as CR-XXXXXXXX and data.createdAt with the original submission timestamp. Retry identical details after an uncertain response. Validation, size, unsupported media and storage failures return 400, 413, 415 and 502 respectively. A database outage may return 503. Unexpected errors return 500.

## POST /api/citizen/track

Send JSON containing only complaintCode. Anyone with a valid tracking ID can see its limited public status. Keep the ID private. Lowercase and optional separators are supported, including older alphanumeric CR IDs and RD codes. The former GET route is disabled. HTTP 200 returns a one-item data array containing complaintCode, status, aiStatus, nullable potholeCount, createdAt, updatedAt, nullable severity and estimatedCost (INR), routingStatus, nullable municipality with name, nullable ward with wardName, and ascending statusLogs containing oldStatus, newStatus, changedAt and publicMessage. The public result also includes verifiedSeverity, approved expectedAt, completedAt and an array of approved completion image URLs in evidence. Invalid format returns 400 and unknown IDs return 404.

Each API process permits 10 reports and 10 lookups per IP per minute. Excess requests return 429. Use a shared limiter and configure trusted proxy addresses before scaling. Public tracking omits personal details, photos, precise location, descriptions, staff identifiers and remarks.

## Existing officer routes

GET /api/officer/dashboard and PATCH /api/officer/complaints/:id/status require an expiring signed bearer token, active OFFICER account, active municipality, assignment to the caller and current ward scope. PATCH expects revision, status and remarks. Rejection also requires rejectionReason and publicMessage. It rejects assignedOfficerId. Assessment reads enforce the same ownership checks. Field engineers have no access to these municipal routes.

## Administrator review

An expiring signed ADMIN token and matching Admin row are mandatory. The backend validates HS256 with JWT_SECRET. Missing credentials or a blank signing key deny access. Use the staff authentication endpoints below.

- GET /api/admin/complaints lists global complaints with routing metadata, location and assignment history. Use ?review=true for unresolved or unassigned cases. Pages contain up to 100 rows ordered newest first. Advance offset by 100 for subsequent pages.
- POST /api/admin/complaints/:code/assignment accepts JSON with municipalityId, officerId, optional wardId, reason and integer revision from the latest routingRevision. The server derives the audit actor and checks eligibility. A successful decision returns HTTP 200 with assigned true. A stale revision or invalid scope returns 409. An invalid body returns 400.

Only public routing progress and municipality and ward names are added to tracking. Protected responses use no-store. See [routing](GEOGRAPHIC_ROUTING.md) for review states.

## Private AI endpoints

[Swagger UI](http://localhost:8000/docs) exposes OpenAPI schemas. Send a single multipart field named image, up to 5 MiB, JPEG, PNG or WebP. No user information is required.

| Method | Path | Result |
| --- | --- | --- |
| GET | /health | success, service, modelLoaded, device and classes. Check modelLoaded even on HTTP 200. |
| POST | /predict | JSON with success, model, modelVersion, potholeDetected, potholeCount, imageWidth, imageHeight, inferenceTimeMs, processingTimeMs and detections |
| POST | /predict/image | JPEG of the same dimensions with numbered boxes and confidence |

Each detection includes id, label, confidence, boundingBox (normalized x1, y1, x2, y2), widthPx, heightPx, areaPx and relativeAreaPercentage. Zero detections return false, 0 and an empty array. Invalid content returns 400, oversized 413, unsupported MIME 415, missing field 422, model busy or unavailable 503, inference error 500.

Citizen reporting still returns 201 after a committed report even if prediction fails. Tracking distinguishes PENDING, PROCESSING, COMPLETED and FAILED. Count remains null on failure. Only exact resubmissions retry failed processing. No public inference or retry-by-code endpoint is exposed.

## Phase 3 additions

POST /predict retains the earlier fields. Each detection now has severity, severityExplanation, reviewReasons, estimatedCostMin and estimatedCostMax. The assessment object records overallSeverity, lowCount, moderateCount, severeCount, largestRelativeAreaPercentage, combinedCoveragePercentage, averageConfidence, thresholds, assessmentMethod, methodVersion, configVersion, assessedAt, requiresVerification and requiresManualReview. Total count remains potholeCount.

repairCost includes method, currency, minimum, maximum, costStatus, fixedCharges, unitRate, rateSource, rateVersion, effectiveDate, configVersion, assumptions, verificationStatus and isDemonstration. See [pricing](COST_ESTIMATION.md). POST /predict/image still returns JPEG at original dimensions.

POST /api/citizen/track returns the display severity, assessment review flags and a restricted repairCost summary. Older records may lack both nested objects. The legacy estimatedCost remains separate. New reports cannot supply assessment values. Express accepts them only through its configured AI client and the shared PredictionSchema.

GET /api/officer/complaints/:id/assessment requires an existing officer bearer token and a matching database municipality. It accepts the complaint UUID or tracking ID. It excludes the citizen name and historical contact details. It returns the scoped report with its original image URL, stored boxes, aiAssessment, aiRepairCost and history. Missing credentials return 401, unauthorized account scope returns 403 and an unmatched complaint returns 404. The new endpoint is read-only.

## Phase 5 staff API

All paths use the existing success, message, data and error envelope. Use JSON and the exact trusted frontend origin. Send X-CivicRoads with value staff for login and refresh. Use credentials mode include for cookie handling. For protected operations send Authorization using the Bearer scheme. The role path parameter below is admin or officer. There is no registration endpoint.

| Method and path | Input and behavior |
| --- | --- |
| POST /api/{role}/auth/login | email and password. Returns user, accessToken and expiresIn with a refresh cookie. |
| GET /api/{role}/auth/me | Current public-to-self profile with role, status, last login and applicable service area. |
| POST /api/{role}/auth/logout | Revokes the current session and clears the cookie. |
| PATCH /api/{role}/auth/change-password | currentPassword, newPassword and confirmPassword. Ends all sessions. |
| POST /api/auth/refresh | HttpOnly cookie plus verification header. Rotates the credential and returns a fresh grant. |
| POST /api/auth/logout-all | Bearer required. Revokes all sessions and invalidates outstanding reset links. |
| POST /api/auth/forgot-password | email. Generic acknowledgement regardless of account existence. |
| POST /api/auth/reset-password | token from the email fragment, newPassword and confirmPassword. Single use. |
| POST /api/admin/officers | name, email, employeeId, phone, designation, municipalityId, optional wardId and optional password. If supplied, role must equal OFFICER. Returns 201 with id and employeeId, plus invitationSent when applicable. |
| PATCH /api/admin/officers/:id/status | status is ACTIVE, INACTIVE or SUSPENDED. |
| PATCH /api/admin/officers/:id/availability | availability is AVAILABLE, ON_LEAVE or UNAVAILABLE. |
| PATCH /api/admin/officers/:id/jurisdiction | municipalityId and optional wardId. Omitting wardId clears the ward scope. |
| POST /api/admin/officers/:id/reset-password | Initiate a reset email for an active officer. No token is returned. |

All officer management operations require an administrator. Names use 2 to 120 characters, employee IDs use 2 to 50 letters, digits, underscores or hyphens and are stored uppercase. Phone accepts an optional leading plus followed by 10 to 15 digits beginning with a nonzero digit. Use a unique normalized email. Password validation and defaults are in [authentication](AUTHENTICATION.md).

Successful reads and mutations return 200 except creation. Invalid input returns 400, authentication failures 401, role and origin violations 403, unavailable records 404, duplicate details 409 and throttled requests 429. A protected reset can return 503 for unavailable email. Unexpected failures use 500. No credential hashes or password reset secrets appear in responses.

## Phase 6 officer API

All paths below are relative to /api/officer and use the authenticated officer session. The client supplies the complaint UUID or work order UUID for writes. All JSON mutations of a complaint or order require revision equal to the latest workflowRevision plus a meaningful internal remarks string of 5 to 1500 characters. The multipart evidence request takes revision and image. A successful action returns the updated revision and status, or an evidence ID for uploads. Reload detail after writes. Invalid inputs return 400, invalid credentials 401, role violations 403, out-of-scope records 404, stale revisions or invalid transitions 409, oversize images 413, invalid media 415 and upload or measurement service errors 502 or 503.

| Method | Path | Contract |
| --- | --- | --- |
| GET | /dashboard or /analytics | A scoped summary object containing cohort period, totals, money fields, durations, daily and monthly series, status, severity, ward and repeat-location distributions. |
| GET | /complaints | Returns rows, total and allowed wards. Search q matches code or address. Filters include status, severity, verification, wardId, overdue=true and period. Page starts at 1. Size defaults to 10 and has a maximum of 100. Sort by createdAt, complaintCode, status, potholeCount or expectedAt using sort and direction asc or desc. |
| GET | /complaints/:id or /complaints/:id/assessment | UUID or tracking ID. Original assessment, image and coordinates, municipal assignment, verification and inspection history, work order with events and evidence, and status logs. |
| POST | /complaints/:id/review | Start review. |
| POST | /complaints/:id/verify | status CONFIRMED, MODIFIED, INCORRECT_DETECTION or FIELD_INSPECTION_REQUIRED. Optional severity LOW, MODERATE or SEVERE, potholeCount, observations, cost or costConfirmed. Modified requires at least one corrected value. |
| POST | /complaints/:id/inspection | date as YYYY-MM-DD. Optional areaSqM, lengthM, widthM, averageDepthM, material, method, rate, rateSource and charges. |
| PATCH | /complaints/:id/status | UNDER_REVIEW, REJECTED or IN_PROGRESS only, with transition checks. Rejection requires private rejectionReason and citizen-facing publicMessage. |
| GET | /engineers or /contractors | Eligible directory entries with active work counts. Pass wardId to refine engineers. |
| POST | /complaints/:id/work-orders | Supply exactly one of engineerId or contractorId, priority LOW, NORMAL, HIGH or URGENT, instructions, expected date as YYYY-MM-DD, optional estimatedCost and publishDeadline. Returns 201. |
| GET | /work-orders or /work-orders/:id | Authorized orders with provider, event history, evidence and related complaint state. |
| PATCH | /work-orders/:id | Full replacement of editable order fields using the creation contract. Appends an audit event. |
| POST | /work-orders/:id/progress | Record progress on started work. |
| POST | /work-orders/:id/evidence | Multipart image and revision. One image per call. Returns 201. |
| POST | /work-orders/:id/complete | repairDescription, optional actualCost, ISO completedAt with offset and publicEvidence array of approved evidence IDs. |
| GET | /notifications | Reconcile reminders and return items and unread count. |
| PATCH | /notifications/:id/read or /notifications/read-all | Mark scoped notices read. No complaint revision required. |
| POST | /reports/generate | format pdf or xlsx and type Complaint summary, Severity summary, Repair expenditure, Work orders or Resolution performance. Returns a binary attachment. |

List, analytics, dashboard and report requests accept period all, today, 7, 30, month, year or custom. For custom provide from and to in YYYY-MM-DD. Monetary request values are JSON numbers in INR. The internal AI POST /measurement-cost uses the Phase 3 calculator and receives only measurement, unitRate, charges, source and inspected date.

See [portal definitions](OFFICER_PORTAL.md) and [repair rules](WORK_ORDER_MANAGEMENT.md).

## Phase 7 administrator operations

All paths below are relative to /api/admin and require the authenticated ADMIN session. Existing response envelopes and origin protections apply. A stale edit or blocked transfer returns 409. Invalid input returns 400.

| Method and path | Contract |
| --- | --- |
| GET /dashboard, /analytics, /ai/metrics | Filtered complaint cohort, financial summary, grouped series and operational metrics. AI includes readiness. |
| GET /municipalities, /wards, /officers, /engineers, /contractors | Arrays for directories. Append /{id} for record and history. |
| POST and PATCH on directories | POST a complete new record. PATCH /{id} with editable fields, reason and updatedAt. Officer creation retains its provisioning contract. Contractor areaIds adds service municipalities. |
| PATCH /officers/{id}/status, /availability, /jurisdiction | Account status, availability or municipalityId and optional wardId. The portal sends the saved updatedAt as If-Match. |
| POST /officers/{id}/reset-password | Issue recovery through configured delivery only. |
| GET /complaints?page=1, /complaints/unassigned, /work-orders | Paged rows, period and total. Legacy offset and review queries retain the existing array. |
| GET /complaints/{code} | Inspection projection with order, photos, assessments, timeline, private notes and audit. |
| POST /complaints/{code}/assignment | municipalityId, officerId, optional wardId, revision and reason. Existing orders require preserveOrder=true and unchanged jurisdiction. |
| POST /complaints/{code}/notes | Private text, 3 to 1500 characters. |
| GET and PATCH /settings | Read config, version and history. Send current version, complete config and reason. |
| GET /notifications and POST /notifications/broadcast | Read sent history. Send title, message, priority, audience, optional targetId and UUID requestId for preview. Repeat with returned preview after confirming count. |
| GET /audit-logs | Filter by actor, event, q and dates. |
| POST /reports/generate | Send type, format (pdf, xlsx or csv) and filters. Returns a binary attachment. |
| PATCH /profile | name, email, phone and currentPassword. |

Cohort filters include period (all, today, 7, 30, month, year or custom with ISO date from and to), municipalityId, wardId, officerId, severity, status, routingStatus, aiStatus, overdue and q. Use page, size, sort and direction for lists. Work orders support orders (all, open, completed or overdue), contractorId and engineerId. See [settings](SYSTEM_SETTINGS.md) for configuration constraints.

## Phase 8A boundary management

All paths below are relative to /api/admin/boundaries. Use existing administrator bearer authentication and X-CivicRoads staff header. Requests use JSON. Successful responses use the standard data envelope. Validation returns 400, missing resources 404, stale impact or invalid state 409, excessive size 413, throttling 429 and missing migrations or spatial support 503.

| Method and path | Inputs and result |
| --- | --- |
| GET / | Optional municipalityId, wardId and offset. Returns 15 history summaries. Municipality alone selects city versions. |
| GET /map | west, south, east, north and tolerance in degrees from 0 to 0.05. Returns up to 101 simplified display features. The last signals truncation. |
| GET /{id} | Exact version and transition events. |
| POST /preview | municipalityId, optional wardId, category, geometry and optional compare version ID. Returns area, perimeter, footprint differences, conflicts and impact. |
| POST /import-preview | items array of mapped targets with geometry and the same category. Returns review or error per item and checks file overlaps. |
| POST /drafts | items array of mapped targets plus description, reason, optional reference, documentDate in YYYY-MM-DD and basedOnId. Returns 201. Editing and rollback create new drafts. |
| GET /{id}/impact | Latest activation or deactivation impact and confirmation digest. |
| POST /{id}/transition | action SUBMIT, VERIFY, ACTIVATE, DEACTIVATE or ARCHIVE and remarks. Activation and deactivation also require confirmed true and the latest confirmation digest. |
| POST /simulate | latitude, longitude, accuracy in metres, demo boolean and ids array of scenario overrides. |
| POST /export | ids array of 1 to 25 version IDs. Returns a canonical FeatureCollection. |

See [GeoJSON](GEOJSON_IMPORT_EXPORT.md) and [routing simulation](ROUTING_SIMULATOR.md) for formats and examples.

## Phase 8B postal routing

POST /api/citizen/area accepts confirmed true, latitude, longitude and optional accuracy in metres. Response data contains only optional locality and postalCode when available. The existing report endpoint remains authoritative for the final confirmed point. The tracking contract is unchanged.

The following endpoints require administrator authentication and existing trusted staff request headers under /api/admin/postal. All mutations take JSON. Use the existing response envelope. Bad input yields 400, permission failures 401 or 403, conflicts 409, throttling 429 and missing migration 503.

| Method and suffix | Contract |
| --- | --- |
| GET / | q, district, state, status all/active/inactive/history and page starting at 1. Twenty mapping summaries with workload, date and owner. Export page downloads this result locally. |
| GET /overview | Configuration, provider identity, latest outcomes, counters, uncovered staff needs and recent decisions. No live probe. |
| POST /mappings | action REGISTER, EDIT, ACTIVATE, DEACTIVATE or TRANSFER. Include postalCode string, municipalityId, state, district, displayName, reason, confirmed true and previousId for existing mappings. Returns the version ID. |
| POST /config | mode PIN_CODE_BASED or BOUNDARY_BASED, current integer version, reason and confirmed true. Returns the new configuration. |
| GET /review | Optional outcome, pin and page. Returns up to 20 unassigned open postal jobs including review fields and five recent attempts per job. |
| POST /retry | ids array of 1 to 20 distinct complaint UUIDs and reason. Atomically queues only eligible unassigned postal records. |
| POST /simulate | Either postalCode or latitude and longitude with optional accuracy. Returns geo, matching version, ranked staff, proposed name, reason and milliseconds. |
| POST /search | Explicit administrator forward place query q. Uses the shared backend provider gate and returns lat and lon. |

Use POST /api/admin/complaints/{code}/assignment for a documented eligible manual override with municipalityId, officerId, optional wardId, current revision and reason. Administrative reasons for postal changes and retries require 3 to 500 characters.

## Local academic verification, 27 December 2026

GET /api/officer/coverage lists the current municipality PIN codes. GET /api/admin/municipalities, /wards, /officers, /engineers and /contractors support page, q, city, status and avail filters under the admin prefix. Paged responses contain items and more. Unpaged reads remain available for existing clients. See [tracking and staff updates](REALTIME_UPDATES.md).
