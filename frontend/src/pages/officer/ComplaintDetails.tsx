import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Clock } from 'lucide-react';
import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import clsx from 'clsx';
import { AssessmentPanel } from './AssessmentPanel';
import { history, Workflow, type Detail } from './Workflow';
import { stamp, usePortal } from './Portal';
export default function ComplaintDetails() {
  const { id } = useParams();
  const [version, set] = useState(0);
  const { data: report, error } = usePortal<Detail>('complaints/' + encodeURIComponent(id!), {}, version);
  if (!report && !error) return <p>Loading complaint...</p>;
  if (!report)
    return (
      <div role="alert">
        Complaint unavailable. Check your officer access. {error}{' '}
        <Link className="text-blue" to="/officer/complaints">
          Back to complaints
        </Link>
      </div>
    );
  return <ComplaintView report={report} panel={<Workflow r={report} reload={() => set((v) => v + 1)} />} />;
}
export function ComplaintView({
  report,
  panel,
  admin = false,
}: {
  report: Detail;
  panel: React.ReactNode;
  admin?: boolean;
}) {
  const TIMELINE = history(report);
  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex items-center gap-4">
        <Link
          to={admin ? '/admin/complaints' : '/officer/complaints'}
          className="p-2 border border-slate-300 rounded hover:bg-slate-50 transition-colors focus-ring"
        >
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </Link>
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-display font-bold text-navy">Complaint {report.complaintCode}</h1>
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue/10 text-blue border border-blue/20">
              {report.status}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">Submitted on {stamp(report.createdAt)}</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div>
            <div className="bg-white p-5 rounded shadow-sm border border-slate-200">
              <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4">Location</h3>
              <div className="space-y-2">
                <div className="flex items-start gap-2 text-navy font-medium text-sm">
                  <MapPin className="w-5 h-5 text-red shrink-0" />
                  {report.address || 'GPS coordinates'}
                </div>
                <p className="text-xs text-slate-400 font-mono pl-7">
                  {report.latitude}, {report.longitude}
                </p>
                <div className="pl-7 mt-2">
                  <a
                    className="text-xs text-blue font-semibold hover:underline"
                    href={
                      'https://www.google.com/maps/search/?api=1&query=' +
                      report.latitude +
                      ',' +
                      report.longitude
                    }
                    rel="noreferrer"
                    target="_blank"
                  >
                    View on Google Maps
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded p-5 space-y-2 break-words">
            <p>{report.description}</p>
            <p>
              {report.municipality?.name || 'No municipality'} / {report.ward?.wardName || 'No ward'} /{' '}
              {report.assignedOfficer?.name || 'Unassigned'}
            </p>
            <p>
              Routing {report.routingStatus} / Accuracy {report.locationAccuracyMeters ?? 'unavailable'}{' '}
              {report.locationAccuracyMeters != null && 'm'}
            </p>
            <MapContainer
              center={[report.latitude, report.longitude]}
              zoom={17}
              className="h-56 isolate z-0"
              scrollWheelZoom={false}
            >
              <TileLayer
                url={import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'}
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
              <CircleMarker center={[report.latitude, report.longitude]} radius={9} fillOpacity={1} />
            </MapContainer>
          </div>
          {report.workOrder?.evidence.length ? (
            <div className="grid grid-cols-2 gap-3 bg-white p-4 rounded">
              <div>
                Before
                <img src={report.imageUrl} alt="Before repair" />
              </div>
              <div>
                {report.workOrder.evidence.map((e, i) => (
                  <div key={e.id}>
                    After {i + 1} / {e.approved ? 'Public' : 'Internal'}
                    <img src={e.url} alt="Repair evidence" />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <AssessmentPanel key={report.complaintCode} report={report} />
        </div>
        <div className="space-y-6">
          {panel}
          <div className="bg-white p-5 rounded shadow-sm border border-slate-200">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-6 flex items-center gap-2">
              <Clock className="w-4 h-4" /> Complaint History
            </h3>

            <div className="space-y-6 relative before:absolute before:inset-0 before:ml-2.5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-200 before:to-transparent">
              {TIMELINE.map((event, idx) => (
                <div
                  key={idx}
                  className="relative flex items-center justify-between md:justify-normal  group is-active"
                >
                  <div
                    className={clsx(
                      'flex items-center justify-center w-5 h-5 rounded-full border-2 bg-white shrink-0   md:group-even:translate-x-1/2 shadow',
                      event.active ? 'border-blue' : 'border-slate-300',
                    )}
                  >
                    {event.active && <div className="w-2 h-2 bg-blue rounded-full"></div>}
                  </div>

                  <div className="break-words min-w-0 w-full p-3 rounded shadow-sm border border-slate-100 bg-slate-50">
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={clsx(
                          'font-bold text-xs uppercase tracking-wider',
                          event.active ? 'text-navy' : 'text-slate-400',
                        )}
                      >
                        {event.status}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{event.date}</span>
                    </div>
                    <p className={clsx('text-xs', event.active ? 'text-slate-600' : 'text-slate-400')}>
                      {event.remarks}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
