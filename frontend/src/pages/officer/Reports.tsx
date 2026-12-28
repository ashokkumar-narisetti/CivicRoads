import { useState } from 'react';
import { api } from '../../lib/api';
import { Period, card, title, field, button, type Dates } from './Portal';
export default function OfficerReports() {
  const [range, set] = useState<Dates>({ period: 'month' });
  const [type, choose] = useState('Complaint summary');
  const [busy, wait] = useState(false);
  const [message, show] = useState('');
  async function download(format: string) {
    if (busy) return;
    wait(true);
    show('');
    try {
      const { data } = await api.post(
        '/officer/reports/generate',
        { ...range, type, format },
        { responseType: 'blob' },
      );
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data);
      a.download = 'CivicRoads-' + type + '.' + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      show('Report generated.');
    } catch {
      show('Could not generate report. Check the dates and try again.');
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <h1 className={title}>Generate Reports</h1>
      <section className={card}>
        <h2 className="text-lg border-b pb-4 font-bold">Report Configuration</h2>
        <label className="block">
          Report type{' '}
          <select className={field} value={type} onChange={(e) => choose(e.target.value)}>
            {[
              'Complaint summary',
              'Severity summary',
              'Repair expenditure',
              'Work orders',
              'Resolution performance',
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <p className="text-sm">Daily, rolling weekly, monthly or custom submission period</p>
        <Period value={range} set={set} />
        <h3 className="font-semibold">Export Format</h3>
        <div className="flex gap-4">
          <button className={button} disabled={busy} onClick={() => download('pdf')}>
            Download PDF
          </button>
          <button className={button} disabled={busy} onClick={() => download('xlsx')}>
            Download Excel
          </button>
        </div>
        <p role="status">{busy ? 'Generating report...' : message}</p>
      </section>
    </div>
  );
}
