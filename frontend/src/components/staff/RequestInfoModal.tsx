import React, { useEffect, useState } from 'react';
import { HelpCircle, Loader2, Send, X } from 'lucide-react';
import { isApiError, reviewsApi } from '../../api/client';
import { AlertBanner } from '../Feedback';
import { useToast } from '../../context/ToastContext';
import type { StaffApplicationDetail } from '../../types/api';

interface RequestInfoModalProps {
  applicationId: string;
  customerName: string;
  open: boolean;
  onClose: () => void;
  onUpdated: (updated: StaffApplicationDetail) => void;
}

export function RequestInfoModal({
  applicationId,
  customerName,
  open,
  onClose,
  onUpdated,
}: RequestInfoModalProps) {
  const { showToast } = useToast();
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, submitting]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = message.trim();
    if (trimmed.length < 5 || trimmed.length > 2000) {
      setError('Message must be between 5 and 2,000 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await reviewsApi.requestInfo(applicationId, {
        message: trimmed,
      });
      setMessage('');
      showToast({
        type: 'success',
        title: 'Information requested',
        message: `${customerName} has been notified and the case moved to Needs Information.`,
      });
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Failed to send information request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-info-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="request-info-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Request More Information
              </h2>
              <p className="text-xs text-slate-500">
                Applicant: {customerName}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
          This message will be visible to the customer and will transition the
          application to <strong>Needs Information</strong> until they respond.
        </div>

        {error && (
          <AlertBanner
            variant="error"
            message={error}
            onDismiss={() => setError(null)}
            className="mt-4"
          />
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="info-request-message"
              className="block text-sm font-medium text-slate-700"
            >
              Clarification Request (5–2,000 characters)
            </label>
            <textarea
              id="info-request-message"
              rows={4}
              required
              disabled={submitting}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Explain what additional documentation, explanation, or limit adjustment is needed…"
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
            />
            <p className="mt-1 text-right text-xs text-slate-400">
              {message.trim().length} / 2000 characters
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{submitting ? 'Sending…' : 'Send Request'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
