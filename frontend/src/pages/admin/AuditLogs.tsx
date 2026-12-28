import { useState } from 'react';
import { Downloads } from './Reports';
import { title, Filters, Table, Pending, Pager, stamp, usePortal, type Params } from './Common';
type Event = {
  id: string;
  name: string;
  actor: string;
  event: string;
  target: string;
  dt: string;
  previous: unknown;
  updated: unknown;
  reason: string;
  success: boolean;
};
export default function AuditLogs() {
  const [params, set] = useState<Params>({}),
    [page, go] = useState(1);
  const { data, error } = usePortal<{ rows: Event[]; total: number }>('/admin/audit-logs', {
    ...params,
    page,
  });
  return (
    <div className="space-y-5">
      <h1 className={title}>Audit logs</h1>
      <Filters
        audit
        value={params}
        set={(p) => {
          go(1);
          set(p);
        }}
      />
      <Downloads type="Audit" params={params} />
      {!data ? (
        <Pending error={error} />
      ) : (
        <>
          <Table
            head={['Timestamp', 'Actor', 'Event', 'Target', 'Changes', 'Reason', 'Result']}
            rows={data.rows.map((x) => [
              stamp(x.dt),
              x.name,
              <>
                {x.event}
                <small className="block break-all">{x.id}</small>
              </>,
              x.target,
              <details key="details">
                <summary>Values</summary>
                <pre className="whitespace-pre-wrap break-all">
                  {JSON.stringify({ before: x.previous, after: x.updated }, null, 2)}
                </pre>
              </details>,
              x.reason,
              x.success ? 'Success' : 'Denied',
            ])}
          />
          <Pager page={page} set={go} total={data.total} />
        </>
      )}
    </div>
  );
}
