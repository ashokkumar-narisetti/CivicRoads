import { displaySeverity, type Prediction } from '@repo/shared';

export type CostSummary = Pick<
  Prediction['repairCost'],
  'minimum' | 'maximum' | 'costStatus' | 'isDemonstration' | 'verificationStatus'
>;

export function SeverityLabel({ value }: { value: string | null }) {
  const level = displaySeverity(value);
  const color =
    level === 'LOW'
      ? 'text-green-700'
      : level === 'MODERATE'
        ? 'text-orange-700'
        : level === 'SEVERE' || level === 'CRITICAL'
          ? 'text-red-700'
          : 'text-slate';
  return <span className={color}>{level ?? 'Assessment pending'}</span>;
}

export function range(min: number | null, max: number | null) {
  return min === null || max === null
    ? 'Unavailable'
    : '₹ ' + min.toLocaleString('en-IN') + ' to ₹ ' + max.toLocaleString('en-IN');
}

export function CostLabel({ cost }: { cost: CostSummary }) {
  if (cost.costStatus === 'NO_DETECTIONS') return <>Awaiting inspection</>;
  if (cost.costStatus === 'AWAITING_RATE_CONFIGURATION') return <>Awaiting rate configuration</>;
  return <>{range(cost.minimum, cost.maximum)}</>;
}

export function VerificationNote({ manual, demo }: { manual: boolean; demo: boolean }) {
  return (
    <div className="text-sm text-slate space-y-1">
      <p className="font-semibold text-navy">
        Pending municipal officer verification{manual ? ' - Field review required' : ''}
      </p>
      <p>
        Preliminary assessment based on visible image coverage. Camera distance and angle can affect the
        result.
      </p>
      {demo && (
        <p className="font-semibold text-amber-800 bg-amber-50 rounded px-3 py-2">
          Demonstration estimate using sample rates. These are not official municipal rates.
        </p>
      )}
    </div>
  );
}
