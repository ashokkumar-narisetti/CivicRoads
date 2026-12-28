import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, MapPin } from 'lucide-react';

export type Receipt = {
  complaintCode: string;
  submitted: string;
  name: string;
  photoUrl: string;
  latitude: string;
  longitude: string;
  address: string;
  description: string;
};

export function ReportReceipt({ receipt: r, onReset }: { receipt: Receipt; onReset: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  async function download() {
    setBusy(true);
    setError(false);
    try {
      const { downloadReceipt } = await import('../../lib/receiptPdf');
      await downloadReceipt(r);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-concrete px-4 py-8 text-navy">
      <article className="max-w-2xl mx-auto rounded-lg bg-white shadow-sm border border-slate-200 overflow-hidden">
        <header className="bg-navy text-white p-6 sm:p-8">
          <div className="flex gap-2 items-center text-yellow font-semibold">
            <CheckCircle2 size={20} />
            CivicRoads
          </div>
          <h1 role="status" className="font-display text-2xl font-bold mt-3">
            Report submitted
          </h1>
          <p className="text-slate-300 text-sm mt-1">{r.submitted}</p>
        </header>
        <section className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap gap-4 justify-between items-center">
            <div>
              <h2 className="text-sm font-semibold text-slate">Tracking ID</h2>
              <p className="text-2xl font-mono font-bold break-all select-all">{r.complaintCode}</p>
            </div>
            <button
              onClick={download}
              disabled={busy}
              className="inline-flex items-center gap-2 bg-yellow font-bold rounded py-3 px-5 focus-ring disabled:opacity-60"
            >
              <Download size={18} />
              {busy ? 'Preparing PDF...' : 'Download PDF'}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-red">
              Unable to create your PDF. Please try again.
            </p>
          )}
          <p className="text-sm text-slate">
            Download this receipt before leaving the page. Keep your tracking ID private. Anyone with this ID
            can check report progress.
          </p>
          <dl className="border-t border-slate-200 pt-5 grid sm:grid-cols-2 gap-4">
            {Object.entries({
              'Full name': r.name,
              Latitude: r.latitude,
              Longitude: r.longitude,
            }).map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-sm font-semibold text-slate">{label}</dt>
                <dd className="break-words font-medium">{value}</dd>
              </div>
            ))}
            {r.address && (
              <div className="sm:col-span-2">
                <dt className="text-sm font-semibold text-slate">Address or landmark</dt>
                <dd className="break-words">{r.address}</dd>
              </div>
            )}
          </dl>
          <a
            href={
              'https://www.google.com/maps/search/?api=1&query=' +
              encodeURIComponent(r.latitude + ',' + r.longitude)
            }
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-blue font-semibold text-sm"
          >
            <MapPin size={16} />
            View location on map
          </a>
          <figure>
            <figcaption className="font-semibold text-sm text-slate mb-2">Submitted photo</figcaption>
            <img
              src={r.photoUrl}
              alt="Submitted pothole photo"
              className="w-full max-h-80 object-contain bg-concrete rounded"
            />
          </figure>
          {r.description && (
            <div>
              <h2 className="text-sm font-semibold text-slate">Description</h2>
              <p className="whitespace-pre-wrap break-words">{r.description}</p>
            </div>
          )}
          <nav className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 text-sm font-semibold">
            <Link to="/">Home</Link>
            <button disabled={busy} onClick={onReset} className="text-blue">
              Report another pothole
            </button>
            <Link
              to="/track"
              state={{ complaintCode: r.complaintCode }}
              className="rounded bg-navy text-white py-3 px-4"
            >
              Track complaint
            </Link>
          </nav>
        </section>
      </article>
    </main>
  );
}
