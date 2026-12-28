import { poll } from '../../lib/updates';
import { api } from '../../lib/api';
import { CostLabel, SeverityLabel, VerificationNote, type CostSummary } from '../../components/Assessment';
import { TrackComplaintSchema } from '@repo/shared';
import { isAxiosError } from 'axios';
import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { citizenApi } from '../../lib/api';
import { Search, ArrowLeft, Clock, FileSearch, CheckCircle2, AlertTriangle, Truck } from 'lucide-react';
import clsx from 'clsx';

type PublicComplaint = {
  complaintCode: string;
  createdAt: string;
  aiStatus: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  potholeCount: number | null;
  assessment: { requiresManualReview: boolean; requiresVerification: boolean } | null;
  repairCost: CostSummary | null;
  severity: string | null;
  estimatedCost: number | null;
  ward: { wardName: string } | null;
  routingStatus: string;
  municipality: { name: string } | null;
  status: string;
  verifiedSeverity?: string;
  expectedAt?: string;
  completedAt?: string;
  evidence: string[];
  statusLogs: { publicMessage?: string; newStatus: string; changedAt: string }[];
};

const StatusIcon = ({ status, active }: { status: string; active: boolean }) => {
  const props = { className: clsx('w-5 h-5', active ? 'text-navy' : 'text-slate-400') };
  switch (status) {
    case 'SUBMITTED':
      return <Clock {...props} />;
    case 'UNDER_REVIEW':
      return <FileSearch {...props} />;
    case 'REJECTED':
    case 'ASSIGNED':
      return <AlertTriangle {...props} />;
    case 'IN_PROGRESS':
      return <Truck {...props} />;
    case 'COMPLETED':
      return <CheckCircle2 {...props} />;
    default:
      return <Clock {...props} />;
  }
};

export default function TrackComplaintPage() {
  const code = useLocation().state?.complaintCode;
  const [query, setQuery] = useState<string>(code || '');
  const [errorMessage, setError] = useState('');
  const [complaints, setComplaints] = useState<PublicComplaint[]>([]);
  const [loading, setLoading] = useState(false);

  const [watch, setWatch] = useState('');
  useEffect(() => {
    if (!watch) return;
    return poll(async (signal) => {
      try {
        const r = await api.post(
          '/citizen/watch',
          {},
          { signal, headers: { 'X-Tracking': watch }, timeout: 9000 },
        );
        if (!signal.aborted)
          setComplaints((old) => (JSON.stringify(old) === JSON.stringify(r.data.data) ? old : r.data.data));
      } catch (e) {
        if (!signal.aborted && isAxiosError(e) && e.response?.status === 401)
          setError('Live updates expired. Search again to reconnect.');
        throw e;
      }
    });
  }, [watch]);
  function clearResult() {
    setWatch('');
    setError('');
    setComplaints([]);
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    clearResult();
    const input = TrackComplaintSchema.safeParse({ complaintCode: query });
    if (!input.success) return setError('Enter a valid tracking ID.');
    setLoading(true);
    try {
      const res = await citizenApi.trackComplaint(input.data.complaintCode);
      setComplaints(res.data.data);
      setWatch(res.headers['x-tracking'] || '');
    } catch (error) {
      setError((isAxiosError(error) && error.response?.data?.message) || 'Could not load status. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-concrete py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-slate hover:text-navy transition-colors mb-6 focus-ring rounded"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>

        <div className="bg-white rounded shadow-sm border border-slate-200 overflow-hidden mb-8">
          <div className="p-6 md:p-8 bg-navy text-concrete">
            <h1 className="text-2xl font-display font-bold mb-2">Track Complaint</h1>
            <p className="text-slate-300">Enter your tracking ID to check progress.</p>
          </div>

          <form
            onSubmit={handleSearch}
            className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <label className="flex-1 min-w-0 text-sm font-semibold text-navy">
              Tracking ID
              <span className="relative block mt-2">
                <Search className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                <input
                  required
                  name="complaintCode"
                  disabled={loading}
                  value={query}
                  spellCheck={false}
                  autoComplete="off"
                  maxLength={40}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    clearResult();
                  }}
                  placeholder="CR-58274136"
                  className="w-full pl-10 pr-2 py-3 border border-slate-300 rounded focus:outline-none focus:border-yellow focus:ring-1 focus:ring-yellow font-mono font-normal uppercase"
                />
              </span>
            </label>
            <button
              type="submit"
              disabled={loading}
              className="bg-yellow text-navy px-8 py-3 rounded font-bold hover:bg-[#F2BD35] transition-colors focus-ring disabled:opacity-50 whitespace-nowrap"
            >
              {loading ? 'Searching...' : 'Track'}
            </button>
          </form>
        </div>

        {errorMessage && <p role="alert">{errorMessage}</p>}

        <div className="space-y-8">
          {complaints.map((complaint) => {
            const logs = complaint.statusLogs.length
              ? complaint.statusLogs
              : [{ newStatus: complaint.status, changedAt: complaint.createdAt, publicMessage: undefined }];
            return (
              <div
                key={complaint.complaintCode}
                className="bg-white rounded border border-slate-200 overflow-hidden shadow-sm"
              >
                <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate mb-1">Tracking ID</p>
                    <p className="font-mono text-base sm:text-xl break-words font-bold text-navy">
                      {complaint.complaintCode}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-sm font-semibold text-slate mb-1">Filed On</p>
                    <p className="font-mono text-navy">
                      {new Date(complaint.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="p-6 bg-slate-50 border-b border-slate-100 grid sm:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate uppercase tracking-wider mb-1">
                      Complaint status
                    </p>
                    <p className="text-navy font-medium">{complaint.status.replace('_', ' ')}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate uppercase tracking-wider mb-1">
                      AI status
                    </p>
                    <p className="text-navy font-medium">
                      {
                        {
                          COMPLETED: 'Completed',
                          FAILED: 'Failed. Report saved for review.',
                          PENDING: 'Pending',
                          PROCESSING: 'Processing',
                        }[complaint.aiStatus]
                      }
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate uppercase tracking-wider mb-1">
                      Potholes detected
                    </p>
                    <p className="text-navy font-medium">
                      {complaint.potholeCount === 0
                        ? 'None detected. Report kept for review.'
                        : (complaint.potholeCount ?? 'Unavailable')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate uppercase tracking-wider mb-1">
                      Indicative repair cost
                    </p>
                    <p className="text-navy font-medium">
                      {complaint.repairCost ? (
                        <CostLabel cost={complaint.repairCost} />
                      ) : complaint.estimatedCost == null ? (
                        'Assessment pending'
                      ) : (
                        '₹ ' + complaint.estimatedCost.toLocaleString('en-IN')
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate uppercase tracking-wider mb-1">
                      Preliminary Visual Severity Assessment
                    </p>
                    <p className="font-semibold">
                      {complaint.potholeCount === 0 ? (
                        'No detection'
                      ) : (
                        <SeverityLabel value={complaint.severity} />
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate uppercase tracking-wider mb-1">
                      Municipality
                    </p>
                    <p className="text-navy font-medium">
                      {complaint.municipality?.name || 'Awaiting verification'}
                      {complaint.ward && ' / ' + complaint.ward.wardName}
                    </p>
                  </div>
                </div>

                <section className="px-6 py-4 border-b border-slate-100 text-sm">
                  {complaint.verifiedSeverity && <p>Verified severity {complaint.verifiedSeverity}</p>}
                  {complaint.expectedAt && !complaint.completedAt && (
                    <p>
                      Expected completion{' '}
                      {new Date(complaint.expectedAt).toLocaleDateString('en-IN', {
                        timeZone: import.meta.env.VITE_REPORT_TIMEZONE || 'Asia/Kolkata',
                      })}
                    </p>
                  )}
                  {complaint.completedAt && (
                    <p>Repair completed on {new Date(complaint.completedAt).toLocaleString()}</p>
                  )}
                  {complaint.evidence?.map((url) => (
                    <img
                      key={url}
                      src={url}
                      alt="Approved repair evidence"
                      className="max-w-full max-h-64 my-3"
                    />
                  ))}
                  <h3 className="font-bold text-navy mb-1">Municipal routing</h3>
                  {complaint.routingStatus === 'ASSIGNED'
                    ? 'A municipal officer has been assigned.'
                    : complaint.routingStatus === 'NO_OFFICER_AVAILABLE'
                      ? 'Your complaint has been forwarded to the responsible municipality and is awaiting officer assignment.'
                      : 'Your complaint has been registered and is awaiting municipal jurisdiction verification.'}
                </section>
                {complaint.assessment && (
                  <div className="px-6 py-4 border-b border-slate-100">
                    <VerificationNote
                      manual={complaint.assessment.requiresManualReview}
                      demo={!!complaint.repairCost?.isDemonstration}
                    />
                  </div>
                )}
                <div className="p-6 md:p-8 relative">
                  <h3 className="font-display font-bold text-navy mb-8">Status Timeline</h3>

                  <div className="relative">
                    {/* Motif Road Line as background track */}
                    <div className="absolute top-5 left-6 right-6 road-line-x opacity-20 -z-10 hidden sm:block"></div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap justify-between gap-6 sm:gap-0 relative z-0">
                      {logs.map(({ newStatus: statusStep, changedAt, publicMessage }, idx) => {
                        const isCurrent = logs.length - 1 === idx;

                        return (
                          <div
                            key={idx}
                            className="flex sm:flex-col items-center sm:flex-1 gap-4 sm:gap-3 text-left sm:text-center"
                          >
                            {/* Mobile line connector */}
                            {idx !== 0 && (
                              <div
                                className={clsx(
                                  'absolute left-[23px] -top-6 bottom-6 w-0.5 sm:hidden -z-10',
                                  'bg-navy',
                                )}
                              ></div>
                            )}

                            <div
                              className={clsx(
                                'w-12 h-12 rounded-full border-2 flex items-center justify-center bg-white z-10 transition-colors duration-500',
                                isCurrent ? 'border-yellow ring-4 ring-yellow/20' : 'border-navy',
                              )}
                            >
                              <StatusIcon status={statusStep} active />
                            </div>

                            <div>
                              <p className={clsx('font-semibold text-sm', 'text-navy')}>
                                {statusStep.replace('_', ' ')}
                              </p>
                              <p className="text-xs text-slate">{new Date(changedAt).toLocaleString()}</p>
                              {publicMessage && <p className="text-sm break-words">{publicMessage}</p>}
                              {isCurrent && (
                                <p className="text-xs text-slate font-mono mt-1">Current phase</p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
