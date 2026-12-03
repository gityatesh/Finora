import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  type: ToastType;
  title?: string;
  message: string;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const TOAST_STYLES: Record<
  ToastType,
  { container: string; icon: React.ReactNode; titleColor: string }
> = {
  success: {
    container: 'border-emerald-200 bg-white text-slate-900 shadow-lg ring-1 ring-emerald-500/15',
    icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />,
    titleColor: 'text-emerald-900',
  },
  error: {
    container: 'border-rose-200 bg-white text-slate-900 shadow-lg ring-1 ring-rose-500/15',
    icon: <XCircle className="h-5 w-5 shrink-0 text-rose-600" />,
    titleColor: 'text-rose-900',
  },
  warning: {
    container: 'border-amber-200 bg-white text-slate-900 shadow-lg ring-1 ring-amber-500/15',
    icon: <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />,
    titleColor: 'text-amber-900',
  },
  info: {
    container: 'border-indigo-200 bg-white text-slate-900 shadow-lg ring-1 ring-indigo-500/15',
    icon: <Info className="h-5 w-5 shrink-0 text-indigo-600" />,
    titleColor: 'text-indigo-900',
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type, title, message, durationMs = 5000 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, type, title, message, durationMs }]);

      if (durationMs > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, durationMs);
      }
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-4 z-50 flex w-full max-w-sm flex-col gap-2.5 sm:right-6 sm:top-6"
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.type];
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-4 transition-all ${style.container}`}
            >
              {style.icon}
              <div className="min-w-0 flex-1">
                {toast.title && (
                  <p className={`text-sm font-semibold ${style.titleColor}`}>
                    {toast.title}
                  </p>
                )}
                <p className="text-sm text-slate-700">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
