import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { field, title, Period, money, stamp, usePortal, Pending, type Dates } from './Portal';
type Queue = {
  total: number;
  wards: { id: string; wardName: string }[];
  rows: {
    id: string;
    code: string;
    createdAt: string;
    location: string;
    ward?: string;
    count: number | null;
    severity?: string;
    low: number | null;
    high: number | null;
    demo: boolean;
    verification: string;
    status: string;
    assignee?: string;
    expectedAt?: string;
    overdue: boolean;
  }[];
};
export default function OfficerComplaints() {
  const [dates, period] = useState<Dates>({ period: 'all' });
  const [filters, set] = useState<Record<string, string>>({});
  const [page, go] = useState(1);
  const { search } = useLocation();
  useEffect(() => {
    set({ q: new URLSearchParams(search).get('q') || '' });
    go(1);
  }, [search]);
  const { data, error } = usePortal<Queue>('complaints', { ...dates, ...filters, page });
  function filter(k: string, v: string) {
    go(1);
    set({ ...filters, [k]: v });
  }
  return (
    <div className="space-y-6 max-w-full">
      <h1 className={title}>Complaints Queue</h1>
      <div className="bg-white rounded shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b bg-slate-50 flex flex-wrap items-center gap-3">
          <input
            className={field}
            type="search"
            placeholder="Tracking ID or location"
            value={filters.q || ''}
            onChange={(e) => filter('q', e.target.value)}
          />
          {Object.entries({
            status: ['SUBMITTED', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'],
            severity: ['LOW', 'MODERATE', 'SEVERE', 'CRITICAL'],
            verification: [
              'PENDING',
              'CONFIRMED',
              'MODIFIED',
              'INCORRECT_DETECTION',
              'FIELD_INSPECTION_REQUIRED',
            ],
            sort: ['createdAt', 'complaintCode', 'status', 'potholeCount', 'expectedAt'],
            direction: ['desc', 'asc'],
          }).map(([k, values]) => (
            <select
              key={k}
              aria-label={k}
              value={filters[k] || ''}
              className={field}
              onChange={(e) => filter(k, e.target.value)}
            >
              <option value="">{k}</option>
              {values.map((v) => (
                <option key={v} value={v}>
                  {v.replaceAll('_', ' ').replace(/([a-z])([A-Z])/g, '$1 $2')}
                </option>
              ))}
            </select>
          ))}
          <select
            className={field}
            aria-label="Ward"
            value={filters.wardId || ''}
            onChange={(e) => filter('wardId', e.target.value)}
          >
            <option value="">All wards</option>
            {data?.wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.wardName}
              </option>
            ))}
          </select>
          <label>
            <input
              type="checkbox"
              checked={!!filters.overdue}
              onChange={(e) => filter('overdue', e.target.checked ? 'true' : '')}
            />{' '}
            Overdue
          </label>
          <Period
            value={dates}
            set={(v) => {
              go(1);
              period(v);
            }}
          />
          <button
            className="text-blue font-semibold"
            onClick={() => {
              period({ period: 'all' });
              set({});
              go(1);
            }}
          >
            Reset filters
          </button>
        </div>
        {!data ? (
          <Pending error={error} />
        ) : !data.rows.length ? (
          <p className="p-5">No complaints found.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="text-slate-500 uppercase tracking-wider text-[11px]">
                  <tr>
                    {[
                      'Complaint ID & date',
                      'Location / ward',
                      'Potholes / severity',
                      'Preliminary estimate',
                      'Verification',
                      'Status',
                      'Repair team / deadline',
                      'Action',
                    ].map((h) => (
                      <th key={h} className="p-4">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 [&>td]:p-4">
                      <td>
                        <Link className="font-semibold text-blue" to={r.id}>
                          {r.code}
                        </Link>
                        <br />
                        {stamp(r.createdAt)}
                      </td>
                      <td className="max-w-xs whitespace-normal break-words">
                        {r.location}
                        <br />
                        {r.ward}
                      </td>
                      <td>
                        {r.count ?? '-'} / {r.severity || 'Unassessed'}
                      </td>
                      <td>
                        {r.low == null ? 'Unavailable' : money(r.low) + ' - ' + money(r.high)}{' '}
                        {r.demo && 'Demo'}
                      </td>
                      <td>{r.verification}</td>
                      <td className="text-blue">{r.status}</td>
                      <td className={r.overdue ? 'text-red' : ''}>
                        {r.assignee || 'Unassigned'}
                        <br />
                        {stamp(r.expectedAt)}
                      </td>
                      <td>
                        <Link className="text-blue font-bold" to={r.id}>
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="p-4 flex justify-between">
              <button disabled={page === 1} onClick={() => go(page - 1)}>
                Previous
              </button>
              Page {page} of {Math.ceil(data.total / 10)} - {data.total} reports
              <button disabled={page * 10 >= data.total} onClick={() => go(page + 1)}>
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
