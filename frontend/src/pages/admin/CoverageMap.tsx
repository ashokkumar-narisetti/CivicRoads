import { memo, useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  CircleMarker,
  Circle,
  useMapEvents,
} from 'react-leaflet';
import { api, field } from './Common';
import type { AreaGeometry } from '@repo/shared';
export type Point = [number, number];
export type Parts = Point[][][];
export const coords = (g: AreaGeometry) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const swap = ([x, y]: Point): Point => [y, x];
const positions = (parts: Parts) => parts.map((p) => p.map((r) => r.map(swap)));
const vertex = L.divIcon({
  className: 'vertex rounded-full border-2 border-white shadow bg-blue',
  iconSize: [16, 16],
});
const midpoint = L.divIcon({
  className: 'midpoint bg-white text-blue text-center font-bold rounded-full shadow',
  html: '+',
  iconSize: [16, 16],
});
type Layer = {
  id: string;
  name: string;
  category: string;
  version: number;
  wardId: string | null;
  geometry: AreaGeometry;
};
export type View = { geometry?: AreaGeometry; point?: Point };
type Props = {
  view: View;
  parts: Parts;
  ring: Point;
  edit: boolean;
  erase: boolean;
  click: (p: Point) => void;
  update: (i: number, p?: Point, insert?: boolean) => void;
  previous?: AreaGeometry;
  conflicts: AreaGeometry[];
  point?: Point;
  accuracy: number;
  refresh: number;
  demo: boolean;
};
const LayerShape = memo(function LayerShape({
  geometry,
  color,
  label,
  dashed = false,
}: {
  geometry: AreaGeometry;
  color: string;
  label?: string;
  dashed?: boolean;
}) {
  return (
    <Polygon
      interactive={false}
      positions={positions(coords(geometry))}
      pathOptions={{ color, dashArray: dashed ? '7 6' : undefined, fillOpacity: 0.09, weight: 2 }}
    >
      {label && (
        <Tooltip permanent direction="center">
          {label}
        </Tooltip>
      )}
    </Polygon>
  );
});
function Layers({ refresh, click, view }: { refresh: number; click: Props['click']; view: View }) {
  const [rows, set] = useState<Layer[]>([]),
    [error, warn] = useState(''),
    [tick, move] = useState(0);
  const [show, toggle] = useState([true, true, true]);
  const readout = useRef<HTMLOutputElement>(null);
  const map = useMapEvents({
    click: (e) => click([e.latlng.lng, e.latlng.lat]),
    moveend: () => move((n) => n + 1),
    mousemove: (e) => {
      if (readout.current) readout.current.value = e.latlng.lat.toFixed(6) + ', ' + e.latlng.lng.toFixed(6);
    },
  });
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  useEffect(() => {
    if (view.point) map.setView(swap(view.point), 16, { animate: false });
    if (view.geometry)
      map.fitBounds(L.latLngBounds(positions(coords(view.geometry)).flat(2)), {
        padding: [35, 35],
        maxZoom: 18,
        animate: false,
      });
  }, [map, view]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const b = map.getBounds();
      api
        .get('/admin/boundaries/map', {
          signal: controller.signal,
          params: {
            west: b.getWest(),
            east: b.getEast(),
            north: b.getNorth(),
            south: b.getSouth(),
            tolerance: Math.min(0.05, 180 / 256 / 2 ** map.getZoom()),
          },
        })
        .then((r) => {
          if (!controller.signal.aborted) {
            set(r.data.data);
            warn(r.data.data.length > 100 ? 'Zoom in for all boundaries' : '');
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            set([]);
            warn('Coverage unavailable. Zoom to retry.');
          }
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [map, tick, refresh]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) L.DomEvent.disableClickPropagation(box.current);
  }, []);
  return (
    <>
      {rows.slice(0, 100).map((r) => {
        const i = r.category === 'DEMO' ? 2 : r.wardId ? 1 : 0;
        return (
          show[i] && (
            <LayerShape
              key={r.id}
              geometry={r.geometry}
              color={['#0369a1', '#047857', '#b45309'][i]}
              label={(i === 2 ? 'DEMO / ' : '') + r.name + ' v' + r.version}
              dashed={i === 2}
            />
          )
        );
      })}
      <div ref={box} className="absolute z-[500] bottom-6 left-2 bg-white rounded p-2 shadow max-w-[92%]">
        <div className="flex gap-2 flex-wrap">
          {['City', 'Ward', 'Demo'].map((t, i) => (
            <label key={t} style={{ color: ['#0369a1', '#047857', '#b45309'][i] }}>
              <input
                type="checkbox"
                checked={show[i]}
                onChange={() => toggle(show.map((v, j) => (i === j ? !v : v)))}
              />{' '}
              {t}
            </label>
          ))}
          <span className="text-purple-700">Proposal</span>
          <span className="text-slate-600">Previous</span>
          <span className="text-red-700">Conflict</span>
        </div>
        <output ref={readout} /> {error}
      </div>
    </>
  );
}
export default function CoverageMap(p: Props) {
  const [offline, set] = useState(false),
    [query, search] = useState(''),
    [error, warn] = useState(''),
    [full, expand] = useState(false);
  const [map, bind] = useState<L.Map | null>(null);
  const pending = useRef<AbortController>(null);
  useEffect(() => () => pending.current?.abort(), []);
  function locate(lat: number, lng: number) {
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return warn('Check latitude and longitude.');
    map?.setView([lat, lng], 16, { animate: false });
    warn('');
  }
  const lastLookup = useRef(0);
  async function find() {
    pending.current?.abort();
    const pair = query.trim().split(/[, ]+/).map(Number);
    if (pair.length === 2 && pair.every(Number.isFinite)) return locate(pair[0], pair[1]);
    if (Date.now() - lastLookup.current < 1100) return warn('Wait a moment before searching again.');
    lastLookup.current = Date.now();
    const controller = (pending.current = new AbortController());
    try {
      const endpoint = import.meta.env.VITE_GEOCODER_URL;
      if (endpoint && new URL(endpoint).hostname !== 'nominatim.openstreetmap.org') {
        const url = new URL(endpoint);
        url.searchParams.set('q', query);
        url.searchParams.set('format', 'json');
        url.searchParams.set('limit', '1');
        const [first] = await (await fetch(url, { signal: controller.signal })).json();
        locate(+first.lat, +first.lon);
      } else {
        const { data } = await api.post('/admin/postal/search', { q: query }, { signal: controller.signal });
        locate(data.data.lat, data.data.lon);
      }
    } catch {
      if (!controller.signal.aborted) warn('Place unavailable. Try latitude, longitude.');
    }
  }
  const ring = p.parts[p.ring[0]]?.[p.ring[1]] ?? [];
  return (
    <section
      className={
        full ? 'fixed inset-0 bg-white p-3 z-[2000] flex flex-col gap-2' : 'relative z-0 space-y-2 min-w-0'
      }
    >
      <form
        className="flex flex-wrap gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void find();
        }}
      >
        <input
          className={field + ' flex-1'}
          required
          aria-label="Place or coordinates"
          placeholder="Place or latitude, longitude"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button className={field}>Find</button>
        <button
          className={field}
          type="button"
          onClick={() =>
            navigator.geolocation?.getCurrentPosition(
              (e) => locate(e.coords.latitude, e.coords.longitude),
              () => warn('Location permission unavailable.'),
            )
          }
        >
          Locate me
        </button>
        <button className={field} type="button" onClick={() => expand(!full)}>
          {full ? 'Exit full screen' : 'Full screen'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {offline && (
        <p className="text-xs text-amber-800">Some tiles unavailable. Verify coordinates before drawing.</p>
      )}
      <MapContainer
        ref={bind}
        center={[17.385, 78.487]}
        zoom={11}
        doubleClickZoom={false}
        className={'rounded border ' + (full ? 'flex-1' : 'h-[54vh] min-h-[340px]')}
        style={{ backgroundColor: '#e2e8f0' }}
      >
        <TileLayer
          url={import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'}
          attribution={
            import.meta.env.VITE_TILE_ATTRIBUTION ||
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          }
          eventHandlers={{ tileerror: () => set(true) }}
        />
        <Layers view={p.view} click={p.click} refresh={p.refresh} />
        {p.previous && <LayerShape geometry={p.previous} color="#475569" dashed />}
        {p.parts.map((part, i) =>
          part.map((r, j) => {
            const style = {
              color: p.demo ? '#b45309' : '#7e22ce',
              weight: p.ring[0] === i && p.ring[1] === j ? 4 : 2,
              dashArray: p.demo || j ? '6 5' : undefined,
            };
            return (
              r.length > 0 && (
                <Polyline
                  interactive={false}
                  key={i + '-' + j}
                  positions={(r.length > 2 ? [...r, r[0]] : r).map(swap)}
                  pathOptions={style}
                />
              )
            );
          }),
        )}
        {p.conflicts.map((g, i) => (
          <LayerShape key={i} geometry={g} color="#dc2626" />
        ))}
        {p.edit &&
          ring.map(([x, y], i) => {
            const next = ring[(i + 1) % ring.length];
            return (
              <span key={i}>
                <Marker
                  position={[y, x]}
                  icon={vertex}
                  draggable={!p.erase}
                  eventHandlers={{
                    dragend: (e) => {
                      const q = e.target.getLatLng();
                      p.update(i, [q.lng, q.lat]);
                    },
                    click: () => {
                      if (p.erase) p.update(i);
                    },
                  }}
                />
                {ring.length >= 2 && !p.erase && (
                  <Marker
                    position={[(next[1] + y) / 2, (next[0] + x) / 2]}
                    icon={midpoint}
                    eventHandlers={{
                      click: () => p.update(i + 1, [(next[0] + x) / 2, (next[1] + y) / 2], true),
                    }}
                  />
                )}
              </span>
            );
          })}
        {p.point && (
          <>
            <CircleMarker center={swap(p.point)} radius={6} />
            <Circle center={swap(p.point)} radius={p.accuracy} />
          </>
        )}
      </MapContainer>
    </section>
  );
}
