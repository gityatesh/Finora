import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Mail } from 'lucide-react';
import { authApi, isApiError } from '../../api/client';
import { AuthLayout } from '../../components/AuthLayout';
import { AlertBanner, LoadingSpinner } from '../../components/Feedback';
import type { ApiFieldError } from '../../types/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{
    message: string;
    errorCode?: string;
    details?: ApiFieldError[];
    fieldErrors?: Record<string, string>;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorState(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorState({
        message: 'Please enter a valid email address.',
        fieldErrors: { email: 'Valid email address is required.' },
      });
      return;
    }

    setSubmitting(true);
    try {
      const response = await authApi.forgotPassword({ email: trimmedEmail });
      setSuccessMessage(response.message);
    } catch (err) {
      if (isApiError(err)) {
        setErrorState({
          message: err.message,
          errorCode: err.error_code,
          details: err.details,
          fieldErrors: err.fieldErrors,
        });
      } else {
        setErrorState({
          message: 'Unable to request a password reset. Please try again.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email address and we will send a single-use reset link"
    >
      <div className="space-y-5">
        {successMessage && (
          <AlertBanner
            variant="success"
            title="Reset request submitted"
            message={successMessage}
            action={
              <p className="text-xs text-emerald-800">
                Local development inbox:{' '}
                <a
                  href="http://localhost:8025"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline hover:text-emerald-950"
                >
                  Open Mailpit (localhost:8025)
                  <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            }
          />
        )}

        {errorState && (
          <AlertBanner
            variant={errorState.errorCode === 'TOO_MANY_REQUESTS' ? 'warning' : 'error'}
            title={
              errorState.errorCode === 'TOO_MANY_REQUESTS'
                ? 'Rate limit reached'
                : 'Request failed'
            }
            message={errorState.message}
            errorCode={errorState.errorCode}
            details={errorState.details}
            onDismiss={() => setErrorState(null)}
          />
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="forgot-email"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@finora.dev"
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

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <LoadingSpinner inline label="Sending reset link…" />
            ) : (
              'Send reset link'
            )}
          </button>
        </form>

        <div className="border-t border-slate-100 pt-4 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
