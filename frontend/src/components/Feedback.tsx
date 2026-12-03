import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
} from 'lucide-react';
import type { ApiFieldError } from '../types/api';

export type BannerVariant = 'error' | 'warning' | 'success' | 'info';

interface AlertBannerProps {
  variant?: BannerVariant;
  title?: string;
  message: string;
  errorCode?: string;
  details?: ApiFieldError[];
  onDismiss?: () => void;
  action?: React.ReactNode;
  className?: string;
}

const BANNER_STYLES: Record<
  BannerVariant,
  { wrapper: string; icon: React.ReactNode; badge: string }
> = {
  error: {
    wrapper: 'border-rose-200 bg-rose-50 text-rose-900',
    icon: <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />,
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  warning: {
    wrapper: 'border-amber-200 bg-amber-50 text-amber-900',
    icon: <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />,
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  success: {
    wrapper: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />,
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  info: {
    wrapper: 'border-indigo-200 bg-indigo-50 text-indigo-900',
    icon: <Info className="h-5 w-5 shrink-0 text-indigo-600" />,
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
};

export function AlertBanner({
  variant = 'error',
  title,
  message,
  errorCode,
  details,
  onDismiss,
  action,
  className = '',
}: AlertBannerProps) {
  const style = BANNER_STYLES[variant];

  return (
    <div
      role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
      className={`rounded-xl border p-4 ${style.wrapper} ${className}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5">{style.icon}</div>
        <div className="min-w-0 flex-1">
          {(title || errorCode) && (
            <div className="mb-1 flex flex-wrap items-center gap-2">
              {title && <h3 className="text-sm font-semibold">{title}</h3>}
              {errorCode && (
                <span
                  className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium ${style.badge}`}
                >
                  {errorCode}
                </span>
              )}
            </div>
          )}
          <p className="text-sm leading-relaxed">{message}</p>
          {details && details.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs opacity-90">
              {details.map((item, idx) => (
                <li key={`${item.field}-${idx}`}>
                  {item.field ? (
                    <>
                      <span className="font-medium">{item.field}:</span>{' '}
                      {item.message}
                    </>
                  ) : (
                    item.message
                  )}
                </li>
              ))}
            </ul>
          )}
          {action && <div className="mt-3">{action}</div>}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss message"
            className="rounded-md p-1 opacity-60 transition-opacity hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

interface LoadingSpinnerProps {
  label?: string;
  fullPage?: boolean;
  inline?: boolean;
}

export function LoadingSpinner({
  label = 'Loading…',
  fullPage = false,
  inline = false,
}: LoadingSpinnerProps) {
  if (inline) {
    return (
      <span className="inline-flex items-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 ${
        fullPage ? 'min-h-screen bg-slate-50 px-4' : 'py-12'
      }`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
      <p className="text-sm font-medium text-slate-600">{label}</p>
    </div>
  );
}

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
