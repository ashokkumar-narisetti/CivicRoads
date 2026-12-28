import { useState } from 'react';
import axios from 'axios';
import { Period, field, button, card, usePortal } from '../officer/Portal';
export { button, card, field, title, money, stamp, Pending, usePortal } from '../officer/Portal';
export { api } from '../../lib/api';
export type Params = Record<string, string>;
export type Person = {
  coverage?:string;
  id: string;
  name: string;
  wardName: string;
  wardNumber: string;
  municipalityId: string;
  wardId: string;
  isActive: boolean;
  isAvailable: boolean;
  onLeave: boolean;
  suspended: boolean;
  areas?: { municipalityId: string }[];
  boundaryVerified: boolean;
  updatedAt: string;
  _count: Record<string, number>;
  email: string;
  phone: string;
  employeeId: string;
  designation: string;
  joinedAt: string;
  lastLoginAt: string;
  vendorId: string;
  code: string;
  createdAt: string;
};
export function useList(kind: string, version = 0) {
  return usePortal<Person[]>('/admin/' + kind, {}, version);
}
export const label = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());
export const state = (p: Person) => (p.suspended ? 'SUSPENDED' : p.isActive ? 'ACTIVE' : 'INACTIVE');
export const availability = (p: Person) =>
  p.onLeave ? 'ON_LEAVE' : p.isAvailable ? 'AVAILABLE' : 'UNAVAILABLE';
export function useTask() {
  const [busy, set] = useState(false),
    [notice, say] = useState(''),
    [version, refresh] = useState(0);
  async function run(job: () => Promise<unknown>, message = 'Saved') {
    if (busy) return;
    say('');
    set(true);
    try {
      await job();
      refresh((x) => x + 1);
      say(message);
    } catch (e) {
      say(
        (axios.isAxiosError(e) && e.response?.data?.message) ||
          (e instanceof Error ? e.message : 'Unable to save. Check your entries.'),
      );
    } finally {
      set(false);
    }
  }
  return {
    busy,
    run,
    version,
    status: notice ? (
      <p role="status" className="bg-blue/10 text-navy text-sm p-3 rounded">
        {notice}
      </p>
    ) : null,
  };
}
export function Options({ rows }: { rows?: Person[] }) {
  return (
    <>
      {rows?.map((p) => (
        <option value={p.id} key={p.id}>
          {p.wardName || p.name} {p.employeeId || p.code || p.wardNumber || p.vendorId}
        </option>
      ))}
    </>
  );
}
export function Filters({
  value,
  set,
  audit = false,
  orders = false,
  registry = false,
  fixedPeriod = false,
}: {
  value: Params;
  set: (p: Params) => void;
  audit?: boolean;
  orders?: boolean;
  registry?: boolean;
  fixedPeriod?: boolean;
}) {
  const { period = 'all', from, to } = value;
  const prop = (k: string) => ({
    className: field,
    'aria-label': label(k),
    value: value[k] || '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      set({
        ...value,
        [k]: e.target.value,
        ...(k === 'municipalityId' ? { wardId: '', officerId: '', engineerId: '', contractorId: '' } : {}),
      }),
  });
  const select = (k: string, items: string[], title = label(k)) => (
    <select {...prop(k)}>
      <option value="">{title}</option>
      {items.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
  return (
    <div className={card + ' flex flex-wrap items-center gap-2 space-y-0'}>
      {(!fixedPeriod || period === 'custom') && (
        <Period
          fixed={fixedPeriod}
          value={{ period, from, to }}
          set={(p) => set({ ...value, from: '', to: '', ...p })}
        />
      )}
      <input {...prop('q')} placeholder={audit ? 'Search activity' : 'Tracking ID or address'} />
      {audit ? (
        <>
          <input {...prop('actor')} placeholder="Actor" />
          <input {...prop('event')} placeholder="Event type" />
        </>
      ) : (
        <>
          {['municipalities', 'wards', 'officers', ...(orders ? ['contractors', 'engineers'] : [])].map(
            (kind, i) => {
              const name = ['municipality', 'ward', 'officer', 'contractor', 'engineer'][i];
              return (
                <Lookup
                  key={kind}
                  kind={kind}
                  city={value.municipalityId}
                  attrs={prop(name + 'Id')}
                  name={name}
                />
              );
            },
          )}
          {select('status', [
            'SUBMITTED',
            'UNDER_REVIEW',
            'ASSIGNED',
            'IN_PROGRESS',
            'COMPLETED',
            'REJECTED',
          ])}
          {select('severity', ['LOW', 'MODERATE', 'SEVERE', 'CRITICAL'])}
          {registry && (
            <>
              {select('routingStatus', [
                'PENDING',
                'UNMATCHED',
                'MANUAL_REVIEW',
                'AMBIGUOUS',
                'FAILED',
                'NO_OFFICER_AVAILABLE',
                'ASSIGNED',
              ])}
              {select('aiStatus', ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'])}
              {orders
                ? select('orders', ['open', 'overdue', 'completed'], 'All orders')
                : select('overdue', ['true'], 'Overdue only')}
              {select('sort', ['createdAt', 'complaintCode', 'status', 'potholeCount', 'expectedAt'])}
              {select('direction', ['asc', 'desc'])}
            </>
          )}
        </>
      )}
      <button className="text-sm font-semibold text-blue" onClick={() => set({})}>
        Reset filters
      </button>
    </div>
  );
}
function Lookup({
  kind,
  city,
  attrs,
  name,
}: {
  kind: string;
  city?: string;
  attrs: React.SelectHTMLAttributes<HTMLSelectElement>;
  name: string;
}) {
  const { data: options } = usePortal<Record<string, Person[]>>('/admin/lookups');
  const data = options?.[kind];
  return (
    <select {...attrs}>
      <option value="">All {name} records</option>
      <Options
        rows={data?.filter(
          (p) =>
            !city ||
            !p.municipalityId ||
            p.municipalityId === city ||
            p.areas?.some((a) => a.municipalityId === city),
        )}
      />
    </select>
  );
}
export function Pager({ page, set, total }: { page: number; set: (n: number) => void; total: number }) {
  return (
    <div className="flex gap-3 items-center text-sm">
      <button className={button} disabled={page <= 1} onClick={() => set(page - 1)}>
        Previous
      </button>
      {total ? total + ' results / page ' + page : 'No matching records'}
      <button className={button} disabled={total <= page * 10} onClick={() => set(page + 1)}>
        Next
      </button>
    </div>
  );
}
export function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-auto border border-slate-200 rounded bg-white">
      <table className="text-left text-sm w-full text-slate-700">
        <thead className="bg-slate-50 text-navy">
          <tr>
            {head.map((x) => (
              <th key={x} className="p-3 whitespace-nowrap">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-slate-100 hover:bg-blue/5">
              {row.map((x, j) => (
                <td key={j} className="p-3 min-w-24 align-top break-words max-w-sm">
                  {x ?? '-'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="p-4">No matching records</p>}
    </div>
  );
}
