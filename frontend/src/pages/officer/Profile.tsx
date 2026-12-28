import { usePortal, type Summary, Pending } from './Portal';
import { useAuth } from '../../lib/auth';
import { ProfileDetails } from '../../components/PasswordForm';
import { ShieldCheck } from 'lucide-react';

export default function Profile() {
  const { user } = useAuth();
  const coverage = usePortal<string[]>('coverage');
  const result = usePortal<Summary>('dashboard');
  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-display font-bold text-navy">Officer Profile</h1>
        <p className="text-sm text-slate-500 mt-1">Manage your professional details and account security.</p>
      </div>

      <div className="bg-white rounded shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-8 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center gap-6">
          <div className="relative">
            <div className="w-24 h-24 rounded-full bg-blue/10 border-4 border-white flex items-center justify-center text-3xl font-display font-bold text-blue shadow-sm">
              {user!.name[0]}
            </div>
          </div>
          <div className="text-center sm:text-left">
            <h2 className="text-3xl font-display font-bold text-navy">{user!.name}</h2>
            <div className="flex items-center justify-center sm:justify-start gap-1 text-slate-500 mt-1 font-mono text-sm">
              <ShieldCheck className="w-4 h-4 text-blue" /> Municipal Officer / {user!.municipality}
            </div>
          </div>
        </div>

        {result.data ? (
          <p className="px-8 pt-6 font-semibold">
            Active complaints {result.data.pending} / Completed {result.data.completed}
          </p>
        ) : (
          <Pending error={result.error} />
        )}
        <p className="px-8 py-3 text-sm">
          Registered PINs:{' '}
          {coverage.error || (coverage.data ? coverage.data.join(', ') || 'None' : 'Loading...')}
        </p>
        <ProfileDetails />
      </div>
    </div>
  );
}
