import { useState } from 'react';
import {
  api,
  useTask,
  useList,
  usePortal,
  Pending,
  title,
  card,
  field,
  button,
  Options,
  Table,
  stamp,
} from './Common';
type Broadcast = {
  title: string;
  message: string;
  priority: string;
  admin: { name: string };
  audience: string;
  targetId: string;
  createdAt: string;
  read: number;
  recipients: number;
};
export default function Notifications() {
  const task = useTask(),
    [audience, set] = useState('ALL');
  const { data, error } = usePortal<Broadcast[]>('/admin/notifications', {}, task.version);
  const people = useList('officers').data,
    cities = useList('municipalities').data;
  return (
    <div className="space-y-6">
      <h1 className={title}>Notifications</h1>
      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            body = { ...Object.fromEntries(new FormData(form)), requestId: crypto.randomUUID() };
          task.run(async () => {
            const path = '/admin/notifications/broadcast';
            const { count, preview } = (await api.post(path, body)).data.data;
            if (!count) throw Error('No eligible recipients.');
            if (!confirm('Send to ' + count + ' active officer(s)?')) throw Error('Broadcast cancelled.');
            await api.post(path, { ...body, preview });
            form.reset();
            set('ALL');
          }, 'Notification sent');
        }}
      >
        <div className="flex gap-3 flex-wrap">
          <select name="audience" className={field} value={audience} onChange={(e) => set(e.target.value)}>
            <option>ALL</option>
            <option>MUNICIPALITY</option>
            <option>OFFICER</option>
            <option>OVERDUE</option>
          </select>
          {['MUNICIPALITY', 'OFFICER'].includes(audience) && (
            <select key={audience} name="targetId" className={field} required>
              <option value="">Choose recipient</option>
              <Options
                rows={(audience === 'OFFICER' ? people : cities)?.filter((p) => p.isActive && !p.suspended)}
              />
            </select>
          )}
          <select name="priority" className={field}>
            <option>NORMAL</option>
            <option>HIGH</option>
            <option>URGENT</option>
          </select>
        </div>
        <input required name="title" placeholder="Title" className={field + ' w-full'} minLength={3} />
        <textarea
          className={field + ' w-full'}
          required
          minLength={3}
          name="message"
          placeholder="Announcement"
        />
        <button className={button} disabled={task.busy}>
          Preview recipients
        </button>
        {task.status}
      </form>
      {!data ? (
        <Pending error={error} />
      ) : (
        <Table
          head={['Sent', 'From', 'Priority', 'Audience', 'Message', 'Read']}
          rows={data.map((x) => [
            stamp(x.createdAt),
            x.admin.name,
            x.priority,
            x.audience +
              ' ' +
              ([...(people || []), ...(cities || [])].find((p) => p.id === x.targetId)?.name || ''),
            x.title + ' / ' + x.message,
            x.read + ' / ' + x.recipients,
          ])}
        />
      )}
    </div>
  );
}
