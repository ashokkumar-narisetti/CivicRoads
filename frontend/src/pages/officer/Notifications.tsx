import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { card, title, stamp, usePortal, Pending, type Inbox } from './Portal';
export default function OfficerNotifications() {
  const [version, refresh] = useState(0);
  const [error, setError] = useState('');
  const result = usePortal<Inbox>('notifications', {}, version);
  async function mark(path: string) {
    try {
      await api.patch('/officer/notifications/' + path);
      refresh((n) => n + 1);
      window.dispatchEvent(new Event('inbox'));
      setError('');
    } catch {
      setError('Unable to mark read.');
    }
  }
  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex flex-wrap justify-between">
        <h1 className={title}>Notification Center</h1>
        <button className="text-blue" onClick={() => mark('read-all')}>
          Mark all as read
        </button>
      </div>
      {error && <p>{error}</p>}
      {!result.data ? (
        <Pending error={result.error} />
      ) : (
        <>
          <p>{result.data.unread} unread</p>
          {!result.data.items.length && <p>No notifications yet.</p>}
          {result.data.items.map((n) => (
            <article key={n.id} className={card + (n.readAt ? '' : ' border-l-4 border-l-blue')}>
              <h3 className={n.readAt ? 'text-slate-600' : 'font-bold text-navy'}>{n.message}</h3>
              <p className="text-sm">{stamp(n.createdAt)}</p>
              <div className="flex gap-5 text-blue">
                {n.complaintId && (
                  <Link
                    onClick={() => {
                      if (!n.readAt) void mark(n.id + '/read');
                    }}
                    to={'/officer/complaints/' + n.complaintId}
                  >
                    Open complaint
                  </Link>
                )}
                {!n.readAt && <button onClick={() => mark(n.id + '/read')}>Mark as read</button>}
              </div>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
