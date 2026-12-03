import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { LoadingSpinner } from './components/Feedback';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import { AuthProvider, getRoleHomePath, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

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
        <Route
          index
          element={
            <PlaceholderPage
              title="Customer Overview"
              description="Track your credit limit applications, financial profile status, and decision explanations."
            />
          }
        />
        <Route
          path="profile"
          element={
            <PlaceholderPage
              title="Financial Profile & Bank Statements"
              description="Manage income, expenses, debt, employment status, and upload CSV bank statements."
            />
          }
        />
        <Route
          path="apply"
          element={
            <PlaceholderPage
              title="New Credit Limit Application"
              description="Save a draft or submit a new credit limit application for assessment."
            />
          }
        />
        <Route
          path="applications"
          element={
            <PlaceholderPage
              title="My Applications"
              description="View application progress, respond to information requests, or file an appeal."
            />
          }
        />
        <Route
          path="notifications"
          element={
            <PlaceholderPage
              title="Notifications"
              description="Review in-app notifications regarding your credit applications."
            />
          }
        />
      </Route>

      {/* Credit Analyst Workspace */}
      <Route
        path="/analyst"
        element={
          <ProtectedRoute allowedRoles={['ANALYST']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <PlaceholderPage
              title="Analyst Work Queue"
              description="Claim applications, inspect LimitForge AI risk assessments, bureau reports, and reason codes."
            />
          }
        />
        <Route
          path="dashboard"
          element={
            <PlaceholderPage
              title="Portfolio Dashboard"
              description="Monitor application counts, risk distribution, and CSV exports."
            />
          }
        />
        <Route
          path="alerts"
          element={
            <PlaceholderPage
              title="Operational Alerts"
              description="Review assessment failures, high-risk escalations, and SLA alerts."
            />
          }
        />
        <Route
          path="notifications"
          element={
            <PlaceholderPage
              title="Notifications"
              description="Review case assignments and customer replies."
            />
          }
        />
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
        <Route
          index
          element={
            <PlaceholderPage
              title="Manager Case Queue"
              description="Assign analysts, review escalated cases, and issue override decisions."
            />
          }
        />
        <Route
          path="second-approvals"
          element={
            <PlaceholderPage
              title="Pending Second Approvals (Four-Eyes)"
              description="Confirm or decline large override approvals proposed by another manager."
            />
          }
        />
        <Route
          path="appeals"
          element={
            <PlaceholderPage
              title="Customer Appeals Queue"
              description="Review and decide customer appeals on rejected applications."
            />
          }
        />
        <Route
          path="dashboard"
          element={
            <PlaceholderPage
              title="Portfolio Dashboard"
              description="Analyze portfolio KPIs, approval rates, risk mix, and export CSV reports."
            />
          }
        />
        <Route
          path="model-monitoring"
          element={
            <PlaceholderPage
              title="LimitForge Model Monitoring"
              description="Track approval rates, failure rates, risk mix, and override rates per AI model version."
            />
          }
        />
        <Route
          path="alerts"
          element={
            <PlaceholderPage
              title="Operational Alerts"
              description="Acknowledge critical assessment failures, SLA breaches, and second-approval alerts."
            />
          }
        />
        <Route
          path="rules"
          element={
            <PlaceholderPage
              title="Active Credit Policy Rules"
              description="Inspect the active policy thresholds, escalation limits, and SLA configuration."
            />
          }
        />
        <Route
          path="notifications"
          element={
            <PlaceholderPage
              title="Notifications"
              description="Review escalations, appeals, and second-approval updates."
            />
          }
        />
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
        <Route
          index
          element={
            <PlaceholderPage
              title="User Management"
              description="Search users, create staff or customer accounts, change roles, toggle status, and unlock accounts."
            />
          }
        />
        <Route
          path="rules"
          element={
            <PlaceholderPage
              title="Policy Rules Configuration"
              description="Create, version, and activate decision policy rules."
            />
          }
        />
        <Route
          path="notifications"
          element={
            <PlaceholderPage
              title="Notifications"
              description="System and administrative notifications."
            />
          }
        />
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
