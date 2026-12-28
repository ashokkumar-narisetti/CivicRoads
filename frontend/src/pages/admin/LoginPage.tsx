import { useAuth } from '../../lib/auth';
import { isAxiosError } from 'axios';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck, ArrowLeft, AlertCircle } from 'lucide-react';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const notice = useLocation().state?.notice;
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    // Load code only while the credentials are being checked.
    void Promise.all([import('./Dashboard'),import('../../components/admin/AdminLayout')]).catch(()=>undefined);
    setError('');
    try {
      await login('admin', email, password);
    } catch (err) {
      setError(
        isAxiosError(err) && err.response
          ? err.response.data.message || 'Sign in failed.'
          : 'Cannot reach the server. Please retry.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-screen flex items-center justify-center bg-concrete px-4">
      <div className="absolute top-4 left-4">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-slate-500 hover:text-navy transition-colors focus-ring rounded"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Citizen Portal
        </Link>
      </div>

      <div className="max-w-md w-full bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-navy p-8 text-center relative overflow-hidden">
          <div className="absolute inset-0 road-line-x opacity-10 top-1/2"></div>
          <ShieldCheck className="w-12 h-12 text-blue mx-auto mb-4 relative z-10" />
          <h2 className="text-2xl font-display font-bold text-white relative z-10">System Administrator</h2>
          <p className="text-blue/80 mt-2 text-sm relative z-10 font-mono">Master Access Only</p>
        </div>

        <form onSubmit={handleLogin} className="p-8 space-y-6">
          {notice && !error && <p role="status">{notice}</p>}
          {error && (
            <div className="bg-red/10 border border-red/20 text-red text-sm p-3 rounded flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm font-semibold text-navy mb-2">Master Email</label>
            <input
              type="email"
              autoComplete="username"
              name="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.org"
              className="w-full border border-slate-300 rounded p-3 focus:outline-none focus:border-blue focus:ring-1 focus:ring-blue transition-all"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-navy mb-2">Password</label>
            <input
              type={show ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full border border-slate-300 rounded p-3 focus:outline-none focus:border-blue focus:ring-1 focus:ring-blue transition-all"
            />
          </div>
          <button
            disabled={busy}
            type="submit"
            className="w-full bg-blue text-white py-3 rounded font-bold hover:bg-blue/90 transition-colors focus-ring shadow-sm"
          >
            {busy ? 'Signing in...' : 'Sign in'}
          </button>

          <div className="mt-4 text-center">
            <div className="flex justify-between text-sm font-semibold text-blue">
              <button type="button" onClick={() => setShow(!show)}>
                {show ? 'Hide' : 'Show'} password
              </button>
              <Link to="/admin/forgot-password">Forgot password?</Link>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
