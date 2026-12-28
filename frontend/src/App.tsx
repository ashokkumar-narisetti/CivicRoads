import { useEffect, useState, type ComponentType } from 'react';
// Commit each route as soon as its chunk arrives, without delaying the shell
// behind a second Suspense reveal. The module contains no response state.
function route<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  let resolved: ComponentType<P> | undefined;
  return function Page(props: P) {
    const [Component, set] = useState(() => resolved);
    const [failed, fail] = useState(false);
    useEffect(() => {
      if (Component || failed) return;
      let live = true;
      load().then(
        (m) => {
          resolved = m.default;
          if (live) set(() => m.default);
        },
        () => {
          if (live) fail(true);
        },
      );
      return () => {
        live = false;
      };
    }, [Component, failed]);
    if (Component) return <Component {...props} />;
    return failed ? (
      <button className="p-6 text-blue" onClick={() => fail(false)}>
        Retry opening page
      </button>
    ) : (
      <div role="status" className="p-6 animate-pulse">
        <p>Opening page...</p>
        <div className="h-24 rounded bg-slate-200" />
      </div>
    );
  };
}
const Inspection = route<object>(() => import('./pages/admin/Complaints').then((m) => ({ default: m.Inspection })));
import { AuthProvider, ProtectedRoute } from './lib/auth';
const Recovery = route<{reset?:boolean}>(() => import('./components/PasswordForm').then((m) => ({ default: m.Recovery })));
import { Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/citizen/LandingPage';
const ReportDefectPage = route(() => import('./pages/citizen/ReportDefectPage'));
const TrackComplaintPage = route(() => import('./pages/citizen/TrackComplaintPage'));
const OfficerLoginPage = route(() => import('./pages/officer/LoginPage'));
const OfficerLayout = route(() => import('./components/officer/OfficerLayout'));
const OfficerDashboard = route(() => import('./pages/officer/Dashboard'));
const OfficerComplaints = route(() => import('./pages/officer/Complaints'));
const OfficerComplaintDetails = route(() => import('./pages/officer/ComplaintDetails'));
const OfficerAnalytics = route(() => import('./pages/officer/Analytics'));
const OfficerReports = route(() => import('./pages/officer/Reports'));
const OfficerNotifications = route(() => import('./pages/officer/Notifications'));
const OfficerProfile = route(() => import('./pages/officer/Profile'));

const AdminLoginPage = route(() => import('./pages/admin/LoginPage'));
const AdminLayout = route(() => import('./components/admin/AdminLayout'));
const AdminDashboard = route(() => import('./pages/admin/Dashboard'));
const Postal = route(() => import('./pages/admin/Postal'));
const Boundaries = route(() => import('./pages/admin/Boundaries'));
const Municipalities = route(() => import('./pages/admin/Municipalities'));
const Officers = route(() => import('./pages/admin/Officers'));
const Complaints = route(() => import('./pages/admin/Complaints'));
const Reassignment = route(() => import('./pages/admin/Reassignment'));
const AIMonitoring = route(() => import('./pages/admin/AIMonitoring'));
const Reports = route(() => import('./pages/admin/Reports'));
const Analytics = route(() => import('./pages/admin/Analytics'));
const AuditLogs = route(() => import('./pages/admin/AuditLogs'));
const Settings = route(() => import('./pages/admin/Settings'));
const Notifications = route(() => import('./pages/admin/Notifications'));
const Profile = route(() => import('./pages/admin/Profile'));

function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Citizen Portal */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/report" element={<ReportDefectPage />} />
        <Route path="/track" element={<TrackComplaintPage />} />

        {/* Officer Portal */}
        <Route path="/officer/login" element={<OfficerLoginPage />} />
        <Route path="/officer/forgot-password" element={<Recovery />} />
        <Route path="/officer/reset-password" element={<Recovery reset />} />
        <Route
          path="/officer"
          element={
            <ProtectedRoute role="OFFICER">
              <OfficerLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/officer/dashboard" replace />} />
          <Route path="dashboard" element={<OfficerDashboard />} />
          <Route path="complaints" element={<OfficerComplaints />} />
          <Route path="complaints/:id" element={<OfficerComplaintDetails />} />
          <Route path="analytics" element={<OfficerAnalytics />} />
          <Route path="reports" element={<OfficerReports />} />
          <Route path="notifications" element={<OfficerNotifications />} />
          <Route path="profile" element={<OfficerProfile />} />
          <Route path="*" element={<Navigate replace to="dashboard" />} />
        </Route>

        {/* Admin Portal (Layout wrapped) */}
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin/forgot-password" element={<Recovery />} />
        <Route path="/admin/reset-password" element={<Recovery reset />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute role="ADMIN">
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="complaints/:id" element={<Inspection />} />
          <Route path="work-orders" element={<Complaints orders />} />
          <Route path="postal" element={<Postal />} />
          <Route path="boundaries" element={<Boundaries />} />
          <Route path="municipalities" element={<Municipalities />} />
          <Route path="officers" element={<Officers />} />
          <Route path="complaints" element={<Complaints />} />
          <Route path="reassignment" element={<Reassignment />} />
          <Route path="ai-monitoring" element={<AIMonitoring />} />
          <Route path="reports" element={<Reports />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="audit-logs" element={<AuditLogs />} />
          <Route path="settings" element={<Settings />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<Navigate replace to="dashboard" />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}

export default App;
