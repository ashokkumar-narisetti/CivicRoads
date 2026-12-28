# Local measurements

Windows, Edge, local PostGIS and the trained CPU checkpoint. These timings include other activity on the workstation. No cloud latency measurements are available.

| Metric | Officer | Administrator |
| --- | ---: | ---: |
| Browser login request median over 8 attempts | 525 ms | 510 ms |
| First usable dashboard | 1,979 ms | 8,867 ms |
| Median usable dashboard over all 8 | 854 ms | 958 ms |
| Slowest usable dashboard | 5,634 ms | 8,867 ms |

Reproduce with npm run demo:benchmark. A database connection took 216 ms. Dashboard query batches ranged from 16 to 982 ms and boundary batches from 7 to 1,801 ms. The built main JavaScript chunk measured 299.65 kB, 96.89 kB gzip. Cold starts and slow outliers remain visible. Inspect the request waterfall before adding more cache layers.

## Private model

Run performance/capacity.py with the AI virtual environment on Windows and an authorized test photo at .cache/roads/3.jpg. The 26,594,915-byte checkpoint passed its digest check. The authenticated loopback worker took 25.36 seconds to become ready. Its idle working set measured 355 MiB and peak 448 MiB. Four sequential requests returned HTTP 200 in 2529, 601, 666 and 499 ms. A simultaneous pair returned HTTP 200 in 1425 and 611 ms. A missing authorization header returned 401.

These figures describe a single Python process with one test image. Container size, Linux memory limits, large image pressure, sustained throughput, geocoder delays, hosted submission timing and restart behavior remain unmeasured. See [historical benchmarks](PERFORMANCE_BENCHMARKS.md) for previous local measurements.
