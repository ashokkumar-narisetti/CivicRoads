import {Link} from 'react-router-dom'
import { api, usePortal, Pending, title, card, field, button, label, stamp, useTask } from './Common';
type Config = Record<string, string | number | boolean | null> & { rates: Record<string, number[]> | null };
type Version = {
  version: number;
  config: Config;
  admin: { name: string };
  createdAt: string;
  reason: string;
};
const levels = ['LOW', 'MODERATE', 'SEVERE'];
export default function Settings() {
  const task = useTask();
  const { data, error } = usePortal<Version & { history: Version[] }>('/admin/settings', {}, task.version);
  if (!data) return <Pending error={error} />;
  const { config: c, version } = data;
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <h1 className={title}>System settings</h1><Link className={button} to="/admin/postal?tab=Settings">Jurisdiction routing settings</Link><h2 className={title}>Assessment settings</h2>
      {task.status}
      <p>
        Version {version || '0 / service defaults'}. Changes apply to future assessments only. Thresholds use
        image coverage percentages from above 0.1 through 60. Review confidence must equal or exceed detection
        confidence.
      </p>
      <form
        key={version}
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const nums = [
            'confidence',
            'reviewConfidence',
            'moderateFrom',
            'severeFrom',
            'areaRate',
            'volumeRate',
            'multiplier',
            'mobilisation',
          ];
          const config = {
            ...Object.fromEntries(nums.map((k) => [k, f.get(k) ? Number(f.get(k)) : null])),
            manualReview: f.has('manualReview'),
            rateSource: f.get('rateSource'),
            effectiveDate: f.get('effectiveDate') || null,
            currency: 'INR',
            verified: f.has('verified'),
            demonstration: f.has('demonstration'),
            rates: levels.some((k) => f.get(k + '0') || f.get(k + '1'))
              ? Object.fromEntries(
                  levels.map((k) => [k, [0, 1].map((i) => (f.get(k + i) ? Number(f.get(k + i)) : null))]),
                )
              : null,
          };
          if (confirm('Save version ' + (version + 1) + ' for future assessments?'))
            task.run(
              () => api.patch('/admin/settings', { config, version, reason: f.get('reason') }),
              'Settings saved',
            );
        }}
      >
        <section className={card}>
          <h2 className="font-bold text-navy">Detection and severity</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {['confidence', 'reviewConfidence', 'moderateFrom', 'severeFrom'].map((k, i) => (
              <label key={k}>
                {label(k)}
                <input
                  className={field + ' block w-full'}
                  required
                  type="number"
                  min=".001"
                  step="any"
                  max={i < 2 ? 1 : 60}
                  name={k}
                  defaultValue={Number(c[k])}
                />
              </label>
            ))}
          </div>
          <label>
            <input type="checkbox" name="manualReview" defaultChecked={!!c.manualReview} /> Flag every
            detection for manual review
          </label>
        </section>
        <section className={card}>
          <h2 className="font-bold text-navy">Repair rates / INR</h2>
          <p className="text-sm">
            Leave all ranges blank to withhold category estimates. Enter all six values to enable them. Only
            verified rates apply to measured repairs. Demonstration estimates require a development inference
            service.
          </p>
          {levels.map((k) => (
            <div className="flex flex-wrap gap-3" key={k}>
              <strong className="w-28">{k}</strong>
              {['Minimum', 'Maximum'].map((n, i) => (
                <input
                  className={field}
                  type="number"
                  min="0"
                  step="0.01"
                  key={n}
                  placeholder={n}
                  name={k + i}
                  aria-label={k + ' ' + n}
                  defaultValue={c.rates?.[k][i]}
                />
              ))}
            </div>
          ))}
          <div className="grid sm:grid-cols-2 gap-3">
            {['areaRate', 'volumeRate', 'multiplier', 'mobilisation', 'rateSource', 'effectiveDate'].map(
              (k, i) => (
                <label key={k}>
                  {
                    [
                      'Rate per square metre',
                      'Rate per cubic metre',
                      'Area multiplier',
                      'Fixed mobilisation',
                      'Rate source',
                      'Effective date',
                    ][i]
                  }
                  <input
                    className={field + ' block w-full'}
                    type={i < 4 ? 'number' : i === 4 ? 'text' : 'date'}
                    name={k}
                    required={[2, 3].includes(i)}
                    min={i === 3 ? 0 : 0.01}
                    step="0.01"
                    defaultValue={String(c[k] ?? '')}
                  />
                </label>
              ),
            )}
          </div>
          <label className="block">
            <input type="checkbox" name="verified" defaultChecked={!!c.verified} /> Verified rates
          </label>
          <label className="block">
            <input type="checkbox" name="demonstration" defaultChecked={!!c.demonstration} /> Demonstration
            only
          </label>
          <input
            name="reason"
            placeholder="Reason for change"
            className={field + ' w-full'}
            minLength={5}
            required
          />
          <button className={button} disabled={task.busy}>
            Save configuration
          </button>
        </section>
      </form>
      <h2 className="font-bold">Configuration history</h2>
      {data.history.map((h) => (
        <details className={card} key={h.version}>
          <summary>
            Version {h.version} / {stamp(h.createdAt)} / {h.admin.name} / {h.reason}
          </summary>
          <pre className="whitespace-pre-wrap">{JSON.stringify(h.config, null, 2)}</pre>
        </details>
      ))}
    </div>
  );
}
