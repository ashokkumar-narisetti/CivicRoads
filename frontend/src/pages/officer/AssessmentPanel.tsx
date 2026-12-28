import { useState } from 'react';
import type { Prediction } from '@repo/shared';
import { Image as ImageIcon, Cpu } from 'lucide-react';
import { CostLabel, SeverityLabel, VerificationNote, range } from '../../components/Assessment';

export type OfficerReport = {
  complaintCode: string;
  status: string;
  createdAt: string;
  address: string | null;
  latitude: number;
  longitude: number;
  imageUrl: string;
  modelVersion?: string;
  aiStatus: string;
  severity: string | null;
  estimatedCost: string | null;
  potholeCount: number | null;
  aiConfidence: number | null;
  aiAssessment: Prediction['assessment'] | null;
  aiRepairCost: Prediction['repairCost'] | null;
  boundingBoxes: Prediction['detections'] | null;
  statusLogs: { newStatus: string; changedAt: string; remarks: string | null }[];
};

export function AssessmentPanel({ report: r }: { report: OfficerReport }) {
  const [overlay, setOverlay] = useState(true);
  const [zoom, setZoom] = useState(1);
  const a = r.aiAssessment,
    c = r.aiRepairCost;
  const boxes = r.boundingBoxes ?? [];
  return (
    <>
      <div className="bg-white p-5 rounded shadow-sm border border-slate-200">
        <h3 className="flex gap-2 items-center text-sm font-bold text-slate-500 uppercase tracking-wider mb-4">
          <ImageIcon size={16} /> Uploaded evidence
        </h3>
        <p className="text-xs mb-2">
          Photo submitted{' '}
          {new Date(r.createdAt).toLocaleString('en-IN', {
            timeZone: import.meta.env.VITE_REPORT_TIMEZONE || 'Asia/Kolkata',
          })}{' '}
          / {r.modelVersion}
        </p>
        <div className="flex flex-wrap gap-4 mb-2 text-blue text-sm">
          <button onClick={() => setZoom(Math.min(4, zoom + 0.5))}>Zoom in</button>
          <button onClick={() => setZoom(Math.max(1, zoom - 0.5))}>Zoom out</button>
          <button
            onClick={(e) =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : e.currentTarget.parentElement?.parentElement?.requestFullscreen?.()
            }
          >
            Toggle fullscreen
          </button>
        </div>
        <div className="overflow-auto max-h-[70vh]">
          <div className="relative" style={{ width: zoom * 100 + '%' }}>
            <img alt="Original road report" src={r.imageUrl} className="block w-full" />
            {overlay &&
              boxes.map((d) => {
                const b = d.boundingBox;
                const color =
                  d.severity === 'LOW'
                    ? 'border-green-500'
                    : d.severity === 'MODERATE'
                      ? 'border-orange-500'
                      : d.severity === 'SEVERE'
                        ? 'border-red-500'
                        : 'border-yellow';
                return (
                  <div
                    key={d.id}
                    className={'absolute border-2 ' + color}
                    style={{
                      left: b.x1 * 100 + '%',
                      top: b.y1 * 100 + '%',
                      width: (b.x2 - b.x1) * 100 + '%',
                      height: (b.y2 - b.y1) * 100 + '%',
                    }}
                  >
                    <span className="absolute left-0 top-0 text-xs text-white bg-navy px-1">{d.id}</span>
                  </div>
                );
              })}
          </div>
        </div>
        {!!boxes.length && (
          <button className="text-blue text-sm font-semibold mt-3" onClick={() => setOverlay(!overlay)}>
            {overlay ? 'Show original image' : 'Show detections'}
          </button>
        )}
      </div>
      <div className="bg-white p-5 rounded shadow-sm border border-slate-200 space-y-4 text-sm">
        <h3 className="flex gap-2 items-center font-bold text-navy">
          <Cpu size={18} /> Preliminary Visual Severity Assessment
        </h3>
        <p>
          AI {r.aiStatus} / Potholes {r.potholeCount ?? 'unavailable'}
        </p>
        {a && c ? (
          <>
            <p className="font-semibold">
              Highest severity <SeverityLabel value={a.overallSeverity} /> / Combined coverage{' '}
              {a.combinedCoveragePercentage.toFixed(2)}%
            </p>
            <p>
              Indicative repair cost <CostLabel cost={c} />
            </p>
            <VerificationNote manual={a.requiresManualReview} demo={c.isDemonstration} />
            <p>
              {c.method} / {c.assumptions} {c.rateSource} {c.rateVersion} {c.effectiveDate}
            </p>
            <p>
              {c.costStatus === 'ESTIMATED' && <>Fixed charges ₹ {c.fixedCharges} / </>}
              {a.assessmentMethod} {a.methodVersion} / {a.configVersion}
            </p>
          </>
        ) : (
          <p>Visual assessment unavailable for this report.</p>
        )}
        {r.severity && (
          <p>
            Historical severity <SeverityLabel value={r.severity} />
          </p>
        )}
        {r.estimatedCost != null && <p>Historical estimate ₹ {r.estimatedCost}</p>}
        {boxes.map((d) => (
          <div key={d.id} className="border-t border-slate-200 pt-3 space-y-1">
            <p className="font-semibold">
              Pothole {d.id} / {(d.confidence * 100).toFixed(1)}% confidence /{' '}
              <SeverityLabel value={d.severity} />
            </p>
            <p>
              {d.widthPx.toFixed(1)} x {d.heightPx.toFixed(1)} px / {d.areaPx.toFixed(1)} square pixels
            </p>
            <p>
              Coverage {d.relativeAreaPercentage.toFixed(2)}% / Box{' '}
              {[d.boundingBox.x1, d.boundingBox.y1, d.boundingBox.x2, d.boundingBox.y2]
                .map((n) => n.toFixed(4))
                .join(', ')}
            </p>
            <p>{d.severityExplanation ?? 'Coverage ' + d.relativeAreaPercentage.toFixed(2) + '%'}</p>
            {d.reviewReasons?.length > 0 && <p>{d.reviewReasons.join(', ')}</p>}
            {d.estimatedCostMin != null && <p>{range(d.estimatedCostMin, d.estimatedCostMax)}</p>}
          </div>
        ))}
      </div>
    </>
  );
}
