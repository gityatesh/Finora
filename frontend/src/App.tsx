import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { LoadingSpinner } from './components/Feedback';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import { AuthProvider, getRoleHomePath, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { ApplicationDetailPage } from './pages/customer/ApplicationDetailPage';
import { ApplicationFormPage } from './pages/customer/ApplicationFormPage';
import { ApplicationsListPage } from './pages/customer/ApplicationsListPage';
import { CustomerDashboardPage } from './pages/customer/CustomerDashboardPage';
import { NotificationsPage } from './pages/customer/NotificationsPage';
import { ProfilePage } from './pages/customer/ProfilePage';
import { AppealsQueuePage } from './pages/manager/AppealsQueuePage';
import { ManagerOverviewPage } from './pages/manager/ManagerOverviewPage';
import { ModelMonitoringPage } from './pages/manager/ModelMonitoringPage';
import { SecondApprovalsPage } from './pages/manager/SecondApprovalsPage';
import { PolicyRulesPage } from './pages/rules/PolicyRulesPage';
import { StaffAlertsPage } from './pages/staff/StaffAlertsPage';
import { StaffCaseDetailPage } from './pages/staff/StaffCaseDetailPage';
import { StaffCaseQueuePage } from './pages/staff/StaffCaseQueuePage';
import { StaffDashboardPage } from './pages/staff/StaffDashboardPage';

function RootRedirect() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingSpinner fullPage label="Loading Finora…" />;
  }

  return (
    <Navigate to={user ? getRoleHomePath(user.role) : '/login'} replace />
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      {/* Public Auth Routes */}
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnlyRoute>
            <RegisterPage />
          </PublicOnlyRoute>
        }
      />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Customer Workspace */}
      <Route
        path="/customer"
        element={
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<CustomerDashboardPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route
          path="apply"
          element={<Navigate to="/customer/applications/new" replace />}
        />
        <Route path="applications" element={<ApplicationsListPage />} />
        <Route path="applications/new" element={<ApplicationFormPage />} />
        <Route path="applications/:id" element={<ApplicationDetailPage />} />
        <Route path="applications/:id/edit" element={<ApplicationFormPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>

      {/* Staff & Analyst Case Review Workbench (ANALYST & MANAGER) */}
      <Route
        path="/analyst"
        element={
          <ProtectedRoute allowedRoles={['ANALYST', 'MANAGER']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StaffCaseQueuePage />} />
        <Route path="cases/:id" element={<StaffCaseDetailPage />} />
        <Route path="dashboard" element={<StaffDashboardPage />} />
        <Route path="alerts" element={<StaffAlertsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>

      {/* Shared Staff Analytics Dashboard Alias (ANALYST & MANAGER) */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute allowedRoles={['ANALYST', 'MANAGER']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StaffDashboardPage />} />
      </Route>

      {/* Shared Policy Rules Alias (MANAGER & ADMIN) */}
      <Route
        path="/rules"
        element={
          <ProtectedRoute allowedRoles={['MANAGER', 'ADMIN']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<PolicyRulesPage />} />
      </Route>

      {/* Shared Staff Alerts Center (ANALYST & MANAGER) */}
      <Route
        path="/manager/alerts"
        element={
          <ProtectedRoute allowedRoles={['ANALYST', 'MANAGER']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StaffAlertsPage />} />
      </Route>

      {/* Bank Manager Workspace */}
      <Route
        path="/manager"
        element={
          <ProtectedRoute allowedRoles={['MANAGER']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<ManagerOverviewPage />} />
        <Route path="second-approvals" element={<SecondApprovalsPage />} />
        <Route path="appeals" element={<AppealsQueuePage />} />
        <Route path="dashboard" element={<StaffDashboardPage />} />
        <Route path="model-monitoring" element={<ModelMonitoringPage />} />
        <Route path="rules" element={<PolicyRulesPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>

      {/* System Administrator Workspace */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminUsersPage />} />
        <Route path="rules" element={<PolicyRulesPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
