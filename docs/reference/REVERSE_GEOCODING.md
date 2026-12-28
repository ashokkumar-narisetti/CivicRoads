# Reverse geocoding

## Service policy and configuration

Read the [official Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) and [reverse API documentation](https://nominatim.org/release-docs/latest/api/Reverse/) before enabling a provider. Public Nominatim requires the operator's informed choice. Use it only for light, user-triggered requests with meaningful identification, attribution, caching and a maximum of one request per second across the whole application. Do not use autocomplete, bulk loads, grids, recurring scans or confidential locations. Use an independently hosted or contracted provider for sustained traffic. This application is not a general-purpose geocoding service.

The backend reads the following environment variables at startup. No provider key belongs in Vite.

| Setting | Meaning |
| --- | --- |
| CIVIC_ENV | academic permits demonstration operations only with NODE_ENV explicitly development or test. Default operational. |
| GEOCODER_URL | Trusted Nominatim-compatible HTTPS base URL, without credentials, query or fragment. The adapter appends reverse or search. Loopback HTTP is for NODE_ENV=test only. |
| GEOCODER_AGENT | Identifying printable User-Agent of at least ten characters. Include the real operator's project identity and contact. |
| PUBLIC_OSM_POLICY_ACCEPTED | Leave false unless the responsible operator has accepted the policy for https://nominatim.openstreetmap.org/. |
| GEOCODER_TIMEOUT_MS | Default 3500, bounded between 250 and 10000. |
| GEOCODER_TTL_SECONDS | Default 3600, bounded between 1 and 86400. |
| GEOCODER_CACHE_VERSION | Change to invalidate existing cache keys after a release or provider change. Restart the API. |

The GeocodingProvider interface separates requests from routing. A different response format requires a normalization adapter. Provider changes do not require an application rebuild. The boundary editor's public forward search uses the same server gate. A configured non-public VITE_GEOCODER_URL remains available for an existing separate forward-search provider. Never put secrets there.

## Privacy and reliability

Reverse queries send latitude, longitude, JSON format and address detail flags only. No report code, citizen name, contact, photo or staff identity is transmitted. Users should confirm public road positions only. The provider can see the road point and server network address. Tile providers receive viewport requests separately. Attribution belongs to [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

The adapter accepts structured address.postcode as a string matching six digits beginning with 1 through 9 and requires country_code IN. Missing, conflicting or malformed PINs are not recovered from free text. The provider returns the nearest indexed feature and can be wrong near postal boundaries. Never treat it as authoritative municipal evidence.

A digest of the provider endpoint, cache version and exact coordinates identifies each result. No rounding, shared area buckets or cached municipality ownership. Successful normalized fields expire by TTL. Transient failures use a short negative cache, extended for provider Retry-After. Anonymous preview and complaint processing share in-flight requests within a process. A PostgreSQL lease gates every worker sharing this database. Concurrent misses that cannot acquire it return BUSY for bounded retry. The service leaves at least 1.1 seconds after a response before another request. Run installations using one shared provider gate or provision separate service capacity. Expired entries are swept approximately every five minutes while the worker runs. Review retries invalidate failed entries lacking a PIN. The protected job keeps the normalized address as decision evidence. Raw provider responses are discarded.

## Live smoke test

A single identified request used the public CMRTC point 17.59697, 78.486203 published in [the campus event report, page 3](https://cmrtc.ac.in/wp-content/uploads/2025/03/Report-onStudent-development-program_final.pdf#page=3). A [second campus report](https://cmrtc.ac.in/wp-content/uploads/2026/05/CMRTC_SIH2025_Report.pdf#page=7) shows a nearby point. Public Nominatim returned PIN 501401, ORR Service Road, Medchal mandal, Medchal-Malkajgiri district, Telangana, India. It returned no village, locality, town or city field. The amenity label was "CMR College Techinical campus" as spelled by the provider. No live mapping was created. This was an external HTTP smoke test, not a phone GPS reading or an end-to-end live complaint.
