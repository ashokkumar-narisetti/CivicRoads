import { updateEvent } from '../../lib/updates';
import { useState, useEffect } from 'react';
import { subscribe } from '../../lib/queries';
export const card = 'bg-white rounded shadow-sm border border-slate-200 p-5 space-y-3';
export const field = 'bg-white border border-slate-300 rounded px-3 py-2 text-sm min-w-0 max-w-full';
export const button = 'bg-blue text-white rounded px-4 py-2 text-sm font-semibold disabled:opacity-50';
export const title = 'text-2xl font-display font-bold text-navy';
export const money = (n?: number | string | null) =>
  n == null ? 'Unavailable' : '₹ ' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const stamp = (date?: string | null) =>
  date
    ? new Date(date).toLocaleString('en-IN', {
        timeZone: import.meta.env.VITE_REPORT_TIMEZONE || 'Asia/Kolkata',
      })
    : '-';
export type Dates = { period: string; from?: string; to?: string };
export function Period({
  value,
  set,
  fixed = false,
}: {
  fixed?: boolean;
  value: Dates;
  set: (d: Dates) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <select
        hidden={fixed}
        aria-label="Period"
        className={field}
        value={value.period}
        onChange={(e) => set({ period: e.target.value })}
      >
        {Object.entries({
          all: 'All dates',
          today: 'Today',
          '7': 'Last 7 days',
          '30': 'Last 30 days',
          month: 'Current month',
          year: 'Current year',
          custom: 'Custom range',
        }).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      {value.period === 'custom' &&
        (['from', 'to'] as const).map((k) => (
          <label key={k}>
            {k}{' '}
            <input
              className={field}
              type="date"
              required
              value={value[k] || ''}
              onChange={(e) => set({ ...value, [k]: e.target.value })}
            />
          </label>
        ))}
    </div>
  );
}
export function usePortal<T>(url: string, params: object = {}, version = 0) {
  const { q = '', ...rest } = params as Record<string, unknown>;
  const [search, setSearch] = useState(q);
  useEffect(() => {
    if (q === search) return;
    if (!q) {
      setSearch('');
      return;
    }
    const timer = setTimeout(() => setSearch(q), 170);
    return () => clearTimeout(timer);
  }, [q, search]);
  const key = JSON.stringify({ url, params: { ...rest, q: search }, version });
  const [revision, refresh]=useState(0)
  useEffect(()=>{
   const update=()=>refresh(n=>n+1)
   window.addEventListener(updateEvent,update)
   return ()=>window.removeEventListener(updateEvent,update)
  },[])
  const [result, set] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    if (q !== search) return;
    let live = true;
    const query = Object.fromEntries(Object.entries(JSON.parse(key).params).filter(([, v]) => v !== ''));
    if (query.period === 'custom' && (!query.from || !query.to || String(query.from) > String(query.to))) {
      set({ key, error: 'Select a valid date range.' });
      return;
    }
    const request = subscribe(url.startsWith('/admin/') ? url : '/officer/' + url, query, version);
    request.promise
      .then((data) => {
        if (live) set({ key, data: data as T });
      })
      .catch((e) => {
        if (live)
          set({
            key,
            error:
              e.code === 'ECONNABORTED'
                ? 'Request timed out. Please retry.'
                : e.response?.data?.message || 'Unable to load data. Please retry.',
          });
      });
    return () => {
      live = false;
      request.release();
    };
  }, [key, url, version, q, search, revision]);
  return result?.key === key ? result : { data: undefined, error: undefined };
}
export function Pending({ error }: { error?: string }) {
  return (
    <p role="status" className={error ? 'p-4 text-sm' : 'p-4 text-sm bg-slate-100 rounded animate-pulse'}>
      {error || 'Loading...'}
    </p>
  );
}
export type Bars = { name: string; value: number }[];
export type Summary = {
  period: string;
  total: number;
  pending: number;
  submitted: number;
  review: number;
  assigned: number;
  progress: number;
  completed: number;
  rejected: number;
  overdue: number;
  severe: number;
  verification: number;
  hours: number | null;
  resolution: number;
  low: number | null;
  high: number | null;
  actual: number | null;
  verified: number | null;
  demoCount: number;
  orders: number;
  ordersDone: number;
  daily: Bars;
  statuses: Bars;
  severities: Bars;
  hotspots: Bars;
  wards: Bars;
  months: {
    name: string;
    submitted: number;
    resolved: number;
    estimated: number | null;
    verified: number | null;
    actual: number | null;
  }[];
};
export type Notice = {
  id: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  complaintId?: string;
};
export type Inbox = { unread: number; items: Notice[] };
