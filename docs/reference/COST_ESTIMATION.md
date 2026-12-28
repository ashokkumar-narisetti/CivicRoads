# Preliminary repair cost estimation

## Normal operation

Rates are absent by default. For detections without category rates the API returns AWAITING_RATE_CONFIGURATION with null bounds. NO_DETECTIONS also has null bounds. A failed inference produces no estimate. No automatic estimate is a verified expense.

## Development demonstration

The following INR ranges are hypothetical and have no official municipal standing.

| Severity | Minimum | Maximum |
| --- | ---: | ---: |
| LOW | 500 | 1,500 |
| MODERATE | 1,500 | 3,500 |
| SEVERE | 3,500 | 7,000 |

To enable the included demonstration for local use only, set the following in ai-service/.env and restart the AI process.

~~~dotenv
AI_ENV=development
AI_ASSESSMENT_CONFIG=demo.json
~~~

Remove both overrides to restore defaults. The sample profile requires the development environment. Express also rejects sample responses in production. The web interfaces display a sample-rate notice based on the stored flag, even after configuration changes. The supplied effective date labels a prototype version only.

## Category calculation

CATEGORY_BASED sums individual minima and maxima separately. Add the job mobilisation charge once to each endpoint. One box in each category gives INR 5,500 to INR 12,000 with the sample profile and zero mobilisation. Overlapping boxes trigger review because independent charges can overstate costs when detections refer to the same repair. Coverage itself uses union area.

For future approved profiles, use the schema in ai-service/app/assessment_config.py. Set version, rateSource, rateVersion and effectiveDate, and provide all three rates as ordered nonnegative INR pairs. Optional areaRate and volumeRate must be positive. mobilisation defaults to zero. Rates support two fractional digits. Use demonstration=false only with verified rates. Profile activation is explicit at startup. The effective date is provenance, not a scheduler.

## Officer measurement functions

The reusable measurement_cost function accepts an Area or Volume model with strictly positive physical inputs supplied independently of imagery. This phase does not expose an officer input endpoint.

~~~text
area total = areaSqM * areaRate * multiplier + mobilisation
volume m3 = lengthM * widthM * averageDepthM
volume total = volume m3 * volumeRate + mobilisation
~~~

An area multiplier and a volume depth are mandatory for their respective methods. The result records the applicable unit rate, basis, source, configuration, fixed charges and pending verification. Both bounds equal the measured estimate. Decimal arithmetic is rounded half up to paise after aggregation. Missing measurement rates leave the amount null. The calculation never converts pixels to metres.

Before operational use, obtain approved schedules with effective dates, inspect surfaces and document material, labour and mobilisation assumptions. Compare prospective ranges against finalized job invoices by municipality and repair type. Report range coverage, systematic bias and absolute errors separately. Keep officer corrections and actual expenses separate from the original snapshot.
