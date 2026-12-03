import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Lock, Mail, Sparkles } from 'lucide-react';
import { isApiError } from '../../api/client';
import { AuthLayout } from '../../components/AuthLayout';
import { AlertBanner, LoadingSpinner } from '../../components/Feedback';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { ApiFieldError } from '../../types/api';

interface DemoAccount {
  label: string;
  email: string;
  password: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { label: 'Customer', email: 'customer@finora.dev', password: 'Customer@123' },
  { label: 'Analyst', email: 'analyst@finora.dev', password: 'Analyst@123' },
  { label: 'Analyst 2', email: 'analyst2@finora.dev', password: 'Analyst@123' },
  { label: 'Manager', email: 'manager@finora.dev', password: 'Manager@123' },
  { label: 'Manager 2', email: 'manager2@finora.dev', password: 'Manager@123' },
  { label: 'Admin', email: 'admin@finora.dev', password: 'Admin@123' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const sessionExpired = searchParams.get('expired') === '1';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    errorCode?: string;
    details?: ApiFieldError[];
    fieldErrors?: Record<string, string>;
    variant?: 'error' | 'warning';
    title?: string;
  } | null>(null);

  const handleFillDemo = (account: DemoAccount) => {
    setEmail(account.email);
    setPassword(account.password);
    setErrorState(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorState(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorState({
        title: 'Missing credentials',
        message: 'Please enter both your email address and password.',
        fieldErrors: {
          ...(!trimmedEmail ? { email: 'Email is required.' } : {}),
          ...(!password ? { password: 'Password is required.' } : {}),
        },
      });
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({ email: trimmedEmail, password });
      showToast({
        type: 'success',
        message: `Welcome back, ${user.full_name}.`,
      });
      const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      const roleHome = getRoleHomePath(user.role);
      const destination =
        from && from.startsWith(roleHome) ? from : roleHome;
      navigate(destination, { replace: true });
    } catch (err) {
      if (isApiError(err)) {
        let title = 'Sign-in failed';
        let variant: 'error' | 'warning' = 'error';

        if (err.error_code === 'ACCOUNT_LOCKED') {
          title = 'Account temporarily locked';
          variant = 'warning';
        } else if (err.error_code === 'ACCOUNT_DISABLED') {
          title = 'Account disabled';
        } else if (err.status === 429 || err.error_code === 'TOO_MANY_REQUESTS') {
          title = 'Too many attempts';
          variant = 'warning';
        }

        setErrorState({
          title,
          variant,
          message: err.message,
          errorCode: err.error_code,
          details: err.details,
          fieldErrors: err.fieldErrors,
        });
      } else {
        setErrorState({
          title: 'Sign-in failed',
          message: 'An unexpected error occurred. Please try again.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to Finora"
      subtitle="Access your credit applications, risk reviews, and governance workspace"
    >
      <div className="space-y-5">
        {sessionExpired && !errorState && (
          <AlertBanner
            variant="warning"
            title="Session expired"
            message="Your session has expired or was signed out. Please sign in again."
          />
        )}

        {errorState && (
          <AlertBanner
            variant={errorState.variant || 'error'}
            title={errorState.title}
            message={errorState.message}
            errorCode={errorState.errorCode}
            details={errorState.details}
            onDismiss={() => setErrorState(null)}
          />
        )}

        {/* One-Click Demo Credentials */}
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            <span>Fill Demo Credentials</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DEMO_ACCOUNTS.map((account) => {
              const active = email === account.email;
              return (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => handleFillDemo(account)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'border border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-100/70'
                  }`}
                >
                  {account.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@finora.dev"
                className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  errorState?.fieldErrors?.email
                    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
                }`}
              />
            </div>
            {errorState?.fieldErrors?.email && (
              <p className="mt-1 text-xs text-rose-600">
                {errorState.fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <Link
                to="/forgot-password"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500"
              >
                <KeyRound className="h-3 w-3" />
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  errorState?.fieldErrors?.password
                    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errorState?.fieldErrors?.password && (
              <p className="mt-1 text-xs text-rose-600">
                {errorState.fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? <LoadingSpinner inline label="Signing in…" /> : 'Sign in'}
          </button>
        </form>

        <div className="border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
          New customer?{' '}
          <Link
            to="/register"
            className="font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Create a customer account
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
