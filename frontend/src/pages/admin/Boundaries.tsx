import { useState, useMemo } from 'react';
import { geometry, parseGeoJSON, type AreaGeometry } from '@repo/shared';
import {
  api,
  useList,
  usePortal,
  useTask,
  Options,
  button,
  card,
  title,
  field,
  Pending,
  stamp,
} from './Common';
import CoverageMap, { coords, type Parts, type Point, type View } from './CoverageMap';
type Review = {
  officerNames: string[];
  wardNames: string[];
  area: number;
  perimeter: number;
  previous?: AreaGeometry;
  added: number;
  removed: number;
  inside: number;
  changed: number;
  unresolved: number;
  orders: number;
  officers: number;
  wards: number;
  confirmation?: string;
  conflicts: { geometry: AreaGeometry; message: string }[];
};
type Row = {
  id: string;
  municipalityId: string;
  wardId?: string;
  version: number;
  category: string;
  status: string;
  geometry: AreaGeometry;
  description: string;
  reference?: string;
  reason: string;
  documentDate?: string;
  createdAt: string;
  basedOnId?: string;
  events: { event: string; reason: string; actorId: string; createdAt: string }[];
};
type FileRow = {
  geometry: AreaGeometry;
  fields: string[];
  municipalityId: string;
  wardId: string;
  review?: Review;
  error?: string;
};
type Simulation = {
  review?: string;
  reason: string;
  proposed: string;
  eligible: { id: string; name: string; workload: number }[];
  matches: { kind: string; id: string; version: number; category: string; name: string; covers: boolean }[];
};
const path = '/admin/boundaries';
async function post<T>(url: string, data: unknown): Promise<T> {
  return (await api.post(path + url, data)).data.data;
}
async function get<T>(url: string): Promise<T> {
  return (await api.get(path + '/' + url)).data.data;
}
const empty: Parts = [[[]]];
const actions: Record<string, string[]> = {
  DRAFT: ['SUBMIT', 'ARCHIVE'],
  PENDING_VERIFICATION: ['VERIFY', 'ARCHIVE'],
  VERIFIED: ['ACTIVATE', 'ARCHIVE'],
  ACTIVE: ['DEACTIVATE'],
  INACTIVE: ['ARCHIVE'],
  ARCHIVED: [],
};
function toShape(parts: Parts, multi: boolean): AreaGeometry {
  const closed = parts.map((p) => p.map((r) => (r.length ? [...r, r[0]] : [])));
  return multi || parts.length > 1
    ? { type: 'MultiPolygon', coordinates: closed }
    : { type: 'Polygon', coordinates: closed[0] };
}
const tabs = ['Draw', 'Import', 'History', 'Simulator'];
export default function Boundaries() {
  const task = useTask(),
    [refresh, reload] = useState(0);
  const cities = useList('municipalities'),
    wards = useList('wards');
  const query = new URLSearchParams(window.location.search);
  const [postal, setPostal] = useState(query.has('postal'));
  const [tab, open] = useState(postal ? 'Simulator' : 'Draw'),
    [municipalityId, city] = useState(''),
    [wardId, ward] = useState(''),
    [category, classify] = useState('ADMIN_DEFINED');
  const [description, describe] = useState(''),
    [reference, ref] = useState(''),
    [documentDate, date] = useState(''),
    [reason, explain] = useState('');
  const [past, undo] = useState<Parts[]>([]),
    [future, redo] = useState<Parts[]>([]),
    [parts, set] = useState<Parts>(empty),
    [ring, focus] = useState<Point>([0, 0]),
    [erase, remove] = useState(false);
  const [row, select] = useState<Row>(),
    [base, from] = useState<Row>(),
    [view, zoom] = useState<View>(
      query.has('lat') &&
        Math.abs(Number(query.get('lat'))) <= 90 &&
        Math.abs(Number(query.get('lng'))) <= 180
        ? { point: [Number(query.get('lng')), Number(query.get('lat'))] }
        : {},
    ),
    [review, show] = useState<Review>();
  const [offset, page] = useState(0),
    [ids, check] = useState<string[]>([]),
    [imports, load] = useState<FileRow[]>([]),
    [index, pick] = useState(0);
  const [lat, latitude] = useState(query.get('lat') || ''),
    [lng, longitude] = useState(query.get('lng') || ''),
    [accuracy, radius] = useState(query.get('accuracy') || '5'),
    [result, propose] = useState<Simulation>(),
    [scenario, overlay] = useState(false);
  const history = usePortal<Row[]>(path, { municipalityId, wardId, offset }, refresh);
  const demo = category === 'DEMO';
  const target = { municipalityId, wardId: wardId || null, category };
  const meta = { description, reference, documentDate: documentDate || undefined, reason };
  const shape = useMemo(() => toShape(parts, base?.geometry.type === 'MultiPolygon'), [parts, base]);
  const active =
    tab === 'Import'
      ? imports[index]?.geometry
      : tab === 'History'
        ? row?.geometry
        : tab === 'Draw'
          ? shape
          : undefined;
  const info = tab === 'Import' ? imports[index]?.review : tab === 'Simulator' ? undefined : review;
  function reset(p: Parts = empty, source?: Row) {
    set(p);
    from(source);
    undo([]);
    redo([]);
    focus([0, 0]);
    remove(false);
    show(undefined);
    select(undefined);
    explain('');
  }
  function change(p: Parts, i = ring[0], j = ring[1]) {
    undo([...past.slice(-39), parts]);
    redo([]);
    show(undefined);
    set(p);
    focus([i, j]);
  }
  function update(k: number, point?: Point, insert = false) {
    const next = structuredClone(parts);
    next[ring[0]][ring[1]].splice(k, insert ? 0 : 1, ...(point ? [point] : []));
    change(next);
  }
  function click(point: Point) {
    if (task.busy) return;
    if (tab === 'Draw' && !erase) update(parts[ring[0]][ring[1]].length, point, true);
    if (tab === 'Simulator') {
      latitude(String(point[1]));
      longitude(String(point[0]));
      propose(undefined);
    }
  }
  function switchTab(t: string) {
    if (tab === t) return;
    open(t);
    show(undefined);
    propose(undefined);
    if (t !== 'History') select(undefined);
  }
  function environment(value: string) {
    classify(value);
    show(undefined);
    propose(undefined);
    load((current) => current.map((r) => ({ ...r, review: undefined })));
  }
  async function preview() {
    const valid = geometry.safeParse(shape);
    if (!valid.success) throw Error(valid.error.issues[0].message);
    show(await post<Review>('/preview', { ...target, geometry: shape }));
  }
  async function inspect(id: string) {
    const v = await get<Row>(id);
    select(v);
    environment(v.category);
    zoom({ geometry: v.geometry });
    explain('');
    show(undefined);
    show(await get<Review>(id + '/impact'));
  }
  function revise(v: Row) {
    reset(
      coords(v.geometry).map((p) => p.map((r) => r.slice(0, -1))),
      v,
    );
    describe(v.description);
    ref(v.reference || '');
    date(v.documentDate?.slice(0, 10) || '');
    open('Draw');
  }
  async function save() {
    const items =
      tab === 'Draw'
        ? [{ ...target, ...meta, geometry: shape, basedOnId: base?.id }]
        : imports.map((r) => ({
            ...meta,
            category,
            geometry: r.geometry,
            municipalityId: r.municipalityId,
            wardId: r.wardId || null,
          }));
    const [v] = await post<Row[]>('/drafts', { items });
    reset();
    load([]);
    city(v.municipalityId);
    ward(v.wardId || '');
    page(0);
    reload((n) => n + 1);
    open('History');
    await inspect(v.id);
    load([]);
  }
  async function transition(action: string) {
    if (!row) return;
    const confirm = ['ACTIVATE', 'DEACTIVATE'].includes(action);
    if (
      confirm &&
      !window.confirm(
        action +
          ' ' +
          row.category +
          ' v' +
          row.version +
          '? Review the impact first. Existing assignments will remain unchanged.',
      )
    )
      return;
    await post('/' + row.id + '/transition', {
      action,
      remarks: reason,
      confirmation: review?.confirmation,
      confirmed: confirm || undefined,
    });
    reload((n) => n + 1);
    await inspect(row.id);
  }
  function mapping(m: string, w: string, apply: (m: string, w: string) => void) {
    return (
      <div className="flex flex-wrap gap-2">
        <select
          className={field + ' flex-1'}
          aria-label="Municipality"
          value={m}
          onChange={(e) => apply(e.target.value, '')}
        >
          <option value="">Select municipality</option>
          <Options rows={cities.data?.filter((c) => c.isActive)} />
        </select>
        <select
          className={field + ' flex-1'}
          aria-label="Ward"
          value={w}
          onChange={(e) => apply(m, e.target.value)}
        >
          <option value="">Whole municipality</option>
          <Options rows={wards.data?.filter((x) => x.isActive && x.municipalityId === m)} />
        </select>
      </div>
    );
  }
  async function read(file: File) {
    load([]);
    if (!/\.(geojson|json)$/i.test(file.name) || file.size > 1800000)
      throw Error('Choose a .geojson or .json under 1.8 MB.');
    try {
      const rows = parseGeoJSON(JSON.parse(await file.text()));
      load(rows.map((r) => ({ ...r, municipalityId, wardId })));
      pick(0);
      zoom({ geometry: rows[0].geometry });
    } catch (e) {
      throw Error(
        (e as { issues?: { message: string; path: string[] }[] }).issues
          ?.map((x) => x.path.join('.') + ' ' + x.message)
          .slice(0, 3)
          .join(' / ') || 'Invalid GeoJSON. Check WGS84 positions and limits.',
      );
    }
  }
  async function validateFile() {
    if (imports.some((item) => !item.municipalityId))
      throw Error('Map each feature to a municipality first.');
    const items = imports.map((item) => ({
      municipalityId: item.municipalityId,
      wardId: item.wardId || null,
      category,
      geometry: item.geometry,
    }));
    const rows = await post<Pick<FileRow, 'error' | 'review'>[]>('/import-preview', { items });
    load(imports.map((item, i) => ({ ...item, review: rows[i].review, error: rows[i].error })));
  }
  async function download() {
    const data = await post('/export', { ids });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/geo+json' }));
    link.download = 'boundaries.geojson';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const point: Point | undefined =
    tab === 'Simulator' && lat && lng && Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180
      ? [+lng, +lat]
      : undefined;
  return (
    <fieldset disabled={task.busy} className="min-w-0 space-y-3 text-sm text-slate-700">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <h1 className={title}>Boundary management</h1>
        <div className="flex flex-wrap gap-1">
          {tabs.map((t) => (
            <button key={t} className={t === tab ? button : field} onClick={() => switchTab(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      {history.error && tab !== 'History' && <Pending error={history.error} />}
      {cities.error || wards.error ? <Pending error={cities.error || wards.error} /> : null}
      {mapping(municipalityId, wardId, (m, w) => {
        city(m);
        ward(w);
        page(0);
        reset();
        describe('');
        ref('');
        date('');
      })}
      {task.busy ? <Pending /> : task.status}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_355px] items-start">
        <div className="min-w-0 space-y-2">
          <CoverageMap
            view={view}
            parts={tab === 'Draw' ? parts : active ? coords(active) : []}
            ring={ring}
            edit={tab === 'Draw' && !task.busy}
            erase={erase}
            click={click}
            update={update}
            previous={info?.previous}
            conflicts={info?.conflicts.map((c) => c.geometry).filter(Boolean) ?? []}
            point={point}
            accuracy={Math.max(0, Math.min(+accuracy || 0, 100000))}
            refresh={refresh}
            demo={demo}
          />
          <div className="flex gap-1 flex-wrap">
            {active && (
              <button
                className={field}
                disabled={!geometry.safeParse(active).success}
                onClick={() => zoom({ geometry: active })}
              >
                Zoom to boundary
              </button>
            )}
            {tab === 'Draw' && (
              <>
                <button
                  className={field}
                  disabled={!past.length}
                  onClick={() => {
                    redo([parts, ...future]);
                    set(past.at(-1)!);
                    undo(past.slice(0, -1));
                    focus([0, 0]);
                    show(undefined);
                  }}
                >
                  Undo
                </button>
                <button
                  className={field}
                  disabled={!future.length}
                  onClick={() => {
                    undo([...past, parts]);
                    set(future[0]);
                    redo(future.slice(1));
                    focus([0, 0]);
                    show(undefined);
                  }}
                >
                  Redo
                </button>
                <button className={erase ? button : field} onClick={() => remove(!erase)}>
                  {erase ? 'Finish removal' : 'Remove vertex'}
                </button>
                <button className={field} onClick={() => reset()}>
                  Cancel editing
                </button>
              </>
            )}
          </div>
          {info && (
            <section className={card}>
              <h2 className="font-bold text-navy">Coverage impact {demo ? ' / simulation only' : ''}</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {Object.entries({
                  'Area km2': info.area.toFixed(5),
                  'Perimeter km': info.perimeter.toFixed(3),
                  'Added km2': info.added.toFixed(5),
                  'Removed km2': info.removed.toFixed(5),
                  'Reports inside': info.inside,
                  Unresolved: info.unresolved,
                  'Open orders': info.orders,
                  'Officers in scope': info.officers,
                  'Active wards in scope': info.wards,
                  'Points changing coverage': info.changed,
                }).map(([label, value]) => (
                  <div key={label}>
                    <strong className="block text-navy">{value}</strong>
                    {label}
                  </div>
                ))}
              </div>
              <p>
                Counts include confirmed points. Unresolved reports and orders cover both footprints.{' '}
                {demo
                  ? 'Operational routing is unchanged.'
                  : 'Only future routing changes. Existing assignments stay in place.'}
              </p>
              <details>
                <summary>Wards and officer directory</summary>
                <p>{info.wardNames.join(', ') || 'No active wards'}</p>
                <p>{info.officerNames.join(', ') || 'No officer records'}</p>
              </details>
              {info.conflicts.length ? (
                info.conflicts.map((c, i) => (
                  <p role="alert" className="text-red-700" key={i}>
                    {c.message}
                  </p>
                ))
              ) : (
                <p className="text-emerald-800">No active conflicts detected</p>
              )}
            </section>
          )}
        </div>
        <div className={card + ' min-w-0 break-words'}>
          {tab !== 'History' && !(postal && tab === 'Simulator') && (
            <label className="block">
              Source and environment
              <select
                className={field + ' w-full'}
                value={category}
                onChange={(e) => environment(e.target.value)}
                aria-label="Source"
              >
                <option value="ADMIN_DEFINED">Administrator defined / operational</option>
                <option value="OFFICIAL">Official / evidence required</option>
                <option value="DEMO">Demo / simulation only</option>
              </select>
            </label>
          )}
          {demo && <p className="bg-amber-100 rounded p-2">DEMO / excluded from citizen routing</p>}
          {tab === 'Draw' && (
            <>
              <h2 className="font-bold text-navy">{base ? 'Revise v' + base.version : 'New boundary'}</h2>
              <p>
                Click to add points. Drag a vertex to move it or click + to insert. Rings close automatically.
              </p>
              <select
                aria-label="Ring"
                className={field + ' w-full'}
                value={ring.join(',')}
                onChange={(e) => focus(e.target.value.split(',').map(Number) as Point)}
              >
                {parts.flatMap((p, i) =>
                  p.map((r, j) => (
                    <option key={i + ',' + j} value={i + ',' + j}>
                      Part {i + 1} / {j ? 'Hole ' + j : 'Exterior'} ({r.length})
                    </option>
                  )),
                )}
              </select>
              <div className="flex flex-wrap gap-1">
                <button className={field} onClick={() => change([...parts, [[]]], parts.length, 0)}>
                  Add part
                </button>
                <button
                  className={field}
                  onClick={() => {
                    const n = structuredClone(parts);
                    n[ring[0]].push([]);
                    change(n, ring[0], n[ring[0]].length - 1);
                  }}
                >
                  Add hole
                </button>
                <button
                  className={field}
                  onClick={() => {
                    const n = structuredClone(parts);
                    if (ring[1]) n[ring[0]].splice(ring[1], 1);
                    else n.splice(ring[0], 1);
                    change(n.length ? n : empty, 0, 0);
                  }}
                >
                  Delete ring
                </button>
              </div>
              <button
                className={button}
                disabled={!municipalityId}
                onClick={() => task.run(preview, 'Review coverage below the map')}
              >
                Validate and preview
              </button>
            </>
          )}

          {tab === 'Import' && (
            <>
              <h2 className="font-bold">GeoJSON / WGS84</h2>
              <p>
                Longitude, latitude. Up to 25 features and 10,000 positions. Check each mapping against active
                coverage. Drafts can overlap each other.
              </p>
              <input
                className="w-full"
                type="file"
                accept=".geojson,.json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) task.run(() => read(file), 'Check feature mappings');
                  e.target.value = '';
                }}
              />
              <p>{imports.length} features</p>
              {imports.map((item, i) => (
                <div key={i} className="space-y-2 border-t py-2">
                  <button
                    className={i === index ? button : field}
                    onClick={() => {
                      pick(i);
                      zoom({ geometry: item.geometry });
                    }}
                  >
                    Preview {i + 1} / {item.geometry.type}
                  </button>
                  <p>Fields / {item.fields.join(', ') || 'None'}</p>
                  {mapping(item.municipalityId, item.wardId, (m, w) =>
                    load(
                      imports.map((r, j) =>
                        j === i
                          ? { ...r, municipalityId: m, wardId: w, review: undefined, error: undefined }
                          : r,
                      ),
                    ),
                  )}
                  {item.error && <p className="text-red-700">{item.error}</p>}
                  {item.review && (
                    <p>
                      {item.review.area.toFixed(5)} km2 / {item.review.conflicts.length} conflicts
                    </p>
                  )}
                </div>
              ))}
              <button
                className={field}
                disabled={!imports.length}
                onClick={() => task.run(validateFile, 'Review each feature before saving')}
              >
                Validate features
              </button>
            </>
          )}
          {(tab === 'Draw' || tab === 'Import') && (
            <>
              <label className="block">
                Source description
                <input
                  className={field + ' w-full'}
                  value={description}
                  onChange={(e) => describe(e.target.value)}
                />
              </label>
              <label className="block">
                Reference or URL
                <input
                  className={field + ' w-full'}
                  value={reference}
                  onChange={(e) => ref(e.target.value)}
                />
              </label>
              <label className="block">
                Document date
                <input
                  className={field + ' w-full'}
                  type="date"
                  value={documentDate}
                  onChange={(e) => date(e.target.value)}
                />
              </label>
              <label className="block">
                Modification reason
                <input
                  className={field + ' w-full'}
                  value={reason}
                  onChange={(e) => explain(e.target.value)}
                />
              </label>
              <button
                className={button}
                disabled={
                  reason.trim().length < 3 ||
                  description.trim().length < 3 ||
                  (tab === 'Draw' ? !info : !imports.length || imports.some((r) => !r.review))
                }
                onClick={() => task.run(save, 'Draft saved')}
              >
                Save as draft
              </button>
            </>
          )}
          {tab === 'History' && (
            <>
              <h2 className="font-bold">Boundary history</h2>
              {!municipalityId ? (
                <p>Select a municipality to see its versions.</p>
              ) : !history.data ? (
                <Pending error={history.error} />
              ) : (
                <>
                  {!history.data.length && <p>No versions yet</p>}
                  {history.data.map((v) => (
                    <div key={v.id} className="flex gap-2 items-center">
                      <input
                        type="checkbox"
                        aria-label={'Select v' + v.version}
                        checked={ids.includes(v.id)}
                        onChange={() => {
                          check(ids.includes(v.id) ? ids.filter((x) => x !== v.id) : [...ids, v.id]);
                          propose(undefined);
                        }}
                      />
                      <button
                        className={(row?.id === v.id ? button : field) + ' flex-1 text-left'}
                        onClick={() => task.run(() => inspect(v.id), 'Version loaded')}
                      >
                        v{v.version} / {v.status} / {v.category}
                      </button>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-1">
                    <button className={field} disabled={!offset} onClick={() => page(offset - 15)}>
                      Previous
                    </button>
                    <button
                      className={field}
                      disabled={history.data.length < 15}
                      onClick={() => page(offset + 15)}
                    >
                      Next
                    </button>
                  </div>
                </>
              )}
              <div className="flex flex-wrap gap-1">
                <button
                  className={field}
                  disabled={!ids.length || ids.length > 25}
                  onClick={() => task.run(download, 'Export prepared')}
                >
                  Export selected ({ids.length})
                </button>
                <button
                  className={field}
                  onClick={() => {
                    check([]);
                    propose(undefined);
                  }}
                >
                  Clear
                </button>
              </div>
              {row && (
                <>
                  <h3 className="font-bold">
                    v{row.version} / {row.status} / {row.category}
                  </h3>
                  <p>
                    {row.description} {row.reference} {row.documentDate?.slice(0, 10)}
                  </p>
                  <p>
                    {row.reason} / {stamp(row.createdAt)}
                  </p>
                  {ids.length === 1 && ids[0] !== row.id && (
                    <button
                      className={field}
                      onClick={() =>
                        task.run(
                          async () =>
                            show(
                              await post<Review>('/preview', {
                                ...target,
                                geometry: row.geometry,
                                compare: ids[0],
                              }),
                            ),
                          'Comparing with checked version. Reload impact before changing status.',
                        )
                      }
                    >
                      Compare with checked version
                    </button>
                  )}
                  {info && !info.confirmation && (
                    <button
                      className={field}
                      onClick={() => task.run(() => inspect(row.id), 'Impact refreshed')}
                    >
                      Reload impact
                    </button>
                  )}
                  {row.basedOnId && <p>Based on {row.basedOnId}</p>}
                  <button className={field} onClick={() => revise(row)}>
                    Edit or restore as new draft
                  </button>
                  {row.status !== 'ARCHIVED' && (
                    <label className="block">
                      Review remarks
                      <input
                        className={field + ' w-full'}
                        value={reason}
                        onChange={(e) => explain(e.target.value)}
                      />
                    </label>
                  )}
                  {['ACTIVE', 'VERIFIED'].includes(row.status) && (
                    <p>
                      Check the impact under the map before confirming.{' '}
                      {row.status === 'ACTIVE'
                        ? 'Deactivation removes this coverage.'
                        : 'Activation replaces current coverage.'}
                    </p>
                  )}
                  <div className="flex gap-1 flex-wrap">
                    {actions[row.status].map((a) => (
                      <button
                        key={a}
                        className={a === 'ARCHIVE' ? field : button}
                        disabled={
                          reason.trim().length < 3 ||
                          (a !== 'ARCHIVE' && (!info?.confirmation || !!info.conflicts.length))
                        }
                        onClick={() => task.run(() => transition(a), 'Review finished')}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                  {row.events.map((e, i) => (
                    <p key={i} className="text-xs border-t pt-2">
                      {e.event} / {stamp(e.createdAt)}
                      <br />
                      {e.reason} / {e.actorId}
                    </p>
                  ))}
                </>
              )}
            </>
          )}
          {tab === 'Simulator' && (
            <>
              <h2 className="font-bold">Routing simulator</h2>
              <select
                aria-label="Simulation method"
                className={field}
                value={postal ? 'postal' : 'boundary'}
                onChange={(e) => setPostal(e.target.value === 'postal')}
              >
                <option value="boundary">Boundary based</option>
                <option value="postal">PIN code based</option>
              </select>
              {postal ? (
                <PostalSimulation
                  key={[lat, lng, accuracy].join('/')}
                  point={point}
                  accuracy={accuracy}
                  locate={(x, y, a) => {
                    click([x, y]);
                    zoom({ point: [x, y] });
                    radius(String(a));
                  }}
                />
              ) : (
                <>
                  <p>
                    Click the map or enter a point. Select drafts in History to override active coverage. Both
                    operational sources share one environment.
                  </p>
                  <label className="block">
                    <input
                      type="checkbox"
                      checked={scenario}
                      onChange={() => {
                        overlay(!scenario);
                        propose(undefined);
                      }}
                    />{' '}
                    Use selected versions ({ids.length})
                  </label>
                </>
              )}
              {[
                ['Latitude', lat, latitude],
                ['Longitude', lng, longitude],
                ['GPS accuracy in metres', accuracy, radius],
              ].map(([label, value, setValue]) => (
                <label key={String(label)} className="block">
                  {String(label)}
                  <input
                    className={field + ' w-full'}
                    type="number"
                    step="any"
                    value={String(value)}
                    onChange={(e) => {
                      (setValue as typeof latitude)(e.target.value);
                      propose(undefined);
                    }}
                  />
                </label>
              ))}
              {!postal && (
                <button
                  className={button}
                  disabled={
                    !point || !accuracy || +accuracy < 0 || +accuracy > 100000 || (scenario && !ids.length)
                  }
                  onClick={() =>
                    task.run(async () => {
                      zoom({ point });
                      propose(
                        await post<Simulation>('/simulate', {
                          latitude: +lat,
                          longitude: +lng,
                          accuracy: +accuracy,
                          demo,
                          ids: scenario ? ids : [],
                        }),
                      );
                    }, 'Simulation only. No assignment made.')
                  }
                >
                  Run simulation
                </button>
              )}
              {!postal && result && (
                <div className="space-y-2">
                  <strong>
                    {result.review || 'Matched'} / {result.proposed || 'No assignment'}
                  </strong>
                  {result.matches.map((m, i) => (
                    <p key={i}>
                      {m.kind} / {m.name} v{m.version} / {m.category} / {m.covers ? 'inside' : 'near edge'}
                    </p>
                  ))}
                  <p>{result.reason}</p>
                  {result.eligible.map((e) => (
                    <p key={e.id}>
                      {e.name} / {e.workload} active
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </fieldset>
  );
}

type PostalResult = {
  geo: {
    address: { locality?: string; district?: string; postalCode?: string };
    provider: string;
    cacheHit?: boolean;
  };
  mapping?: { id: string; municipality: { name: string }; displayName: string };
  eligible: Simulation['eligible'];
  proposed?: string;
  reason: string;
  ms: number;
};
function PostalSimulation({
  point,
  accuracy,
  locate,
}: {
  point?: Point;
  accuracy: string;
  locate: (x: number, y: number, a: number) => void;
}) {
  const [pin, set] = useState(''),
    [result, show] = useState<PostalResult>();
  const task = useTask();
  return (
    <div className="space-y-2">
      <p>
        Academic simulation only. Enter a PIN or leave it empty to check the selected road point. Coordinates
        may be sent to the configured geocoder. &copy; OpenStreetMap contributors.
      </p>
      <input
        className={field}
        placeholder="Six-digit PIN"
        value={pin}
        onChange={(e) => {
          set(e.target.value);
          show(undefined);
        }}
      />
      <button
        className={field}
        onClick={() =>
          navigator.geolocation.getCurrentPosition(
            (p) => locate(p.coords.longitude, p.coords.latitude, p.coords.accuracy),
            () => window.alert('Location unavailable'),
          )
        }
      >
        Use current location
      </button>
      <button
        className={button}
        disabled={task.busy || (!pin && !point)}
        onClick={() =>
          task.run(async () => {
            show(undefined);
            const r = await api.post(
              '/admin/postal/simulate',
              pin
                ? { postalCode: pin }
                : { latitude: point![1], longitude: point![0], accuracy: accuracy ? +accuracy : null },
            );
            show(r.data.data);
          }, 'No assignment made')
        }
      >
        Simulate PIN routing
      </button>
      {task.status}
      {result && (
        <div className="space-y-2">
          <p>
            {result.geo.provider} / {result.ms} ms{' '}
            {result.geo.cacheHit === undefined ? '' : result.geo.cacheHit ? 'Cache hit' : 'Cache miss'}
          </p>
          <strong>
            {result.geo.address.postalCode} {result.geo.address.locality || result.geo.address.district} /{' '}
            {result.mapping?.municipality.name || 'No municipality'}
          </strong>
          <p>
            {result.mapping?.displayName} {result.mapping?.id}
          </p>
          <p>Proposed officer / {result.proposed || 'None'}</p>
          <p>{result.reason}</p>
          {result.eligible.map((e) => (
            <p key={e.id}>
              {e.name} / {e.workload} active
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
