import { useState } from 'react';
import { title, card, Filters, button, field, useTask, api, type Params } from './Common';
export function Downloads({ type, params }: { type: string; params: Params }) {
  const task = useTask();
  return (
    <div className="flex gap-3 flex-wrap">
      {['pdf', 'xlsx', 'csv'].map((format) => (
        <button
          disabled={task.busy}
          className={button}
          key={format}
          onClick={() =>
            task.run(async () => {
              const body = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
              const r = await api.post(
                '/admin/reports/generate',
                { ...body, type, format },
                { responseType: 'blob' },
              );
              const a = document.createElement('a');
              a.href = URL.createObjectURL(r.data);
              a.download = 'CivicRoads-' + type + '.' + format;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            }, 'Report generated')
          }
        >
          Download {format === 'xlsx' ? 'Excel' : format.toUpperCase()}
        </button>
      ))}
      {task.status}
    </div>
  );
}
export default function Reports() {
  const [type, set] = useState('Daily'),
    [params, filter] = useState<Params>({});
  return (
    <div className="space-y-6">
      <h1 className={title}>Reports</h1>
      <section className={card}>
        <select
          className={field}
          aria-label="Report"
          value={type}
          onChange={(e) => {
            set(e.target.value);
            filter({});
          }}
        >
          {[
            'Daily',
            'Weekly',
            'Monthly',
            'Custom',
            'Municipality',
            'Ward',
            'Officer',
            'Contractor',
            'Work orders',
            'Expenditure',
            'AI monitoring',
            'Severity',
            'Unassigned',
            'Rejected',
            'Audit',
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <p>
          Daily covers today, weekly covers seven days, and monthly covers the current month. Custom requires
          both dates. Work orders and contractors use assignment dates.
        </p>
      </section>
      <Filters
        fixedPeriod={['Custom', 'Daily', 'Weekly', 'Monthly'].includes(type)}
        audit={type === 'Audit'}
        orders={['Contractor', 'Work orders'].includes(type)}
        value={{
          ...params,
          period:
            ({ Daily: 'today', Weekly: '7', Monthly: 'month', Custom: 'custom' } as Params)[type] ||
            params.period ||
            'all',
        }}
        set={filter}
      />
      <Downloads type={type} params={params} />
    </div>
  );
}
