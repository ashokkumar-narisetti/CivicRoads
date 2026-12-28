import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { indianPin } from '@repo/shared';
import {
  api,
  button,
  card,
  field,
  title,
  stamp,
  Options,
  Pending,
  useList,
  usePortal,
  useTask,
  label,
} from './Common';
const path = '/admin/postal';
type Mapping = {
  id: string;
  postalCode: string;
  municipalityId: string;
  displayName: string;
  name: string;
  state: string;
  district: string;
  effectiveTo: string | null;
  updated: string;
  editor: string;
  names: string[];
  pending: number;
  total: number;
  orders: number;
  retryable: number;
  isActive: boolean;
};
type Decision = {
  outcome: string;
  postalCode: string;
  durationMs: number;
  provider: string;
  createdAt: string;
  job: { configVersion: number; complaint: { complaintCode: string } };
};
type Config = { version: number; mode: string; reason: string; createdAt: string };
type Overview = {
  config: Config;
  history: Config[];
  academic: boolean;
  provider?: string;
  counts: Record<string, number>;
  recent: Decision[];
  missing: { name: string }[];
  outcomes: { outcome: string; _count: number }[];
};
type Review = {
  complaintId: string;
  postalCode?: string;
  outcome: string;
  address?: { formatted?: string; locality?: string };
  attempts: number;
  nextAt: string | null;
  complaint: { complaintCode: string; latitude: number; longitude: number; locationAccuracyMeters: number };
  history: Decision[];
};
const reasons = [
  'MISSING_PIN',
  'INVALID_PIN',
  'UNREGISTERED',
  'INACTIVE_MUNICIPALITY',
  'NO_OFFICER_AVAILABLE',
  'TIMEOUT',
  'UNAVAILABLE',
  'BUSY',
  'RATE_LIMITED',
  'INVALID_RESPONSE',
  'LOCATION_UNCERTAIN',
  'CONFIGURATION',
  'UNSUPPORTED_COUNTRY',
  'EXHAUSTED',
  'PENDING',
  'PROCESSING',
];
function Pager({ page, go, more }: { page: number; go: (p: number) => void; more: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <button className={field} disabled={page === 1} onClick={() => go(page - 1)}>
        Previous
      </button>{' '}
      Page {page}{' '}
      <button className={field} disabled={!more} onClick={() => go(page + 1)}>
        Next
      </button>
    </div>
  );
}
export default function Postal() {
  const [params, set] = useSearchParams();
  const tab = params.get('tab') || 'Mappings';
  return (
    <div className="max-w-7xl mx-auto space-y-4 text-sm text-slate-700">
      <h1 className={title}>Postal jurisdictions</h1>
      <p className="rounded bg-amber-50 p-3 text-amber-900">
        Academic demonstration only. Postal coverage can differ from municipal boundaries. Villages sharing a
        PIN use the same configured municipality.
      </p>
      <div className="flex flex-wrap gap-2">
        {['Mappings', 'Review', 'Settings'].map((t) => (
          <button key={t} className={tab === t ? button : field} onClick={() => set({ tab: t })}>
            {t}
          </button>
        ))}
        <Link className={field} to="/admin/boundaries?postal=1">
          Routing simulator
        </Link>
      </div>
      {tab === 'Settings' ? (
        <Settings />
      ) : tab === 'Review' ? (
        <Queue pin={params.get('pin') || ''} />
      ) : (
        <Mappings pin={params.get('pin') || ''} />
      )}
    </div>
  );
}
function Mappings({ pin }: { pin: string }) {
  const task = useTask(),
    cities = useList('municipalities');
  const [filters, filter] = useState({ q: '', state: '', district: '', status: 'all' }),
    [page, go] = useState(1);
  const [action, choose] = useState(pin ? 'REGISTER' : ''),
    [row, select] = useState<Mapping>(),
    [saved, preview] = useState('');
  const { data, error } = usePortal<Mapping[]>(path, { ...filters, page }, task.version);
  function open(a: string, r?: Mapping) {
    choose(a);
    select(r);
    preview('');
  }
  function download() {
    const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = 'postal-mappings-' + page + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {(['q', 'state', 'district'] as const).map((k) => (
          <input
            key={k}
            className={field}
            placeholder={k === 'q' ? 'PIN or municipality' : label(k)}
            value={filters[k]}
            onChange={(e) => {
              filter({ ...filters, [k]: e.target.value });
              go(1);
            }}
          />
        ))}
        <select
          aria-label="Mapping status"
          className={field}
          value={filters.status}
          onChange={(e) => {
            filter({ ...filters, status: e.target.value });
            go(1);
          }}
        >
          {['all', 'active', 'inactive', 'history'].map((x) => (
            <option key={x} value={x}>
              {label(x)}
            </option>
          ))}
        </select>
        <button className={button} onClick={() => open('REGISTER')}>
          Register PIN
        </button>
        <button className={field} disabled={!data?.length} onClick={download}>
          Export page
        </button>
      </div>
      {task.status}
      {saved && (
        <Link className="text-blue underline" to={'?tab=Review&pin=' + saved}>
          Preview unassigned reports for {saved}
        </Link>
      )}
      {action && (
        <form
          key={action + row?.id}
          className={card}
          onSubmit={(e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            task.run(async () => {
              const valid = indianPin.safeParse(fields.postalCode);
              if (!valid.success) throw Error(valid.error.issues[0].message);
              const destination = cities.data?.find((m) => m.id === fields.municipalityId)?.name;
              if (
                !window.confirm(
                  action +
                    ' ' +
                    valid.data +
                    ' / ' +
                    (row?.name || 'New') +
                    ' / ' +
                    destination +
                    '? Existing assignments stay unchanged.',
                )
              )
                return;
              await api.post(path + '/mappings', { ...fields, action, confirmed: true, previousId: row?.id });
              open('');
              preview(valid.data);
              go(1);
            }, 'Mapping request finished');
          }}
        >
          <h2 className="font-bold text-navy">
            {action} {row?.postalCode}
          </h2>
          {row && (
            <p>
              {row.name} / {row.district}, {row.state} / {row.total} reports, {row.pending} unresolved,{' '}
              {row.orders} active work orders. Existing assignments will remain unchanged.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(['postalCode', 'displayName', 'district', 'state', 'reason'] as const).map((k) => (
              <label key={k}>
                {k === 'postalCode' ? 'PIN code' : label(k)}
                <input
                  name={k}
                  required
                  minLength={k === 'reason' ? 3 : 1}
                  className={field + ' w-full'}
                  readOnly={k === 'postalCode' && !!row}
                  defaultValue={k === 'reason' ? '' : (row?.[k] ?? (k === 'postalCode' ? pin : ''))}
                />
              </label>
            ))}
            <label>
              Municipality
              <select
                name="municipalityId"
                required
                className={field + ' w-full'}
                defaultValue={action === 'TRANSFER' ? '' : row?.municipalityId}
              >
                <option value="">Choose municipality</option>
                <Options
                  rows={cities.data?.filter((c) =>
                    row && action !== 'TRANSFER'
                      ? c.id === row.municipalityId
                      : c.isActive && c.id !== row?.municipalityId,
                  )}
                />
              </select>
            </label>
          </div>
          <button className={button} disabled={task.busy}>
            Confirm mapping
          </button>{' '}
          <button type="button" className={field} onClick={() => open('')}>
            Cancel
          </button>
        </form>
      )}
      {!data ? (
        <Pending error={error} />
      ) : !data.length ? (
        <p>No matching postal codes</p>
      ) : (
        data.map((r) => (
          <section className={card} key={r.id}>
            <div className="flex flex-wrap justify-between gap-2">
              <strong className="text-navy text-base">
                {r.postalCode} / {r.name}
              </strong>
              <span>{r.effectiveTo ? 'Inactive' : r.isActive ? 'Active' : 'Inactive municipality'}</span>
            </div>
            <p>
              {r.displayName} / {r.district}, {r.state} / {stamp(r.updated)} by {r.editor}
            </p>
            <p>
              {r.names.length} eligible officers / {r.names.join(', ') || 'No eligible officers'} / {r.total}{' '}
              reports / {r.pending} unresolved / {r.orders} open orders
            </p>
            <div className="flex gap-2 flex-wrap">
              {filters.status !== 'history' &&
                (r.effectiveTo ? ['ACTIVATE'] : ['EDIT', 'TRANSFER', 'DEACTIVATE']).map((a) => (
                  <button
                    className={field}
                    key={a}
                    onClick={() => {
                      open(a, r);
                      document.querySelector('main')?.scrollTo(0, 0);
                    }}
                  >
                    {a}
                  </button>
                ))}
              <Link className={field} to={'?tab=Review&pin=' + r.postalCode}>
                Review unassigned ({r.retryable})
              </Link>
            </div>
          </section>
        ))
      )}
      <Pager page={page} go={go} more={data?.length === 20} />
    </>
  );
}
function Settings() {
  const task = useTask();
  const { data: d, error } = usePortal<Overview>(path + '/overview', {}, task.version);
  if (!d) return <Pending error={error} />;
  const mode = d.config.mode === 'BOUNDARY_BASED' ? 'PIN_CODE_BASED' : 'BOUNDARY_BASED';
  const last = d.recent.find((r) => r.provider !== 'PostGIS');
  return (
    <section className={card}>
      <h2 className={title}>Jurisdiction routing settings</h2>
      <p>
        Current method <strong>{d.config.mode}</strong> / Version {d.config.version}
      </p>
      <p>
        {d.provider || 'Provider not configured'} / Last postal outcome {last?.outcome || 'Not checked'} /{' '}
        {d.academic ? 'Academic environment' : 'Postal activation blocked'}
      </p>
      {d.missing.length > 0 && (
        <p className="text-amber-800">
          No eligible municipality-wide officers for {d.missing.map((m) => m.name).join(', ')}
        </p>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {Object.entries(d.counts).map(([k, v]) => (
          <div key={k} className="bg-slate-50 p-3 rounded">
            {label(k)}
            <strong className="block text-lg text-navy">{String(v ?? '-')}</strong>
          </div>
        ))}
      </div>
      <p>{d.outcomes.map((x) => x.outcome + ' ' + x._count).join(' / ')}</p>
      {task.status}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const reason = new FormData(e.currentTarget).get('reason');
          if (
            window.confirm(
              'Use ' + mode + ' for future reports? Existing ownership and queued modes stay unchanged.',
            )
          )
            task.run(
              () => api.post(path + '/config', { mode, confirmed: true, version: d.config.version, reason }),
              'Routing configuration updated',
            );
        }}
      >
        <input required className={field} minLength={3} name="reason" placeholder="Reason for switching" />
        <button className={button} disabled={task.busy || (!d.academic && mode === 'PIN_CODE_BASED')}>
          Switch to {mode}
        </button>
      </form>
      <h3 className="font-bold">Configuration history</h3>
      {d.history.map((c) => (
        <p key={c.version}>
          v{c.version} / {stamp(c.createdAt)} / {c.mode} / {c.reason}
        </p>
      ))}
      <h3 className="font-bold">Recent routing decisions</h3>
      {d.recent.map((r, i) => (
        <p key={i}>
          {stamp(r.createdAt)} / {r.job.complaint.complaintCode} / v{r.job.configVersion} / {r.postalCode} /{' '}
          {r.outcome} / {r.provider} / {r.durationMs} ms
        </p>
      ))}
    </section>
  );
}
function Queue({ pin }: { pin: string }) {
  const task = useTask(),
    [outcome, filter] = useState(''),
    [page, go] = useState(1),
    [ids, select] = useState<string[]>([]),
    [reason, explain] = useState('');
  const { data, error } = usePortal<Review[]>(path + '/review', { outcome, page, pin }, task.version);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <select
          className={field}
          aria-label="Routing outcome"
          value={outcome}
          onChange={(e) => {
            filter(e.target.value);
            go(1);
            select([]);
          }}
        >
          <option value="">All postal issues {pin}</option>
          {reasons.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <input
          className={field}
          placeholder="Retry reason"
          value={reason}
          onChange={(e) => explain(e.target.value)}
        />
        <button
          className={button}
          disabled={!ids.length || reason.trim().length < 3 || task.busy}
          onClick={() =>
            task.run(async () => {
              await api.post(path + '/retry', { ids, reason });
              select([]);
            }, 'Selected reports queued')
          }
        >
          Retry selected ({ids.length})
        </button>
        <button className={field} onClick={() => task.run(async () => select([]), 'Queue refreshed')}>
          Refresh
        </button>
      </div>
      {task.status}
      {!data ? (
        <Pending error={error} />
      ) : !data.length ? (
        <p>No unassigned reports {pin}</p>
      ) : (
        data.map((j) => (
          <section className={card} key={j.complaintId}>
            <label>
              <input
                type="checkbox"
                disabled={!!j.nextAt}
                checked={ids.includes(j.complaintId)}
                onChange={() =>
                  select(
                    ids.includes(j.complaintId)
                      ? ids.filter((x) => x !== j.complaintId)
                      : [...ids, j.complaintId],
                  )
                }
              />{' '}
              {j.complaint.complaintCode} / {j.outcome} / {j.postalCode || 'PIN unavailable'}
            </label>
            <p>
              {j.address?.formatted || j.address?.locality} / {j.complaint.latitude}, {j.complaint.longitude}{' '}
              / {j.attempts} attempts {j.nextAt ? ' / Scheduled ' + stamp(j.nextAt) : ''}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                className={field}
                to={
                  '/admin/boundaries?postal=1&lat=' +
                  j.complaint.latitude +
                  '&lng=' +
                  j.complaint.longitude +
                  '&accuracy=' +
                  (j.complaint.locationAccuracyMeters ?? 0)
                }
              >
                View on map
              </Link>
              {j.postalCode && (
                <Link className={field} to={'?tab=Mappings&pin=' + j.postalCode}>
                  Register PIN
                </Link>
              )}
              <Link className={field} to={'/admin/complaints/' + j.complaint.complaintCode}>
                Inspect and assign
              </Link>
            </div>
            {j.history.map((h, i) => (
              <p key={i}>
                {stamp(h.createdAt)} / {h.provider} / {h.outcome}
              </p>
            ))}
          </section>
        ))
      )}
      <Pager
        page={page}
        go={(p) => {
          go(p);
          select([]);
        }}
        more={data?.length === 20}
      />
    </>
  );
}
