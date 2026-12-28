import { useState, type ReactNode, type FormEvent } from 'react';
import { api } from '../../lib/api';
import type { OfficerReport } from './AssessmentPanel';
import { card, field, button, stamp, money, usePortal } from './Portal';

type Actor = { officerId: string; remarks: string; createdAt: string };
type Team = {
  id: string;
  name: string;
  employeeId?: string;
  vendorId?: string;
  phone?: string;
  active: number;
};
type Order = {
  id: string;
  code: string;
  engineer?: Team;
  contractor?: Team;
  engineerId?: string;
  contractorId?: string;
  priority: string;
  instructions: string;
  expectedAt: string;
  publishDeadline: boolean;
  estimatedCost?: string;
  actualCost?: string;
  repairDescription?: string;
  completedAt?: string;
  startedAt?: string;
  evidence: (Omit<Actor, 'remarks'> & { id: string; url: string; approved: boolean })[];
  events: (Actor & {
    action: string;
    snapshot: { engineerId?: string; contractorId?: string; expectedAt?: string; instructions?: string };
  })[];
};
export type Detail = OfficerReport & {
  id: string;
  workflowRevision: number;
  description?: string;
  assignedOfficer: { name: string };
  municipality: { name: string };
  wardId?: string;
  ward?: { wardName: string };
  routingStatus: string;
  locationAccuracyMeters?: number;
  modelVersion?: string;
  aiProcessedAt?: string;
  verificationStatus: string;
  workOrder?: Order;
  assignmentHistory: {
    changedAt: string;
    changedBy: string;
    reason: string;
    newMunicipalityId: string;
    newOfficerId: string;
  }[];
  verifications: (Actor & {
    status: string;
    severity?: string;
    potholeCount?: number;
    cost?: string;
    costConfirmed: boolean;
    observations?: string;
  })[];
  inspections: (Actor & {
    basis?: string;
    estimate?: string;
    inspectedAt: string;
    rateSource?: string;
    material?: string;
    method?: string;
    lengthM?: string;
    widthM?: string;
    averageDepthM?: string;
    areaSqM?: string;
    rate?: string;
    charges?: string;
  })[];
};
export function history(r: Detail) {
  const w = r.workOrder;
  const entry = (time: string, status: string, actor: string, remarks?: string | null) => ({
    time,
    date: stamp(time),
    status,
    remarks: [actor, remarks].filter(Boolean).join(' / '),
    active: true,
  });
  return [
    ...r.statusLogs.map((l) =>
      entry(
        l.changedAt,
        l.newStatus,
        (l as typeof l & { changedBy: string }).changedBy,
        [l.remarks, (l as typeof l & { rejectionReason?: string }).rejectionReason]
          .filter(Boolean)
          .join(' / '),
      ),
    ),
    ...(r.aiProcessedAt ? [entry(r.aiProcessedAt, 'AI ' + r.aiStatus, 'System', r.modelVersion)] : []),
    ...r.assignmentHistory.map((a) =>
      entry(
        a.changedAt,
        'Municipal routing',
        a.changedBy,
        [a.reason, a.newMunicipalityId, a.newOfficerId].filter(Boolean).join(' / '),
      ),
    ),
    ...r.verifications.map((v) =>
      entry(
        v.createdAt,
        v.status,
        v.officerId,
        [
          v.remarks,
          v.observations,
          v.severity,
          v.potholeCount != null ? 'Count ' + v.potholeCount : '',
          v.costConfirmed ? 'Range confirmed' : '',
          v.cost ? money(v.cost) : '',
        ]
          .filter(Boolean)
          .join(' / '),
      ),
    ),
    ...r.inspections.map((v) =>
      entry(
        v.createdAt,
        'Inspection',
        v.officerId,
        [
          stamp(v.inspectedAt),
          v.remarks,
          v.material,
          v.method,
          v.rateSource,
          v.basis,
          v.estimate ? money(v.estimate) : '',
        ]
          .filter(Boolean)
          .join(' / '),
      ),
    ),
    ...(w?.events || []).map((e) =>
      entry(
        e.createdAt,
        e.action,
        e.officerId,
        [
          e.remarks,
          e.snapshot.engineerId || e.snapshot.contractorId,
          e.snapshot.instructions,
          e.snapshot.expectedAt && stamp(e.snapshot.expectedAt),
        ]
          .filter(Boolean)
          .join(' / '),
      ),
    ),
    ...(w?.evidence || []).map((e) =>
      entry(
        e.createdAt,
        'Repair evidence',
        e.officerId,
        e.approved ? 'Approved for public tracking' : 'Internal',
      ),
    ),
  ].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}
function Input({
  label,
  name,
  type = 'text',
  required = false,
  value,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  value?: string;
}) {
  return (
    <label className="block">
      {label}
      <input
        className={field + ' block w-full'}
        name={name}
        type={type}
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' ? 'any' : undefined}
        required={required}
        defaultValue={value}
      />
    </label>
  );
}
function Note({ name, label, value }: { name: string; label: string; value?: string }) {
  return (
    <label className="block">
      {label}
      <textarea
        className={field + ' block w-full'}
        name={name}
        minLength={5}
        maxLength={1500}
        required
        defaultValue={value}
      />
    </label>
  );
}
function JobForm({ r }: { r: Detail }) {
  const w = r.workOrder;
  const params = { wardId: r.wardId };
  const engineers = usePortal<Team[]>('engineers', params),
    contractors = usePortal<Team[]>('contractors');
  return (
    <>
      <p>{r.municipality.name} / Available repair providers</p>
      <label>
        Repair assignee
        <select
          name="assignee"
          className={field + ' w-full'}
          required
          defaultValue={
            w?.engineerId
              ? 'engineerId/' + w.engineerId
              : w?.contractorId
                ? 'contractorId/' + w.contractorId
                : ''
          }
          key={String(!!engineers.data) + String(!!contractors.data)}
        >
          <option value="">Choose a provider</option>
          {[engineers, contractors].map((group, i) => (
            <optgroup key={i} label={i ? 'Contractors' : 'Engineers'}>
              {group.data?.map((t) => (
                <option key={t.id} value={(i ? 'contractorId/' : 'engineerId/') + t.id}>
                  {t.name} / {t.employeeId || t.vendorId} / {t.phone} / {t.active} active
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {engineers.error || contractors.error}
      <label>
        Priority{' '}
        <select className={field} name="priority" defaultValue={w?.priority || 'NORMAL'}>
          {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <Note name="instructions" label="Repair instructions" value={w?.instructions} />
      <Input
        name="expected"
        type="date"
        label="Expected completion"
        required
        value={
          w
            ? new Date(w.expectedAt).toLocaleDateString('sv-SE', {
                timeZone: import.meta.env.VITE_REPORT_TIMEZONE || 'Asia/Kolkata',
              })
            : undefined
        }
      />
      <label className="block">
        <input type="checkbox" name="publishDeadline" defaultChecked={w?.publishDeadline} /> Publish deadline
      </label>
      <Input type="number" name="estimatedCost" label="Estimated work cost (INR)" value={w?.estimatedCost} />
    </>
  );
}
function Verification({ r }: { r: Detail }) {
  const [status, set] = useState('CONFIRMED');
  const c = r.aiRepairCost;
  return (
    <>
      <select
        className={field}
        name="status"
        aria-label="Verification outcome"
        value={status}
        onChange={(e) => set(e.target.value)}
      >
        <option value="CONFIRMED">Confirm original detection and severity</option>
        <option value="MODIFIED">Modify or record missed detection</option>
        <option value="INCORRECT_DETECTION">False positive</option>
        <option value="FIELD_INSPECTION_REQUIRED">Uncertain / request inspection</option>
      </select>
      {status === 'MODIFIED' && (
        <>
          <select className={field} name="severity" aria-label="Verified severity">
            <option value="">Severity unverified</option>
            <option>LOW</option>
            <option>MODERATE</option>
            <option>SEVERE</option>
          </select>
          <Input name="potholeCount" type="number" label="Verified count" />
          <Input name="cost" type="number" label="Revised estimate (INR)" />
        </>
      )}
      {['CONFIRMED', 'MODIFIED'].includes(status) && c && !c.isDemonstration && c.minimum != null && (
        <label className="block">
          <input type="checkbox" name="costConfirmed" /> Confirm preliminary cost range
        </label>
      )}
      <Input label="Inspection observations" name="observations" />
    </>
  );
}
export function Workflow({ r, reload }: { r: Detail; reload: () => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const w = r.workOrder,
    open = !['REJECTED', 'COMPLETED', 'SUBMITTED'].includes(r.status);
  const complaint = '/officer/complaints/' + r.id + '/',
    order = '/officer/work-orders/' + w?.id;
  async function submit(e: FormEvent<HTMLFormElement>, path: string, patch: boolean, status?: string) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setError('');
    try {
      if (path.endsWith('/evidence')) {
        const files = form.querySelector('input[type=file]') as HTMLInputElement;
        let revision = r.workflowRevision;
        for (const file of Array.from(files.files || [])) {
          const body = new FormData();
          body.set('revision', String(revision++));
          body.set('image', file);
          await api.post(path, body);
        }
      } else {
        const body: Record<string, unknown> = { revision: r.workflowRevision };
        if (status) body.status = status;
        new FormData(form).forEach((v, k) => {
          if (v === '' || typeof v !== 'string') return;
          if (k === 'assignee') {
            const [key, id] = v.split('/');
            body[key] = id;
          } else if (['publishDeadline', 'costConfirmed'].includes(k)) body[k] = true;
          else if (k === 'publicEvidence') body[k] = [...((body[k] as string[]) || []), v];
          else if (k === 'completedAt') body[k] = new Date(v).toISOString();
          else body[k] = form.querySelector('input[name="' + k + '"][type=number]') ? Number(v) : v;
        });
        await api.request({ method: patch ? 'PATCH' : 'POST', url: path, data: body });
      }
      window.dispatchEvent(new Event('inbox'));
      reload();
    } catch (e) {
      setError(
        (e as { response?: { data?: { message?: string } } }).response?.data?.message ||
          'Unable to save. Reload to check the latest state.',
      );
    } finally {
      setBusy(false);
    }
  }
  function action(label: string, path: string, content?: ReactNode, patch = false, status?: string) {
    return (
      <details key={label} className={card}>
        <summary className="font-bold cursor-pointer text-navy">{label}</summary>
        <form className="space-y-3 text-sm" onSubmit={(e) => submit(e, path, patch, status)}>
          {content}
          {!path.endsWith('/evidence') && (
            <Note name="remarks" label="Internal remarks (at least 5 characters)" />
          )}
          {error && (
            <p role="alert" className="text-red">
              {error}{' '}
              <button type="button" onClick={reload}>
                Reload
              </button>
            </p>
          )}
          <button className={button} disabled={busy}>
            {busy ? 'Saving...' : label}
          </button>
        </form>
      </details>
    );
  }
  const team = w?.engineer || w?.contractor;
  return (
    <>
      <div className={card}>
        <h3 className="font-bold">Assessment / {r.verificationStatus}</h3>
        {r.verifications[0] && (
          <p>
            {r.verifications[0].severity} / Verified count {r.verifications[0].potholeCount ?? '-'} /{' '}
            {money(r.verifications[0].cost)}{' '}
            {r.verifications[0].costConfirmed && 'Preliminary range confirmed'}
          </p>
        )}
        {r.inspections.map((i) => (
          <div key={i.createdAt} className="text-sm border-t py-2">
            <b>Field inspection {stamp(i.inspectedAt)}</b>
            <p>
              {i.material} {i.method} / {i.remarks}
            </p>
            <p>
              Length {i.lengthM ?? '-'} m / width {i.widthM ?? '-'} m / depth {i.averageDepthM ?? '-'} m /
              area {i.areaSqM ?? '-'} m2
            </p>
            <p>
              {i.basis} {i.rateSource} / Rate {money(i.rate)} / Charges {money(i.charges)}
            </p>
            <p>Measurement estimate {money(i.estimate)}</p>
          </div>
        ))}
      </div>
      {w && (
        <section className={card}>
          <h3 className="font-bold">{w.code}</h3>
          <p>
            {team?.name} / {team?.employeeId || team?.vendorId} / {team?.phone}
          </p>
          <p>
            {w.priority} / Due {stamp(w.expectedAt)}
          </p>
          <p>{w.instructions}</p>
          <p>Order estimate {money(w.estimatedCost)}</p>
          <p>Actual expenditure {money(w.actualCost)}</p>
          {w.completedAt && (
            <p>
              {w.repairDescription} / {stamp(w.completedAt)}
            </p>
          )}
        </section>
      )}
      {r.status === 'SUBMITTED' && action('Begin review', complaint + 'review')}
      {open && action('Verify assessment', complaint + 'verify', <Verification r={r} />)}
      {open &&
        action(
          'Record inspection',
          complaint + 'inspection',
          <>
            <Input name="date" label="Inspection date" type="date" required />
            <p>Enter measured area or length, width and average depth. Area takes precedence.</p>
            {Object.entries({
              areaSqM: 'Area (m2)',
              lengthM: 'Length (m)',
              widthM: 'Width (m)',
              averageDepthM: 'Average depth (m)',
              rate: 'Applicable INR rate per m2 or m3',
              charges: 'Additional charges (INR)',
            }).map(([key, label]) => (
              <Input key={key} name={key} label={label} type="number" />
            ))}
            <Input name="rateSource" label="Rate source" />
            <Input name="material" label="Repair material" />
            <Input name="method" label="Repair method" />
          </>,
        )}
      {r.status === 'UNDER_REVIEW' && (
        <>
          {action('Create work order', complaint + 'work-orders', <JobForm r={r} />)}
          {action(
            'Reject complaint',
            complaint + 'status',
            <>
              <Note name="rejectionReason" label="Private rejection reason" />
              <Note name="publicMessage" label="Public explanation" />
            </>,
            true,
            'REJECTED',
          )}
        </>
      )}
      {w && open && action('Edit or reassign', order, <JobForm r={r} />, true)}
      {w && r.status === 'ASSIGNED' && action('Start work', complaint + 'status', null, true, 'IN_PROGRESS')}
      {w && r.status === 'IN_PROGRESS' && (
        <>
          {action('Record progress', order + '/progress')}
          {action(
            'Upload evidence',
            order + '/evidence',
            <input
              name="image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              required
              className="max-w-full"
            />,
          )}
          {!!w.evidence.length &&
            action(
              'Complete repair',
              order + '/complete',
              <>
                <Note name="repairDescription" label="Repair description" />
                <Input name="actualCost" type="number" label="Actual repair cost (INR)" />
                <Input name="completedAt" type="datetime-local" label="Completion time (defaults to now)" />
                <p>Approve photos individually for citizen tracking after checking privacy.</p>
                {w.evidence.map((v, i) => (
                  <label key={v.id} className="block">
                    <input type="checkbox" name="publicEvidence" value={v.id} /> Publish photo {i + 1}
                  </label>
                ))}
              </>,
            )}
        </>
      )}
    </>
  );
}
