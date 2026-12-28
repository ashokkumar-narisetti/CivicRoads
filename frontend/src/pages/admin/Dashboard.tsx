import { useState } from 'react';
import { Suspense, lazy } from 'react';
const Hotspots = lazy(() => import('./Hotspots'));
import { Chart } from '../officer/Dashboard';
import type { Summary } from '../officer/Portal';
import { card, title, money, label, Filters, Pending, Table, usePortal, type Params } from './Common';
type Group = {
  name: string;
  total: number;
  completed: number;
  open: number;
  actual: number | null;
  resolution: number;
  overdue: number;
  latitude: number;
  longitude: number;
};
type Data = Omit<Summary, 'wards'> & {
  ai: Record<string, string | number | null>;
  ready: boolean;
  directory: Record<string, number>;
  cities: Group[];
  wards: Group[];
  officers: Group[];
  contractors: Group[];
  trends: Group[];
  outcomes: Group[];
  points: Group[];
  repairHours: number;
  openOrders: number;
  unassigned: number;
  actualMinusVerified: number;
  verifiedMin: number;
  verifiedMax: number;
};
function Cards({ values }: { values: Record<string, number | string | null> }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {Object.entries(values).map(([k, v]) => (
        <section key={k} className={card + ' break-words'}>
          <p className="text-sm text-slate-500">{label(k)}</p>
          <strong className="text-xl text-navy">{v ?? 'Unavailable'}</strong>
        </section>
      ))}
    </div>
  );
}
export default function Dashboard({ mode = 'dashboard' }: { mode?: string }) {
  const [params, set] = useState<Params>({});
  const { data: s, error } = usePortal<Data>('/admin/' + mode, params);
  const ai = mode === 'ai/metrics';
  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <h1 className={title}>
        {ai ? 'AI monitoring' : mode === 'analytics' ? 'System analytics' : 'Administrator dashboard'}
      </h1>
      <Filters value={params} set={set} />
      {!s ? (
        <Pending error={error} />
      ) : (
        <>
          <p className="text-sm text-slate-600">Submissions / {s.period}</p>
          {!s.total && <p className={card}>No complaints match these filters.</p>}
          {ai ? (
            <>
              <p className={card}>
                Inference service {s.ready ? 'ready' : 'unavailable'}. Confidence is a detection score, not
                model accuracy. No evaluation artifacts supplied. Incorrect detection flags indicate possible
                false positives. Higher officer counts indicate possible misses.
              </p>
              <Cards values={s.ai} />
              <div className="grid lg:grid-cols-2 gap-5">
                {['detections', 'confidence', 'latency', 'failed'].map((x, i) => (
                  <Chart
                    key={x}
                    heading={
                      ['Detection volume', 'Mean confidence', 'Mean inference time (ms)', 'Failed requests'][
                        i
                      ]
                    }
                    rows={s.trends}
                    keys={[x]}
                  />
                ))}
              </div>
            </>
          ) : (
            <>
              <Cards
                values={{
                  totalComplaints: s.total,
                  newSubmissions: s.submitted,
                  underReview: s.review,
                  repairAssigned: s.assigned,
                  inProgress: s.progress,
                  completed: s.completed,
                  rejected: s.rejected,
                  unassigned: s.unassigned,
                  severe: s.severe,
                  potholes: s.ai.potholes,
                  pendingInference: s.ai.pending,
                  failedInference: s.ai.failed,
                  pendingOrders: s.openOrders,
                  overdueOrders: s.overdue,
                  averageResolutionHours: s.hours,
                  averageRepairHours: s.repairHours,
                  resolutionRate: s.total ? s.resolution + '%' : null,
                }}
              />
              <h2 className="font-bold text-navy">Repair expenditure / INR</h2>
              <Cards
                values={{
                  preliminaryRange: s.low == null ? null : money(s.low) + ' to ' + money(s.high),
                  verifiedRange:
                    s.verifiedMin == null ? null : money(s.verifiedMin) + ' to ' + money(s.verifiedMax),
                  actual: money(s.actual),
                  actualMinusVerified: money(s.actualMinusVerified),
                }}
              />
              <p className="text-sm">
                Difference uses paired point estimates only. Excluded {s.demoCount} demonstration estimates.
              </p>
              <h2 className="font-bold text-navy">Current directory / system-wide</h2>
              <Cards
                values={{
                  activeMunicipalities: s.directory.municipalities,
                  activeWards: s.directory.wards,
                  activeOfficers: s.directory.officers,
                  availableEngineers: s.directory.engineers,
                  registeredContractors: s.directory.contractors,
                }}
              />
              <div className="grid lg:grid-cols-2 gap-5">
                <Chart
                  heading="Complaint growth and resolution"
                  rows={s.months}
                  keys={['submitted', 'resolved']}
                />
                <Chart heading="Submission trends" rows={s.trends} keys={['total', 'unassigned']} />
                <Chart heading="Municipalities" rows={s.cities} keys={['total']} />
                <Chart heading="Officer workload" rows={s.officers} keys={['open', 'completed']} />
                <Chart heading="Expenditure by completion month (INR)" rows={s.months} keys={['actual']} />
                <Chart
                  heading="Current workload"
                  rows={
                    s.total
                      ? [
                          { name: 'Pending', value: s.pending },
                          { name: 'Completed', value: s.completed },
                        ]
                      : []
                  }
                  keys={['value']}
                />
              </div>
              {(['cities', 'wards', 'officers', 'contractors'] as const).map((k) => (
                <Table
                  key={k}
                  head={[label(k), 'Total', 'Open', 'Completed', 'Resolution %', 'Overdue', 'Actual INR']}
                  rows={s[k].map((g) => [
                    g.name,
                    g.total,
                    g.open,
                    g.completed,
                    g.resolution,
                    g.overdue,
                    money(g.actual),
                  ])}
                />
              ))}
              {mode === 'analytics' && s.points.length > 0 && (
                <section className={card}>
                  <h2 className="font-bold">Repeated locations / approximate 0.001 degree cells</h2>
                  <Table
                    head={['Coordinates', 'Reports']}
                    rows={s.points.filter((x) => x.total > 1).map((x) => [x.name, x.total])}
                  />
                  <Suspense fallback={<p>Loading map...</p>}>
                    <Hotspots key={JSON.stringify(params)} points={s.points} />
                  </Suspense>
                </section>
              )}
            </>
          )}
          <div className="grid lg:grid-cols-2 gap-5">
            <Chart heading="Verification outcomes" rows={s.outcomes} keys={['total']} />
            <Chart heading="Visual severity" rows={s.severities} keys={['value']} />
          </div>
        </>
      )}
    </div>
  );
}
