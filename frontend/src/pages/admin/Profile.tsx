import { api, useTask, field, button, stamp } from './Common';
import { useAuth } from '../../lib/auth';
import { ProfileDetails } from '../../components/PasswordForm';
import { ShieldCheck } from 'lucide-react';

export default function Profile() {
  const task = useTask();
  const { user } = useAuth();
  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-display font-bold text-navy">Administrator Profile</h1>
        <p className="text-sm text-slate-500 mt-1">Manage your account credentials and security.</p>
      </div>

      <div className="bg-white rounded shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-8 border-b border-slate-200 bg-navy text-white flex items-center gap-6">
          <div className="w-24 h-24 rounded-full bg-blue border-4 border-white/20 flex items-center justify-center text-3xl font-display font-bold">
            {user!.name[0]}
          </div>
          <div>
            <h2 className="text-3xl font-display font-bold">{user!.name}</h2>
            <div className="flex items-center gap-1 text-slate-300 mt-1 font-mono text-sm">
              <ShieldCheck className="w-4 h-4" /> Master Access Level
            </div>
          </div>
        </div>

        <form
          className="p-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.currentTarget));
            task.run(async () => {
              await api.patch('/admin/profile', body);
              window.dispatchEvent(new Event('focus'));
            });
          }}
        >
          <p>Account created {stamp(user!.createdAt)}</p>
          {(['name', 'phone', 'email'] as const).map((k) => (
            <label className="block" key={k}>
              {k}
              <input className={field + ' block w-full'} name={k} defaultValue={user![k] || ''} required />
            </label>
          ))}
          <input
            className={field}
            type="password"
            name="currentPassword"
            required
            placeholder="Current password"
          />{' '}
          <button className={button} disabled={task.busy}>
            Update profile
          </button>
          <p>Changing your email signs out all devices.</p>
          {task.status}
        </form>
        <ProfileDetails />
      </div>
    </div>
  );
}
