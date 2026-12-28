# CivicRoads — AI-Powered Pothole Detection and Municipal Complaint Management System

**Academic title**
YOLOv11-Based AI-Driven Pothole Detection, Severity Assessment and Repair Cost Estimation Using OpenCV

A road photo can identify damage. Getting it repaired also requires a responsible municipality, an assignment, evidence and a way for the reporter to check progress. CivicRoads connects those steps in an academic application. All demonstration service areas and staff assignments are fictional. There is no government integration or verified public deployment.

![Home page of the local citizen portal](docs/images/home.png)

## Follow a report

1. **Citizen** — Capture a road photo, preview it, confirm the location and enter a fictional name. Save the receipt as a PDF. Keep the random tracking code private. The public tracker omits contact details and internal remarks.
2. **Officer** — Review assigned complaints, alerts and assessment evidence. Record inspection measurements, create work orders and attach completion evidence.
3. **Administrator** — Manage municipalities, boundaries, postal coverage, staff, routing, rates, reassignment and operational reports. Resolve ambiguous locations through review.

![Report form before a photo is taken](docs/images/report.png)

## Architecture

```mermaid
flowchart LR
  Browser[React and Vite] -->|same origin /api| API[Express and TypeScript]
  API -->|Prisma| DB[(PostgreSQL and PostGIS)]
  API --> Media[Cloudinary]
  API -->|authenticated photo| AI[FastAPI and CPU YOLOv11]
  AI --> CV[OpenCV geometry and estimates]
  DB <--> Worker[Routing worker]
  Worker --> Geo[Reverse geocoder]
  Worker --> AI
```

```mermaid
flowchart TD
  Photo[Validated upload] --> Stored[Complaint and tracking code]
  Stored --> Analysis[Detect and assess]
  Stored --> Route[Resolve jurisdiction]
  Route -->|uncertain| Review[Administrative review]
  Review --> Officer
  Route -->|eligible| Officer[Officer assignment]
  Analysis --> Inspection[Inspection]
  Officer --> Inspection
  Inspection --> Work[Work order and evidence]
  Work --> Close[Completion]
  Close --> Track[Citizen tracking]
```

The checkpoint returns boxes and confidences. Geometry, severity thresholds and configured rates produce preliminary estimates. Overlap, perspective and missing scale limit area estimates. Officials would need surveyed measurements and approved rates before budgeting. A failed prediction leaves the report available for routing. Read the [system design](docs/architecture/SYSTEM_ARCHITECTURE.md), [API reference](docs/reference/API_DOCUMENTATION.md) and [schema notes](docs/reference/DATABASE_SCHEMA.md).

## Repository map

| Directory | Responsibility |
| --- | --- |
| frontend | React portals, route guards, map tools and exports |
| backend | Express API, sessions, authorization, workflow and worker |
| ai-service | FastAPI model adapter, OpenCV, severity, costs and tests |
| packages/database | Prisma client, schema and ordered SQL migrations |
| packages/shared | TypeScript contracts and validation |
| demo | Windows academic setup, fictional directory, automated journeys |
| performance | Profiling scripts, with local measurements excluded from Git |
| docs | Architecture, deployment, testing and historical feature references |
| scripts | Release configuration tools |

## Run locally

Use Node 20.20 or 22, npm 10, Python 3.12, an empty development PostgreSQL database with PostGIS and an isolated Cloudinary account. Start in the repository root.

```sh
npm ci
npm run generate -w @repo/database
python -m venv ai-service/.venv
```

Activate the virtual environment. Install the CPU wheels first when using a CPU host.

```sh
python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.9.1 torchvision==0.24.1
python -m pip install -r ai-service/requirements.txt
```

Copy the root environment example to the ignored local environment file. Supply unique development values as described in [configuration](docs/deployment/ENVIRONMENT_CONFIGURATION.md). Obtain the authorized checkpoint privately and place it at `ai-service/best.pt` or set `AI_MODEL_PATH`. The detector checks its pinned digest before loading. A missing or mismatched file leaves readiness unavailable.

Confirm both database URLs point to the same new disposable database before applying migrations. Prisma CLI needs these variables in its environment.

```sh
npx prisma migrate deploy --schema packages/database/prisma/schema.prisma
npm run provision-admin
npm run dev
```

Use the Vite URL printed by the terminal. The prepared Windows academic environment has a separate [demonstration guide](docs/testing/DEMO_SETUP.md). Run `npm run demo:start` there and open [the local portal](http://127.0.0.1:5191/). Use separate browser profiles for officer and administrator sessions. Test PIN 501401 with an authorized image and a fictional identity.

## Verify and deploy

Run `npm run lint`, `npm run build` and `npm test -w @repo/api`. Database and inference suites skip when their fixtures are absent. Run `python -m unittest discover -s tests` inside ai-service with the private checkpoint. The prepared Windows host supports `npm run quality` for full isolated checks.

Read [stabilization results](docs/testing/PREDEPLOYMENT_STABILIZATION.md), [deployment](docs/deployment/DEPLOYMENT_GUIDE.md), [verification](docs/testing/DEPLOYED_TESTING_REPORT.md), [performance](docs/testing/PERFORMANCE_REPORT.md), [security](SECURITY.md) and [status](docs/PROJECT_STATUS.md). The proposed topology uses a Vercel frontend, Render API, isolated Supabase PostGIS database and private CPU inference. Capacity, account approval and licensing remain release gates.

## Scope and stewardship

The workflow supports the infrastructure and urban accessibility aims of SDGs 9 and 11. No impact outcomes have been measured. Future municipal adoption requires verified jurisdiction boundaries, agency agreements, accessible multilingual workflows, privacy review and calibrated inspection data.

No project license is granted here. Review [Ultralytics licensing](https://www.ultralytics.com/license), dependency terms, dataset rights and model ownership before distributing or operating the integrated system. See [contributing](CONTRIBUTING.md) and [changes](CHANGELOG.md).
