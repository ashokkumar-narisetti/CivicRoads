import { useState } from 'react';
import { Suspense, lazy, useEffect, useRef } from 'react';
import { useAuth } from '../../lib/auth';
import { card, Period, title, usePortal, Pending, money, type Summary, type Dates } from './Portal';

const Plot = lazy(() => import('./ChartPlot'));
const placeholder = <div className="h-[230px] bg-slate-50 rounded" aria-label="Loading chart" />;
export function Chart({ heading, rows, keys }: { heading: string; rows: object[]; keys: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || visible) return;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((x) => x.isIntersecting)) {
        watch.disconnect();
        setVisible(true);
      }
    });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [visible]);
  return (
    <div ref={ref} className={card}>
      <h2 className="font-bold text-navy">{heading}</h2>
      {!rows.length ? (
        <p>No records</p>
      ) : !visible ? (
        placeholder
      ) : (
        <Suspense fallback={placeholder}>
          <Plot rows={rows} keys={keys} />
        </Suspense>
      )}
    </div>
  );
}
export function Overview({ analytics = false }: { analytics?: boolean }) {
  const { user } = useAuth();
  const [dates, set] = useState<Dates>({ period: 'all' });
  const { data: s, error } = usePortal<Summary>(analytics ? 'analytics' : 'dashboard', dates);
  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className={title}>
            {user!.municipality} {analytics ? 'Analytics' : 'Overview'}
          </h1>
          <p className="text-sm text-slate-500">Your assigned reports - {s?.period}</p>
        </div>
        <Period value={dates} set={set} />
      </div>
      {!s ? (
        <Pending error={error} />
      ) : !s.total ? (
        <div className={card}>No assigned complaints for this period.</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {Object.entries({
              'Total assigned': s.total,
              'New submissions': s.submitted,
              'Under review': s.review,
              'Repair assigned': s.assigned,
              'In progress': s.progress,
              Completed: s.completed,
              Rejected: s.rejected,
              'Severe potholes': s.severe,
              'Pending verification': s.verification,
              'Overdue orders': s.overdue,
              'Resolution rate': s.resolution + '%',
              'Average resolution': s.hours == null ? '-' : s.hours + ' h',
              'Preliminary range': s.low == null ? 'Unavailable' : money(s.low) + ' - ' + money(s.high),
              'Verified estimates': money(s.verified),
              'Actual expenditure': money(s.actual),
              'Orders completed': s.ordersDone + ' / ' + s.orders,
            }).map(([label, n]) => (
              <div key={label} className={card}>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">{label}</div>
                <div
                  className={
                    'font-display font-bold break-words ' +
                    (typeof n === 'number' ? 'text-3xl ' : 'text-lg ') +
                    (label === 'Overdue orders' ? 'text-red' : 'text-navy')
                  }
                >
                  {n}
                </div>
              </div>
            ))}
          </div>
          <p className="text-sm text-slate-500">
            Resolution uses completed reports divided by submissions in this period. Excludes {s.demoCount}{' '}
            demonstration estimates.
          </p>
          <div className="grid lg:grid-cols-2 gap-6">
            <Chart heading="Complaint submissions" rows={s.daily} keys={['value']} />
            <Chart heading="Complaint status" rows={s.statuses} keys={['value']} />
            <Chart heading="Preliminary severity" rows={s.severities} keys={['value']} />
            <Chart heading="Monthly resolution" rows={s.months} keys={['submitted', 'resolved']} />
            <Chart heading="Repair costs (INR)" rows={s.months} keys={['estimated', 'verified', 'actual']} />
            <Chart
              heading="Pending vs completed"
              rows={[
                { name: 'Pending', value: s.pending },
                { name: 'Completed', value: s.completed },
              ]}
              keys={['value']}
            />
            {analytics && (
              <>
                <Chart heading="Ward distribution" rows={s.wards} keys={['value']} />
                <div className={card}>
                  <h2 className="font-bold text-navy">Recurring locations</h2>
                  {!s.hotspots.length
                    ? 'No recurring locations'
                    : s.hotspots.map((h) => (
                        <p className="break-words" key={h.name}>
                          {h.name} - {h.value}
                        </p>
                      ))}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
export default function OfficerDashboard() {
  return <Overview />;
}
