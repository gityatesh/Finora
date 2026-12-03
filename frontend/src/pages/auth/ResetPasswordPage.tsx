import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { authApi, isApiError } from '../../api/client';
import { AuthLayout } from '../../components/AuthLayout';
import { AlertBanner, LoadingSpinner } from '../../components/Feedback';
import {
  PasswordRequirements,
  validatePasswordStrength,
} from '../../components/PasswordRequirements';
import type { ApiFieldError } from '../../types/api';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [errorState, setErrorState] = useState<{
    title?: string;
    message: string;
    errorCode?: string;
    details?: ApiFieldError[];
    fieldErrors?: Record<string, string>;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorState(null);

    if (!token) {
      setErrorState({
        title: 'Missing reset token',
        message:
          'No reset token was found in the URL. Request a new password reset link and open it directly from your email.',
      });
      return;
    }

    const fieldErrors: Record<string, string> = {};
    const pwError = validatePasswordStrength(newPassword);
    if (pwError) {
      fieldErrors.new_password = pwError;
    }
    if (newPassword !== confirmPassword) {
      fieldErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      setErrorState({
        title: 'Invalid password',
        message: 'Please fix the highlighted fields before submitting.',
        fieldErrors,
      });
      return;
    }

    setSubmitting(true);
    try {
      const response = await authApi.resetPassword({
        token,
        new_password: newPassword,
      });
      setSuccessMessage(response.message);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      if (isApiError(err)) {
        let title = 'Password reset failed';
        if (err.error_code === 'INVALID_RESET_TOKEN') {
          title = 'Invalid or expired reset link';
        } else if (err.status === 429 || err.error_code === 'TOO_MANY_REQUESTS') {
          title = 'Rate limit reached';
        }
        setErrorState({
          title,
          message: err.message,
          errorCode: err.error_code,
          details: err.details,
          fieldErrors: err.fieldErrors,
        });
      } else {
        setErrorState({
          title: 'Password reset failed',
          message: 'Unable to reset password. Please try again.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a new password for your Finora account"
    >
      <div className="space-y-5">
        {!token && !successMessage && (
          <AlertBanner
            variant="warning"
            title="Reset token missing"
            message="This page expects a ?token=... link from your password reset email."
            action={
              <Link
                to="/forgot-password"
                className="inline-flex items-center rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Request a reset link
              </Link>
            }
          />
        )}

        {successMessage && (
          <AlertBanner
            variant="success"
            title="Password updated"
            message={successMessage}
            action={
              <Link
                to="/login"
                className="inline-flex items-center rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Sign in with your new password
              </Link>
            }
          />
        )}

        {errorState && (
          <AlertBanner
            variant={errorState.errorCode === 'TOO_MANY_REQUESTS' ? 'warning' : 'error'}
            title={errorState.title}
            message={errorState.message}
            errorCode={errorState.errorCode}
            details={errorState.details}
            onDismiss={() => setErrorState(null)}
            action={
              errorState.errorCode === 'INVALID_RESET_TOKEN' ? (
                <Link
                  to="/forgot-password"
                  className="inline-flex items-center rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  Request a new reset link
                </Link>
              ) : undefined
            }
          />
        )}

        {!successMessage && (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="reset-new-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                New password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  disabled={!token || submitting}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter your new password"
                  className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-100 ${
                    errorState?.fieldErrors?.new_password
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
              {errorState?.fieldErrors?.new_password && (
                <p className="mt-1 text-xs text-rose-600">
                  {errorState.fieldErrors.new_password}
                </p>
              )}
              <PasswordRequirements password={newPassword} />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Confirm new password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  disabled={!token || submitting}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className={`w-full rounded-xl border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-100 ${
                    errorState?.fieldErrors?.confirmPassword
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
                  }`}
                />
              </div>
              {errorState?.fieldErrors?.confirmPassword && (
                <p className="mt-1 text-xs text-rose-600">
                  {errorState.fieldErrors.confirmPassword}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={!token || submitting}
              className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <LoadingSpinner inline label="Updating password…" />
              ) : (
                'Update password'
              )}
            </button>
          </form>
        )}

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
