# CivicRoads performance audit, 26 December 2026

## Primary finding

The measured remote Prisma path dominates small database reads. On the configured eu-west-1 transaction pooler (6543, Prisma transaction compatibility enabled), seven SELECT 1 calls on a single connected client had a median of 1245.70 ms and ranged from 1209.83 to 1776.83 ms. Connecting took 2005.02 ms. PostgreSQL reported 0.25 ms execution for a limited ordered complaint read. The session pooler comparison used the same host, runtime identity, CA and TLS checks. Connection took 1978.28 ms and the median SELECT 1 dropped to 218.63 ms, an 82.4% decrease. That path still has considerable network and protocol latency. A local warm SELECT 1 was typically below 1 ms.

The above is end-to-end client time. It does not separate physical RTT, pool waiting, protocol overhead or provider load. No connection leak or per-request client construction was found. The API reuses one Prisma client per process. Pool saturation, long lock waits and CPU throttling were not established. A complete remote staff journey was not measured because it would require sign-in writes and live staff fixtures. No hosted infrastructure changes or remote writes were made.

## Ranked findings

| Issue | Classification | Evidence and action |
| --- | --- | --- |
| Remote round trips | IMPROVED / EXTERNAL LIMITATION | Session mode for the local persistent server and fewer reads. Fresh connections still take about two seconds. |
| Duplicate requests | RESOLVED in sampled journeys | 33 repeated API paths became zero across three production journeys. The old eight-character search triggered eight distinct prefix queries. The duplicate metric counts repeated paths, including different query strings. |
| Request fan-out | IMPROVED | 285 to 147 production API calls. 1038 to 387 Prisma operations across three runs. Warm admin dashboard uses a summary request instead of four independent page requests. |
| Authentication | IMPROVED | Middleware median 9.9 to 4.4 ms locally. Login and restore remain separate. Six deliberate reloads resulted in six refreshes both times. No sign of a renewal per click. |
| Aggregation | IMPROVED | At 10000 rows, the old main dashboard complaint query peaked at 47 ms and related verification lookup at 38 ms. Related reads, transfer, materialization, repeated time conversions and grouping took 2147.8 ms for the median request to the service. The joined aggregate now peaks at 232 ms SQL client time and median service duration is 180.4 ms. More work happens in PostgreSQL, with far fewer objects reaching Node. |
| Global queue sort | IMPROVED | The limited projection changed from a sort at 2.601 ms to an index-only scan at 0.032 ms on 10000 synthetic rows. Actual first and deep pages were also measured. The first joined version regressed to 58 ms at depth. Fetching keys first brought this to 8 ms. |
| Cold shell | IMPROVED | 986380 to 287768 initial JS bytes, gzip 286934 to 95172. Median homepage script time fell from 73 to 55 ms. FCP 684 to 396 ms and LCP 716 to 396 ms. Initial resources increased from 6 to 12-13 as code split. Total recorded browser resources increased from 598 to 806 across production journeys, despite the API reduction. |
| Chart mounting | IMPROVED | Corrected development profiling before chart deferral showed median React work of 396 ms on the admin dashboard and 315 ms for officers. After deferral those measures were about 10 and 76 ms. Development dashboard readiness went from 1029 to 153 ms and 780 to 357 ms. Deferred work still occurs on scroll. |
| Cold login and some routes | UNRESOLVED | Production officer login went from 447 to 1003 ms. Three login API requests took 197-302 ms after optimization. The browser measure includes code loading, data, rendering and automation polling. Cold report and tracking route loads also increased. |
| Search | IMPROVED request count / UNRESOLVED elapsed time | Eight requests became one, but typing through displayed results took 648 ms versus 522 ms. The final request took 20-30 ms. The 500 ms post-debounce end-to-end target was not independently timed. |
| Model on navigation | NOT REPRODUCED | Inference ran for submissions. Only AI monitoring requests health. No navigation triggered model reloads. |
| Large directories, inbox and exports | UNRESOLVED at scale | Some management pages still fetch complete directories and filter locally. Detailed exports materialize matching records. Status histories and the full inbox can grow. The synthetic runs scale complaints and related records, not staff population. |

## Local API, resources and inference

The largest production API samples were officer login at 302 ms, admin login at 196 ms, officer PDF at 157 ms and dashboard work during officer login at 146 ms. The aggregated API P95 was 146 ms. Feedback proxy median was 10 ms and P95 21.9 ms. Synthetic clicks and sampled Event Timing observations cannot establish real-user INP. The original dashboard measurements and final ones use the same destination markers. The first development baseline inherited production React in the Vite process. Do not use those development percentages as like-for-like changes. See the separate pre-charts capture.

During browser activity the machine reported 4.0 GiB free of about 15.7 GiB, 58% CPU at 1300 MHz and 71% disk idle in one sample. A second CPU observation was 53%. No OS settings were changed. The harness includes Vite, API and automation in one Node process. RSS ended at 613 MB before and 684 MB after. Event-loop P95 was 23.6 and 22.9 ms at 10 ms resolution. Combined CPU time after was about 21.6 seconds over 62.9 seconds elapsed. Peak sampled production page heap decreased from 66.1 MB to 34.2 MB. These are snapshots, not a long-duration leak or thermal test.

The standalone model initialized once in 5307 ms. Five warm medians during a separate, contended run were decode 52.5 ms, preprocessing 5.0 ms, inference 254.4 ms, postprocessing 3.4 ms, severity 0.21 ms and cost 0.03 ms. They should not be added to timings from a different run. In the instrumented Edge workflow two local submissions took 282 and 323 ms server time. AI HTTP including transfer took 116 and 163 ms, cumulative Prisma time 124 and 111 ms. Storage was simulated. Multipart upload and actual Cloudinary latency were not isolated. Assignment took 38 and 63 ms, verification 60 ms, inspection 26 ms and order creation 65 ms. There was no evidence to justify a new queue. Existing failure persistence remains in place.

## Index and safety review

The existing unique complaint code, staff email and employee ID, order complaint key, assigned officer/status, municipality/ward, routing/time, provider, deadline, recipient/time, actor/time, event/time and GiST shape indexes were retained. Broad low-cardinality filters and name searches did not justify adding independent indexes for every status. The sole new index incurs additional storage and maintenance on inserts. It is local-only pending an authorized database release.

See [full results](../../performance/before-vs-after.md) for operation counts, distributions, percentage changes and budget warnings, [implementation](PERFORMANCE_OPTIMIZATION.md) for changed files and [benchmarks](PERFORMANCE_BENCHMARKS.md) for reproduction. Raw sanitized data is under performance. No new dependencies were installed. Phase 8 remains postponed.
