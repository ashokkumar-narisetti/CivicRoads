import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  api,
  useTask,
  useList,
  usePortal,
  Pending,
  title,
  button,
  card,
  field,
  Table,
  Options,
  availability,
  state,
  label,
  stamp,
  money,
  type Person,
} from './Common';
const names: Record<string, string[]> = {
  municipalities: ['name', 'code', 'district', 'state', 'administrativeType', 'contactEmail', 'contactPhone'],
  wards: ['wardName', 'wardNumber'],
  officers: ['employeeId', 'name', 'email', 'phone', 'designation', 'joinedAt'],
  engineers: ['employeeId', 'name', 'phone', 'email', 'designation'],
  contractors: ['vendorId', 'name', 'contactPerson', 'phone', 'email', 'address', 'registrationRef'],
};
const singular: Record<string, string> = {
  municipalities: 'municipality',
  wards: 'ward',
  officers: 'officer',
  engineers: 'engineer',
  contractors: 'contractor',
};
export default function Officers() {
  return <Directory />;
}
export function Directory({ places = false }: { places?: boolean }) {
  const tabs = places ? ['municipalities', 'wards'] : ['officers', 'engineers', 'contractors'];
  const [kind, choose] = useState(tabs[0]);
  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <h1 className={title}>{places ? 'Municipalities and wards' : 'Staff and contractors'}</h1>
      <div className="flex flex-wrap gap-3">
        {places && (
          <Link className={field} to="/admin/boundaries">
            Boundary management
          </Link>
        )}
        {places && (
          <Link className={field} to="/admin/postal">
            Postal codes
          </Link>
        )}
        {tabs.map((x) => (
          <button
            className={kind === x ? button : 'text-blue font-semibold text-sm px-3'}
            key={x}
            onClick={() => choose(x)}
          >
            {label(x)}
          </button>
        ))}
      </div>
      <List kind={kind} key={kind} />
    </div>
  );
}
function List({ kind }: { kind: string }) {
  const [q, search] = useState(''),
    [status, filter] = useState(''),
    [city, select] = useState(''),
    [avail, set] = useState(''),
    [key, open] = useState('');
  const [page, go] = useState(1);
  const task = useTask();
  const { data, error } = usePortal<{ items: Person[]; more: boolean }>(
    '/admin/' + kind,
    { q, status, city, avail, page },
    task.version,
  );
  const options = usePortal<{ municipalities: Person[]; wards: Person[] }>(
    '/admin/lookups',
    {},
    task.version,
  ).data;
  const cities = options?.municipalities.map((c) => ({ ...c, isActive: c.isActive !== false }));
  const wards = options?.wards.map((w) => ({ ...w, isActive: w.isActive !== false }));
  const rows = data?.items;
  const places = ['municipalities', 'wards'].includes(kind);
  const selected = rows?.find((x) => x.id === key);
  return (
    <>
      <div className="flex gap-2 flex-wrap">
        <input
          className={field}
          placeholder={kind === 'municipalities' ? 'Municipality, village, mandal or PIN' : 'Search ' + kind}
          value={q}
          onChange={(e) => {
            go(1);
            search(e.target.value);
          }}
        />
        {kind !== 'municipalities' && (
          <select
            className={field}
            aria-label="Filter municipality"
            onChange={(e) => {
              go(1);
              select(e.target.value);
            }}
          >
            <option value="">All municipalities</option>
            <Options rows={cities} />
          </select>
        )}
        <select
          className={field}
          aria-label="Account status"
          onChange={(e) => {
            go(1);
            filter(e.target.value);
          }}
        >
          <option value="">All statuses</option>
          <option>ACTIVE</option>
          <option>INACTIVE</option>
          {kind === 'officers' && <option>SUSPENDED</option>}
        </select>
        {!places && (
          <select
            className={field}
            aria-label="Filter availability"
            onChange={(e) => {
              go(1);
              set(e.target.value);
            }}
          >
            <option value="">Any availability</option>
            <option>AVAILABLE</option>
            <option>UNAVAILABLE</option>
            {kind !== 'contractors' && <option>ON_LEAVE</option>}
          </select>
        )}
        <button className={button + ' ml-auto'} onClick={() => open('new')}>
          Add {singular[kind]}
        </button>
      </div>
      {data && (
        <nav aria-label="Directory pages" className="flex items-center gap-3 text-sm">
          <button className={button} disabled={page === 1} onClick={() => go(page - 1)}>
            Previous
          </button>
          Page {page}
          <button className={button} disabled={!data.more} onClick={() => go(page + 1)}>
            Next
          </button>
        </nav>
      )}
      {task.status}
      {(key === 'new' || selected) && (
        <Editor
          key={key + task.version}
          kind={kind}
          row={selected}
          cities={cities || []}
          wards={wards || []}
          close={() => open('')}
          task={task}
        />
      )}
      {!rows ? (
        <Pending error={error} />
      ) : (
        <Table
          head={[
            'Record',
            'Code',
            'Jurisdiction',
            'Status',
            places ? 'Boundary' : 'Availability',
            'Open work',
            'Details',
          ]}
          rows={rows.map((p) => [
            p.wardName || p.name,
            p.code || p.wardNumber || p.employeeId || p.vendorId,
            [
              p.coverage || cities?.find((c) => c.id === p.municipalityId)?.name,
              wards?.find((w) => w.id === p.wardId)?.wardName,
            ]
              .filter(Boolean)
              .join(' / ') || '-',
            state(p),
            places ? (p.boundaryVerified ? 'Verified' : 'Configuration pending') : availability(p),
            p._count.engineeringOrders || p._count.orders || p._count.complaints || 0,
            <button key="edit" className="font-semibold text-blue" onClick={() => open(p.id)}>
              View / edit
            </button>,
          ])}
        />
      )}
    </>
  );
}
type Case = {
  complaintCode: string;
  status: string;
  assignedOfficerId: string;
  workOrder?: {
    code: string;
    startedAt: string;
    expectedAt: string;
    completedAt: string;
    actualCost?: string;
  };
};
function Impact({ path, row, kind }: { path: string; row: Person; kind: string }) {
  const { data, error } = usePortal<{ history: Case[] }>(path);
  const people = useList('officers').data;
  if (!data) return <Pending error={error} />;
  const cases = data.history,
    current = cases.filter((r) => kind !== 'officers' || r.assignedOfficerId === row.id),
    orders = current.filter((r) => r.workOrder),
    pending = orders.filter((r) => !r.workOrder!.completedAt);
  return (
    <div className="space-y-2 text-sm">
      <p className="break-all">
        {row.id} {row.createdAt && ' / Created ' + stamp(row.createdAt)} / Updated {stamp(row.updatedAt)}{' '}
        {row.lastLoginAt && ' / Last login ' + stamp(row.lastLoginAt)}
      </p>
      {['municipalities', 'wards'].includes(kind) && (
        <p>
          Boundary {row.boundaryVerified ? 'verified' : 'configuration pending'} / Officers{' '}
          {people
            ?.filter((p) => (kind === 'wards' ? p.wardId === row.id : p.municipalityId === row.id))
            .map((p) => p.name)
            .join(', ') || 'None'}
        </p>
      )}
      <p>
        {cases.length} complaints in history / {current.filter((c) => c.status === 'COMPLETED').length}{' '}
        completed / {row._count.engineeringOrders ?? row._count.complaints ?? row._count.orders ?? 0}{' '}
        currently open / {row._count.officers || 0} active staff / {pending.length} pending orders /{' '}
        {pending.filter((c) => c.workOrder!.startedAt).length} ongoing repairs /{' '}
        {pending.filter((c) => Date.parse(c.workOrder!.expectedAt) < Date.now()).length} overdue / Recorded
        spend{' '}
        {money(orders.reduce((s, c) => s + Math.round(Number(c.workOrder?.actualCost || 0) * 100), 0) / 100)}
      </p>
      {cases.length > 0 && (
        <details>
          <summary>Review workload and reassign open cases before transfer or deactivation</summary>
          {cases.map((c) => (
            <Link
              className="block text-blue"
              key={c.complaintCode}
              to={'/admin/complaints/' + c.complaintCode}
            >
              {c.complaintCode} / {c.status} {c.workOrder?.code}
            </Link>
          ))}
        </details>
      )}
    </div>
  );
}
function Editor({
  kind,
  row,
  cities,
  wards,
  close,
  task,
}: {
  kind: string;
  row?: Person;
  cities: Person[];
  wards: Person[];
  close: () => void;
  task: ReturnType<typeof useTask>;
}) {
  const [city, set] = useState(row?.municipalityId || '');
  const path = '/admin/' + kind + (row ? '/' + row.id : '');
  const officer = kind === 'officers',
    vendor = kind === 'contractors',
    municipal = kind === 'municipalities',
    staff = officer || kind === 'engineers';
  const scope = (
    <>
      <label>
        Municipality
        <select
          name="municipalityId"
          className={field + ' block w-full'}
          required
          value={city}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Choose municipality</option>
          <Options rows={cities.filter((c) => c.isActive)} />
        </select>
      </label>
      {staff && (
        <label>
          Ward
          <select
            key={city}
            name="wardId"
            className={field + ' block w-full'}
            defaultValue={row?.wardId || ''}
          >
            <option value="">Municipality-wide</option>
            <Options rows={wards.filter((w) => w.municipalityId === city && w.isActive)} />
          </select>
        </label>
      )}
    </>
  );
  function action(e: React.FormEvent<HTMLFormElement>, op = '') {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      body: Record<string, unknown> = Object.fromEntries(form);
    if (!confirm('Confirm ' + (op || 'save') + ' for this ' + singular[kind] + '?')) return;
    task.run(
      async () => {
        if (op) {
          if (op === 'reset-password') await api.post(path + '/' + op, {});
          else
            await api.patch(
              path + '/' + op,
              { ...body, ...(op === 'jurisdiction' ? { wardId: body.wardId || null } : {}) },
              { headers: { 'If-Match': row!.updatedAt } },
            );
          return;
        }
        if (staff && !row?.employeeId && !body.wardId && !row) body.wardId = null;
        if (kind === 'engineers') {
          body.wardId = body.wardId || null;
          body.onLeave = body.availability === 'ON_LEAVE';
          body.isAvailable = body.availability === 'AVAILABLE';
          delete body.availability;
        }
        if (vendor) {
          body.areaIds = form.getAll('areaIds');
          body.isAvailable = form.has('isAvailable');
        }
        if (!officer) body.isActive = form.has('isActive');
        for (const k of Object.keys(body))
          if (body[k] === '') {
            if (k === 'password' || (officer && !row)) delete body[k];
            else body[k] = null;
          }
        if (row) await api.patch(path, { ...body, updatedAt: row.updatedAt });
        else {
          const response = await api.post(path, body);
          if (response.data.data.invitationSent === false) {
            close();
            throw Error('Account created. Invitation failed. Retry password recovery.');
          }
        }
        close();
      },
      op === 'reset-password' ? 'Recovery requested' : 'Saved',
    );
  }
  return (
    <section className={card + ' text-sm'}>
      <div className="flex justify-between">
        <h2 className="font-bold text-navy">
          {row ? 'Manage' : 'New'} {singular[kind]}
        </h2>
        <button onClick={close}>Close</button>
      </div>
      {row && <Impact path={path} kind={kind} row={row} />}
      {municipal && <p>New records have no routing coverage. Geographic verification is separate.</p>}
      {municipal && row && (
        <p>
          Wards{' '}
          {wards
            .filter((w) => w.municipalityId === row.id)
            .map((w) => w.wardName)
            .join(', ') || 'None'}
        </p>
      )}
      <form className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end" onSubmit={(e) => action(e)}>
        {names[kind].map((k) => (
          <label key={k}>
            {label(k)}
            <input
              name={k}
              className={field + ' block w-full'}
              required={
                !['contactPhone', 'contactEmail', 'joinedAt', 'registrationRef'].includes(k) &&
                !(k === 'email' && kind === 'engineers')
              }
              type={k.toLowerCase().includes('email') ? 'email' : k === 'joinedAt' ? 'date' : 'text'}
              defaultValue={
                k === 'joinedAt' ? row?.joinedAt?.slice(0, 10) : String(row?.[k as keyof Person] ?? '')
              }
            />
          </label>
        ))}
        {!municipal && !(row && officer) && scope}
        {!officer && (
          <label>
            <input type="checkbox" name="isActive" defaultChecked={row?.isActive ?? true} /> Active
          </label>
        )}
        {kind === 'engineers' && (
          <label>
            Availability
            <select
              className={field}
              name="availability"
              defaultValue={row ? availability(row) : 'AVAILABLE'}
            >
              <option>AVAILABLE</option>
              <option>ON_LEAVE</option>
              <option>UNAVAILABLE</option>
            </select>
          </label>
        )}
        {vendor && (
          <>
            <label>
              <input type="checkbox" name="isAvailable" defaultChecked={row?.isAvailable ?? true} /> Available
            </label>
            <details>
              <summary>Additional service areas</summary>
              {cities
                .filter((c) => c.id !== city && c.isActive)
                .map((c) => (
                  <label className="block" key={c.id}>
                    <input
                      type="checkbox"
                      name="areaIds"
                      value={c.id}
                      defaultChecked={row?.areas?.some((a) => a.municipalityId === c.id)}
                    />{' '}
                    {c.name}
                  </label>
                ))}
            </details>
          </>
        )}
        {officer && !row ? (
          <label>
            Initial password (15+ characters, leave blank for configured email invitation)
            <input
              type="password"
              autoComplete="new-password"
              className={field + ' w-full'}
              name="password"
              minLength={15}
            />
          </label>
        ) : (
          <label>
            Reason
            <input required minLength={3} name="reason" className={field + ' block w-full'} />
          </label>
        )}
        <button className={button} disabled={task.busy}>
          Save {singular[kind]}
        </button>
      </form>
      {officer && row && (
        <div className="space-y-3 border-t pt-4">
          {['status', 'availability', 'jurisdiction', 'reset-password'].map((op) => (
            <form className="flex gap-3 flex-wrap items-end" key={op} onSubmit={(e) => action(e, op)}>
              {op === 'jurisdiction'
                ? scope
                : op !== 'reset-password' && (
                    <select
                      aria-label={op}
                      className={field}
                      name={op}
                      defaultValue={op === 'status' ? state(row) : availability(row)}
                    >
                      {(op === 'status'
                        ? ['ACTIVE', 'SUSPENDED', 'INACTIVE']
                        : ['AVAILABLE', 'ON_LEAVE', 'UNAVAILABLE']
                      ).map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  )}
              <button
                className={button}
                disabled={task.busy || (op === 'reset-password' && import.meta.env.VITE_ACADEMIC === '1')}
              >
                {op === 'reset-password' && import.meta.env.VITE_ACADEMIC === '1'
                  ? 'Email disabled in demo'
                  : op === 'reset-password'
                    ? 'Send recovery link'
                    : 'Change ' + op}
              </button>
            </form>
          ))}
        </div>
      )}
    </section>
  );
}
