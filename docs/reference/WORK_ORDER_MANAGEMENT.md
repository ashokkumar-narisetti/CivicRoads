# Repair work orders

Municipal assignment and repair assignment remain separate. Routing leaves a complaint SUBMITTED. Each change rechecks ownership under a complaint row lock and compares the submitted workflowRevision. Refresh after a conflict. No officer endpoint edits or removes historical events.

| From | Action | Result |
| --- | --- | --- |
| SUBMITTED | Begin review | UNDER_REVIEW |
| UNDER_REVIEW | Create order with one available provider | ASSIGNED |
| UNDER_REVIEW | Reject with private reason and separate public explanation | REJECTED |
| ASSIGNED | Start work | IN_PROGRESS |
| IN_PROGRESS | Complete with at least one stored after photo and a repair description | COMPLETED |

Every lifecycle change requires officer remarks. Complaint status and its timestamped log commit together. The order derives its lifecycle from the complaint. One unique work order per complaint supports this single-cycle workflow. Codes use WO- and a random UUID fragment protected by a unique index. Edits append assignment snapshots, preserving previous provider and instructions. Reassignment never transfers the municipal complaint. Progress events leave the lifecycle unchanged.

## Inspection and pricing

Optional field dimensions must be positive and measured in metres. A recorded area uses square metres. A rate requires usable area or complete length, width and average depth, plus a rate source. Area takes precedence. The API sends measurements, rate, additional charges and inspection date to the private FastAPI measurement endpoint. It invokes the unchanged Phase 3 measurement_cost function with an area multiplier of one or the volume inputs. No category or demonstration price is auto-selected. The rate is supplied by the officer and remains subject to the municipality's approval process. The estimate, pricing basis, materials and observations remain separate from the original AI price, verified amount, work budget and actual recorded cost.

## Assignment and evidence

Select an active available FIELD_ENGINEER in the complaint municipality, with matching ward or municipality-wide scope, or a municipality contractor. The picker shows identifier, contact and current active work count. The API repeats eligibility checks when saving. No provider login exists. Set priority, instructions and a deadline at the end of the selected local day. Publication of the deadline requires the explicit checkbox.

Upload JPEG, PNG or WebP after work starts. Each photo uses a separate validated multipart request, limited to 5 MiB, 50 million pixels and one frame. The server re-encodes images and strips metadata. Stored public IDs are unique. Failed database commits trigger best-effort asset removal after a lookup. An uncertain commit or cleanup failure records an asset identifier for reconciliation. A partially uploaded batch may leave earlier successful photos on the work order. Reload before retrying.

An upload never closes a complaint. Confirm the completion time, description, remarks and optional actual expenditure. The time must fall between work start and now. Explicitly approve individual photos only after privacy review. Public tracking includes approved photos after completion and public rejection explanations. Private remarks, provider details, internal cost information and original citizen identity stay outside tracking. No workflow endpoint removes the original evidence.
