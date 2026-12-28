import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ComplaintView } from '../officer/ComplaintDetails';
import type { Detail } from '../officer/Workflow';
import {
  Filters,
  Pager,
  Table,
  Pending,
  api,
  field,
  card,
  title,
  button,
  stamp,
  money,
  useList,
  useTask,
  Options,
  usePortal,
  type Params,
} from './Common';
type Row = {
  code: string;
  location: string;
  latitude: number;
  longitude: number;
  image: string;
  accuracy: number;
  municipality: string;
  ward: string;
  officer: string;
  status: string;
  createdAt: string;
  severity: string;
  count: number;
  verifiedSeverity: string;
  low: number;
  high: number;
  demo: boolean;
  verified: number;
  verifiedMin: number;
  verifiedMax: number;
  actual: number;
  ai: string;
  routing: string;
  reason: string;
  order: string;
  work: string;
  assignedAt: string;
  priority: string;
  assignee: string;
  expectedAt: string;
  instructions: string;
  overdue: boolean;
};
export default function Complaints({
  orders = false,
  review = false,
}: {
  orders?: boolean;
  review?: boolean;
}) {
  const [query] = useSearchParams();
  return (
    <Registry
      key={query.toString() + orders + review}
      q={query.get('q') || ''}
      orders={orders}
      review={review}
    />
  );
}
function Registry({ orders, review, q }: { orders: boolean; review: boolean; q: string }) {
  const [params, set] = useState<Params>({ q }),
    [page, go] = useState(1),
    [queue, toggle] = useState(review);
  const { data, error } = usePortal<{ rows: Row[]; total: number }>(
    '/admin/' + (orders ? 'work-orders' : queue ? 'complaints/unassigned' : 'complaints'),
    { ...params, page },
  );
  return (
    <div className="space-y-5">
      <h1 className={title}>
        {orders ? 'Work orders' : review ? 'Assignment review' : 'Complaint registry'}
      </h1>
      {review&&<Link className={button} to="/admin/postal?tab=Review">Postal routing review</Link>}
      {orders ? (
        <p>Dates filter the order assignment date.</p>
      ) : (
        <button
          className={button}
          onClick={() => {
            toggle(!queue);
            go(1);
          }}
        >
          {queue ? 'Show all complaints' : 'Review unassigned'}
        </button>
      )}
      <Filters
        registry
        orders={orders}
        value={params}
        set={(p) => {
          go(1);
          set(p);
        }}
      />
      {!data ? (
        <Pending error={error} />
      ) : (
        <>
          <Table
            head={[
              'Complaint',
              'Municipality / Ward',
              'Officer',
              'Status',
              'Potholes / Severity',
              'Preliminary',
              'Verified',
              'Actual',
              'AI / Routing',
              'Work order',
              'Expected',
            ]}
            rows={data.rows.map((r) => [
              <Link key="record" className="text-blue block font-semibold min-w-32" to={'/admin/complaints/' + r.code}>
                {r.code}
                <small className="block">{stamp(r.createdAt)}</small>
                {queue && (
                  <>
                    <img
                      loading="lazy"
                      width={144}
                      height={96}
                      className="w-36 rounded aspect-[3/2] object-cover"
                      src={r.image.replace(
                        /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?=v\d+\/)/,
                        '$1w_288,h_192,c_fill,q_auto,f_auto/',
                      )}
                      alt="Road"
                    />
                    {r.location} / {r.latitude}, {r.longitude} / Accuracy {r.accuracy ?? '-'} m
                  </>
                )}
              </Link>,
              [r.municipality, r.ward].filter(Boolean).join(' / ') || 'Unmatched',
              r.officer || 'Unassigned',
              r.status,
              (r.count ?? '-') + ' / ' + (r.severity || '-'),
              (r.demo ? 'Demo ' : '') + money(r.low) + (r.high != null ? ' to ' + money(r.high) : ''),
              [
                r.verifiedSeverity,
                r.verifiedMin === r.verifiedMax
                  ? money(r.verifiedMin)
                  : money(r.verifiedMin) + ' to ' + money(r.verifiedMax),
              ].join(' '),
              money(r.actual),
              <div key="state">
                {r.ai} / {r.routing}
                <p>{r.reason}</p>
              </div>,
              r.order && (
                <div key="actions" className="min-w-48">
                  {r.order} / {r.work}
                  <p>
                    {r.assignee} / {r.priority}
                  </p>
                  {stamp(r.assignedAt)}
                  <p>{r.instructions}</p>
                </div>
              ),
              (r.overdue ? 'Overdue ' : '') + stamp(r.expectedAt),
            ])}
          />
          <Pager page={page} set={go} total={data.total} />
        </>
      )}
    </div>
  );
}
type RecordDetail = Detail & {
  municipalityId: string;
  assignedOfficerId: string;
  routingReason: string;
  routingRevision: number;
  notes: { admin: { name: string }; text: string; createdAt: string }[];
  audit: { id: string; name: string; event: string; dt: string; previous: unknown; updated: unknown }[];
};
export function Inspection() {
  const { id } = useParams(),
    task = useTask(),
    path = '/admin/complaints/' + encodeURIComponent(id!);
  const { data: r, error } = usePortal<RecordDetail>(path, {}, task.version);
  if (!r) return <Pending error={error} />;
  const w = r.workOrder;
  return (
    <>
      {task.status}
      <ComplaintView
        admin
        report={r}
        panel={
          <>
            {w && (
              <section className={card}>
                <strong>
                  {w.code} / {w.priority}
                </strong>
                <p>{w.instructions}</p>
                <p>
                  {w.engineer?.name || w.contractor?.name} / Due {stamp(w.expectedAt)}
                </p>
                <p>
                  Order estimate {money(w.estimatedCost)} / Actual {money(w.actualCost)}
                </p>
                <p>{w.repairDescription}</p>
              </section>
            )}
            {!['REJECTED', 'COMPLETED'].includes(r.status) && (
              <Assign key={r.routingRevision} r={r} task={task} path={path} />
            )}
            <section className={card}>
              <h2 className="font-bold">Internal administrative notes</h2>
              {r.notes.map((n) => (
                <p key={n.createdAt}>
                  {stamp(n.createdAt)} / {n.admin.name} / {n.text}
                </p>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = new FormData(e.currentTarget).get('text');
                  task.run(() => api.post(path + '/notes', { text }));
                }}
              >
                <textarea
                  name="text"
                  aria-label="Note"
                  minLength={3}
                  required
                  className={field + ' w-full'}
                />
                <button className={button} disabled={task.busy}>
                  Add note
                </button>
              </form>
            </section>
            <section className={card + ' break-words text-sm'}>
              <h2 className="font-bold">Field measurements</h2>
              {r.inspections.map((x) => (
                <p key={x.createdAt}>
                  {stamp(x.inspectedAt)} / Area {x.areaSqM || '-'} m2 / Dimensions{' '}
                  {[x.lengthM, x.widthM, x.averageDepthM].join(' x ')} m / Rate {money(x.rate)} / Fixed{' '}
                  {money(x.charges)} / Estimate {money(x.estimate)}
                </p>
              ))}
              <h2 className="font-bold">Audit history</h2>
              {r.audit.map((x) => (
                <details key={x.id}>
                  <summary>
                    {stamp(x.dt)} / {x.name} / {x.event}
                  </summary>
                  {JSON.stringify(x.previous)} to {JSON.stringify(x.updated)}
                </details>
              ))}
            </section>
          </>
        }
      />
    </>
  );
}
function Assign({ r, task, path }: { r: RecordDetail; task: ReturnType<typeof useTask>; path: string }) {
  const [city, set] = useState(r.municipalityId || ''),
    [ward, change] = useState(r.wardId || '');
  const cities = useList('municipalities').data,
    wards = useList('wards').data,
    people = useList('officers').data;
  const eligible = people?.filter(
    (x) =>
      x.municipalityId === city &&
      x.isActive &&
      !x.suspended &&
      x.isAvailable &&
      !x.onLeave &&
      (!x.wardId || x.wardId === ward) &&
      x.id !== r.assignedOfficerId,
  );
  return (
    <form
      className={card + ' text-sm'}
      onSubmit={(e) => {
        e.preventDefault();
        const { reason, officerId } = Object.fromEntries(new FormData(e.currentTarget));
        if (
          confirm(
            'Transfer ' +
              r.complaintCode +
              ' from ' +
              (r.assignedOfficer?.name || 'unassigned') +
              ' to ' +
              people?.find((x) => x.id === officerId)?.name +
              ' in ' +
              cities?.find((c) => c.id === city)?.name +
              '? ' +
              reason,
          )
        )
          task.run(
            () =>
              api.post(path + '/assignment', {
                municipalityId: city,
                wardId: ward || undefined,
                officerId,
                reason,
                revision: r.routingRevision,
                preserveOrder: !!r.workOrder,
              }),
            'Assignment recorded',
          );
      }}
    >
      <h2 className="font-bold text-navy">Manual assignment</h2>
      <p>{r.routingReason}</p>
      <label className="block">
        Municipality
        <select
          aria-label="Municipality"
          className={field + ' block w-full'}
          disabled={!!r.workOrder}
          value={city}
          required
          onChange={(e) => {
            set(e.target.value);
            change('');
          }}
        >
          <option value="">Select jurisdiction</option>
          <Options rows={cities?.filter((x) => x.isActive)} />
        </select>
      </label>
      <label className="block">
        Ward
        <select
          className={field + ' block w-full'}
          disabled={!!r.workOrder}
          value={ward}
          onChange={(e) => change(e.target.value)}
        >
          <option value="">No ward</option>
          <Options rows={wards?.filter((x) => x.municipalityId === city && x.isActive)} />
        </select>
      </label>
      <select
        key={city + ward}
        aria-label="Eligible officer"
        name="officerId"
        className={field + ' w-full'}
        required
      >
        <option value="">Select available officer</option>
        {eligible?.map((p) => (
          <option value={p.id} key={p.id}>
            {p.name} / {p.employeeId} / {p._count.complaints} open
          </option>
        ))}
      </select>
      {!eligible?.length && <p>No eligible replacement selected. Leave pending until verified.</p>}
      <textarea className={field + ' w-full'} placeholder="Assignment reason" name="reason" required />
      {r.workOrder && (
        <label className="block">
          <input required type="checkbox" /> Preserve {r.workOrder.code}, jurisdiction and repair progress
        </label>
      )}
      <button className={button} disabled={!eligible?.length || task.busy}>
        Preview assignment
      </button>{' '}
      <Link className="text-blue" to="/admin/reassignment">
        Leave unchanged
      </Link>
    </form>
  );
}
