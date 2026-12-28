import {follow} from './updates';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { api } from './api';
import { resetQueries } from './queries';

type Staff = {
  role: 'ADMIN' | 'OFFICER';
  name: string;
  email: string;
  phone: string | null;
  employeeId?: string;
  designation?: string;
  municipality?: string;
  ward?: string;
  status: string;
  availability?: string;
  lastLoginAt: string;
  createdAt: string;
};
type Grant = { user: Staff; accessToken: string };
export const authApi = axios.create({
  baseURL: api.defaults.baseURL,
  withCredentials: true,
  timeout: 30000,
  headers: { 'X-CivicRoads': 'staff' },
});
let token = '';
let pending: Promise<Staff> | undefined;
let notify: (user: Staff | null) => void = () => {};
const accept = (data: Grant) => {
  resetQueries();
  token = data.accessToken;
  notify(data.user);
  return data.user;
};
function clear() {
  resetQueries();
  token = '';
  notify(null);
}
function renew() {
  const request = async () => accept((await authApi.post('/auth/refresh')).data.data);
  return (pending ??= (
    navigator.locks
      ? navigator.locks.request('civicroads-refresh', request).then((value) => value)
      : request()
  )
    .catch((e) => {
      clear();
      throw e;
    })
    .finally(() => {
      pending = undefined;
    }));
}
api.interceptors.request.use((config) => {
  if (token && /^\/(officer|admin|auth)\//.test(config.url || ''))
    config.headers.Authorization = 'Bearer ' + token;
  return config;
});
api.interceptors.response.use(
  (r) => {
    if (r.config.method !== 'get') resetQueries();
    return r;
  },
  async (error) => {
    const config = error.config;
    if (error.response?.status === 401 && config?.headers?.Authorization && !config.retried) {
      config.retried = true;
      if (config.headers.Authorization === 'Bearer ' + token) await renew();
      if (token) return api.request(config);
    }
    throw error;
  },
);
const Context = createContext<{
  user: Staff | null;
  ready: boolean;
  login: (portal: string, email: string, password: string) => Promise<void>;
  logout: (all?: boolean) => Promise<void>;
  end: () => void;
} | null>(null);
export const useAuth = () => useContext(Context)!;
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Staff | null>(null);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const protectedPage =
    /^\/(admin|officer)(?:\/|$)/.test(pathname) &&
    !/(login|forgot-password|reset-password)\/?$/.test(pathname);
  useEffect(()=>{if(user&&protectedPage)return follow(user.role)},[user,protectedPage]);
  useEffect(() => {
    notify = setUser;
    return () => {
      notify = () => {};
    };
  }, []);
  useEffect(() => {
    if (!protectedPage) {
      if (!pathname.endsWith('/login')) setReady(false);
      return;
    }
    if (ready) return;
    renew()
      .catch((e) => {
        if (e.response?.status !== 401) setFailure(true);
      })
      .finally(() => setReady(true));
  }, [protectedPage, ready, pathname]);
  useEffect(() => {
    if (!user || !protectedPage) return;
    const path = '/' + user.role.toLowerCase() + '/auth/me';
    let live = true;
    const verify = () =>
      api
        .get(path)
        .then(({ data }) => {
          if (live)
            setUser((prev) => (JSON.stringify(prev) === JSON.stringify(data.data) ? prev : data.data));
        })
        .catch((e) => {
          if (live && [401, 403].includes(e.response?.status)) clear();
        });
    if (pathname.endsWith('/profile')) void verify();
    const timer = setInterval(verify, 60000);
    window.addEventListener('focus', verify);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('focus', verify);
    };
  }, [user, protectedPage, pathname]);
  async function login(portal: string, email: string, password: string) {
    const response = await authApi.post('/' + portal + '/auth/login', { email, password });
    const staff = accept(response.data.data);
    setFailure(false);
    setReady(true);
    navigate('/' + staff.role.toLowerCase() + '/dashboard', { replace: true });
  }
  async function logout(all = false) {
    if (!user) return;
    const portal = user.role.toLowerCase();
    try {
      await api.post(all ? '/auth/logout-all' : '/' + portal + '/auth/logout');
    } catch (e) {
      if (!axios.isAxiosError(e) || e.response?.status !== 401) {
        alert('Could not confirm sign out. Please retry.');
        return;
      }
    }
    clear();
    navigate('/' + portal + '/login', { replace: true });
  }
  if (failure && protectedPage)
    return (
      <div className="p-8">
        Unable to verify session.{' '}
        <button
          onClick={() => {
            setFailure(false);
            setReady(false);
          }}
        >
          Retry
        </button>
      </div>
    );
  return <Context.Provider value={{ user, ready, login, logout, end: clear }}>{children}</Context.Provider>;
}
export function ProtectedRoute({ role, children }: { role: Staff['role']; children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <p className="p-8">Checking session...</p>;
  if (!user)
    return (
      <Navigate
        replace
        to={'/' + role.toLowerCase() + '/login'}
        state={{ notice: 'Please sign in to continue. Your session may have expired.' }}
      />
    );
  if (user.role !== role) return <Navigate replace to={'/' + user.role.toLowerCase() + '/dashboard'} />;
  return children;
}
