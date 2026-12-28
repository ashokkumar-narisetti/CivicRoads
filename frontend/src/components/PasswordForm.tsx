import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { api } from '../lib/api';
import { authApi, useAuth } from '../lib/auth';

export function PasswordForm({ mode }: { mode: 'forgot' | 'reset' | 'change' }) {
  const loc = useLocation();
  const portal = loc.pathname.split('/')[1];
  const navigate = useNavigate();
  const { end } = useAuth();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((v, k) => {
      data[k] = String(v);
    });
    if (data.newPassword !== data.confirmPassword) return setMessage('Passwords must match.');
    setBusy(true);
    setMessage('');
    try {
      if (mode === 'forgot') {
        await authApi.post('/auth/forgot-password', data);
        setMessage('If eligible, you will receive a reset link shortly. Check your inbox.');
        return;
      }
      if (mode === 'reset') await authApi.post('/auth/reset-password', { ...data, token: loc.hash.slice(1) });
      else await api.patch('/' + portal + '/auth/change-password', data);
      end();
      navigate('/' + portal + '/login', {
        replace: true,
        state: { notice: 'Password updated. Sign in again.' },
      });
    } catch (e) {
      setMessage(
        isAxiosError(e) && e.response
          ? e.response.data?.message || 'Check your details.'
          : 'Connection failed. Please retry.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="p-6 space-y-4 bg-white rounded shadow-sm">
      <h2 className="font-display font-bold text-xl text-navy">
        {mode === 'change' ? 'Change password' : mode === 'reset' ? 'Set a new password' : 'Forgot password'}
      </h2>
      {mode === 'forgot' ? (
        <label className="block">
          Registered email
          <input
            className="block w-full p-3 border rounded"
            name="email"
            autoComplete="email"
            type="email"
            required
          />
        </label>
      ) : (
        <>
          <p className="text-sm">
            Use a unique passphrase of 15 to 128 characters. Avoid common phrases and repeated patterns.
          </p>
          {Object.entries({
            ...(mode === 'change' ? { currentPassword: 'Current password' } : {}),
            newPassword: 'New password',
            confirmPassword: 'Confirm new password',
          }).map(([key, label]) => (
            <label key={key} className="block">
              {label}
              <input
                className="block w-full p-3 border rounded"
                type={show ? 'text' : 'password'}
                name={key}
                autoComplete={key === 'currentPassword' ? 'current-password' : 'new-password'}
                required
                minLength={key === 'currentPassword' ? 1 : 15}
                maxLength={key === 'currentPassword' ? 512 : 128}
              />
            </label>
          ))}
          <button type="button" className="text-sm text-blue block" onClick={() => setShow(!show)}>
            {show ? 'Hide' : 'Show'} passwords
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
      <button disabled={busy} className="bg-blue text-white rounded py-3 px-5 font-bold disabled:opacity-60">
        {busy ? 'Please wait...' : mode === 'forgot' ? 'Send reset link' : 'Update password'}
      </button>
      {mode !== 'change' && (
        <Link className="block text-blue" to={'/' + portal + '/login'}>
          Back to sign in
        </Link>
      )}
    </form>
  );
}
export function Recovery({ reset = false }: { reset?: boolean }) {
  return (
    <main className="min-h-screen bg-concrete flex justify-center items-center p-4">
      <div className="max-w-md w-full">
        <h1 className="p-6 bg-navy text-white font-display font-bold text-xl">CivicRoads</h1>
        <PasswordForm mode={reset ? 'reset' : 'forgot'} />
      </div>
    </main>
  );
}
export function ProfileDetails() {
  const { user, logout } = useAuth();
  const u = user!;
  return (
    <>
      <dl className="p-8 grid sm:grid-cols-2 gap-6">
        {Object.entries({
          'Full name': u.name,
          'Official email': u.email,
          'Mobile number': u.phone || 'Unspecified',
          Role: u.role,
          'Employee ID': u.employeeId,
          Designation: u.designation,
          Municipality: u.municipality,
          Ward: u.ward,
          'Account status': u.status,
          Availability: u.availability,
          'Last successful login': new Date(u.lastLoginAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),
        }).map(
          ([key, value]) =>
            value && (
              <div key={key}>
                <dt className="text-sm text-slate-500">{key}</dt>
                <dd className="font-semibold text-navy break-words">{value}</dd>
              </div>
            ),
        )}
      </dl>
      <PasswordForm mode="change" />
      <button className="m-6 font-semibold text-red" onClick={() => logout(true)}>
        Sign out of all devices
      </button>
    </>
  );
}
