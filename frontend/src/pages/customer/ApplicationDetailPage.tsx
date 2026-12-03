import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  MessageSquare,
  Pencil,
  Scale,
  Send,
  XCircle,
} from 'lucide-react';
import { appealsApi, applicationsApi, isApiError } from '../../api/client';
import { AlertBanner, LoadingSpinner } from '../../components/Feedback';
import {
  AppealStatusBadge,
  ApplicationStatusBadge,
} from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import type { CustomerApplicationDetail } from '../../types/api';
import { formatCurrency, formatDateTime } from '../../utils/format';

interface CustomerTimelineEvent {
  id: string;
  title: string;
  description?: string;
  timestamp: string | null;
  statusTag?: string;
}

export function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { showToast } = useToast();

  const initialApplication = useMemo(() => {
    const state = location.state as { application?: CustomerApplicationDetail } | null;
    if (state?.application && state.application.application_id === id) {
      return state.application;
    }
    return null;
  }, [id, location.state]);

  const [application, setApplication] =
    useState<CustomerApplicationDetail | null>(initialApplication);
  const [loading, setLoading] = useState(!initialApplication);
  const [error, setError] = useState<string | null>(null);

  // Draft submit state
  const [submittingDraft, setSubmittingDraft] = useState(false);

  // More info reply state
  const [infoReply, setInfoReply] = useState('');
  const [revisedLimit, setRevisedLimit] = useState('');
  const [submittingInfo, setSubmittingInfo] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);

  // Withdraw confirmation state
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  // Appeal state
  const [appealReason, setAppealReason] = useState('');
  const [submittedAppealReason, setSubmittedAppealReason] = useState<
    string | null
  >(null);
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    if (!initialApplication) {
      setLoading(true);
    }
    setError(null);
    try {
      const appRes = await applicationsApi.get<CustomerApplicationDetail>(id);
      setApplication(appRes);
      setRevisedLimit(
        appRes.requested_credit_limit !== null &&
          appRes.requested_credit_limit !== undefined
          ? String(appRes.requested_credit_limit)
          : ''
      );
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load application details.'
      );
    } finally {
      setLoading(false);
    }
  }, [id, initialApplication]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleSubmitDraft = async () => {
    if (!id) return;
    setSubmittingDraft(true);
    try {
      const updated = await applicationsApi.submitDraft(id);
      setApplication(updated);
      setRevisedLimit(
        updated.requested_credit_limit !== null &&
          updated.requested_credit_limit !== undefined
          ? String(updated.requested_credit_limit)
          : ''
      );
      showToast({
        type: 'success',
        title: 'Application submitted',
        message: `Status: ${updated.status_label}. Credit bureau and LimitForge AI checks have completed.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Submission failed',
        message: isApiError(err) ? err.message : 'Could not submit draft.',
      });
    } finally {
      setSubmittingDraft(false);
    }
  };

  const handleSubmitInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setInfoError(null);

    const trimmedNote = infoReply.trim();
    if (trimmedNote.length < 3) {
      setInfoError('Please provide a response of at least 3 characters.');
      return;
    }

    let parsedLimit: number | undefined;
    if (revisedLimit.trim() !== '') {
      const num = Number(revisedLimit);
      if (Number.isNaN(num) || num <= 0) {
        setInfoError('Requested credit limit must be greater than 0.');
        return;
      }
      parsedLimit = num;
    }

    setSubmittingInfo(true);
    try {
      const updated = await applicationsApi.submitInfo(id, {
        customer_response_note: trimmedNote,
        requested_credit_limit: parsedLimit,
      });
      setApplication(updated);
      setInfoReply('');
      showToast({
        type: 'success',
        title: 'Response submitted',
        message: 'Your application is back under review.',
      });
    } catch (err) {
      setInfoError(
        isApiError(err) ? err.message : 'Failed to submit your response.'
      );
    } finally {
      setSubmittingInfo(false);
    }
  };

  const handleWithdraw = async () => {
    if (!id) return;
    setWithdrawing(true);
    try {
      const updated = await applicationsApi.withdraw(id);
      setApplication(updated);
      setConfirmWithdraw(false);
      showToast({
        type: 'info',
        title: 'Application withdrawn',
        message: 'Your credit limit application has been withdrawn.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Cannot withdraw application',
        message: isApiError(err)
          ? err.message
          : 'Failed to withdraw application.',
      });
    } finally {
      setWithdrawing(false);
    }
  };

  const handleFileAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setAppealError(null);

    const trimmed = appealReason.trim();
    if (trimmed.length < 10 || trimmed.length > 2000) {
      setAppealError(
        'Your appeal reason must be between 10 and 2,000 characters.'
      );
      return;
    }

    setSubmittingAppeal(true);
    try {
      const updated = await appealsApi.file(id, { appeal_reason: trimmed });
      setApplication(updated);
      setSubmittedAppealReason(trimmed);
      setAppealReason('');
      showToast({
        type: 'success',
        title: 'Appeal submitted',
        message: 'A bank manager will review your appeal.',
      });
    } catch (err) {
      if (isApiError(err)) {
        if (err.error_code === 'APPEAL_ALREADY_FILED') {
          setAppealError(
            'An appeal has already been filed for this application.'
          );
          void loadDetail();
        } else if (err.error_code === 'APPEAL_NOT_ALLOWED') {
          setAppealError(
            'Appeals are only permitted for rejected applications.'
          );
        } else {
          setAppealError(err.message);
        }
      } else {
        setAppealError('Failed to submit appeal.');
      }
    } finally {
      setSubmittingAppeal(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading application details…" />;
  }

  if (error || !application) {
    return (
      <div className="space-y-4">
        <Link
          to="/customer/applications"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Applications
        </Link>
        <AlertBanner
          variant="error"
          title="Could not load application"
          message={error ?? 'Application not found.'}
        />
      </div>
    );
  }

  const { decision, appeal, info_requests } = application;
  const isDraft = application.application_status === 'DRAFT';
  const needsInfo = application.application_status === 'NEEDS_INFORMATION';
  const showAppealForm =
    application.application_status === 'REJECTED' &&
    application.can_appeal &&
    !appeal;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/customer/applications"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Applications</span>
        </Link>
      </div>

      {/* Application Summary Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <ApplicationStatusBadge
                status={application.application_status}
                label={application.status_label}
              />
              <span className="font-mono text-xs text-slate-400">
                ID: {application.application_id}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Credit Limit Application
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {application.submission_date
                ? `Submitted ${formatDateTime(application.submission_date)}`
                : 'Draft application — not yet submitted'}
              {application.updated_at &&
                ` · Updated ${formatDateTime(application.updated_at)}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isDraft && (
              <>
                <Link
                  to={`/customer/applications/${application.application_id}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-4 w-4" />
                  <span>Edit Draft</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleSubmitDraft()}
                  disabled={submittingDraft}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submittingDraft ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>
                    {submittingDraft ? 'Submitting…' : 'Submit Application'}
                  </span>
                </button>
              </>
            )}

            {application.can_withdraw && !confirmWithdraw && (
              <button
                type="button"
                onClick={() => setConfirmWithdraw(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100"
              >
                <XCircle className="h-4 w-4" />
                <span>Withdraw Application</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Withdraw Confirmation */}
        {application.can_withdraw && confirmWithdraw && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-rose-900">
                Withdraw this application?
              </p>
              <p className="text-xs text-rose-700">
                This action cannot be undone. You would need to start a new
                application if you change your mind.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={withdrawing}
                onClick={() => setConfirmWithdraw(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={withdrawing}
                onClick={() => void handleWithdraw()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {withdrawing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirm Withdraw</span>
              </button>
            </div>
          </div>
        )}

        {/* Key Figures */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">
              Requested Credit Limit
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {formatCurrency(application.requested_credit_limit)}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2">
            <p className="text-xs font-medium text-slate-500">Purpose</p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {application.application_purpose || (
                <span className="italic text-slate-400">Not specified</span>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Decision Card (Customer-safe fields only) */}
      {decision && (
        <section
          className={`rounded-2xl border p-6 shadow-sm ${
            decision.decision_outcome === 'APPROVED'
              ? 'border-emerald-200 bg-emerald-50/60'
              : 'border-rose-200 bg-rose-50/60'
          }`}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              {decision.decision_outcome === 'APPROVED' ? (
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
              )}
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {decision.decision_outcome === 'APPROVED'
                    ? 'Application Approved'
                    : 'Application Declined'}
                </h2>
                <p className="text-xs text-slate-600">
                  {decision.decision_stage === 'APPEAL'
                    ? 'Appeal Decision'
                    : 'Initial Decision'}{' '}
                  · Decided {formatDateTime(decision.decided_at)}
                </p>
              </div>
            </div>

            {decision.decision_outcome === 'APPROVED' && (
              <div className="rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Approved Limit
                </p>
                <p className="text-xl font-bold text-emerald-800">
                  {formatCurrency(decision.approved_credit_limit)}
                </p>
              </div>
            )}
          </div>

          {decision.customer_explanation && (
            <div className="mt-4 rounded-xl border border-white/80 bg-white/80 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Decision Explanation
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-800">
                {decision.customer_explanation}
              </p>
            </div>
          )}
        </section>
      )}

      {/* More Information Requests & Reply Form */}
      {(info_requests.length > 0 || needsInfo) && (
        <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-5 w-5 text-amber-600" />
            <h2 className="text-lg font-semibold text-slate-900">
              Information Requested
            </h2>
          </div>

          {info_requests.length > 0 && (
            <div className="mt-4 space-y-3">
              {info_requests.map((req, idx) => (
                <div
                  key={`${req.created_at}-${idx}`}
                  className="rounded-xl border border-amber-100 bg-amber-50/70 p-4"
                >
                  <p className="text-sm text-slate-900">{req.message}</p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Requested {formatDateTime(req.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}

          {application.customer_response_note && !needsInfo && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Your Response
              </p>
              <p className="mt-1 text-sm text-slate-800">
                {application.customer_response_note}
              </p>
            </div>
          )}

          {needsInfo && (
            <form onSubmit={handleSubmitInfo} className="mt-5 space-y-4 border-t border-slate-100 pt-5">
              {infoError && (
                <AlertBanner
                  variant="error"
                  message={infoError}
                  onDismiss={() => setInfoError(null)}
                />
              )}

              <div>
                <label
                  htmlFor="customer_response_note"
                  className="block text-sm font-medium text-slate-700"
                >
                  Your Response
                </label>
                <textarea
                  id="customer_response_note"
                  rows={3}
                  required
                  value={infoReply}
                  onChange={(e) => setInfoReply(e.target.value)}
                  placeholder="Provide the requested clarification or details…"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="revised_limit"
                  className="block text-sm font-medium text-slate-700"
                >
                  Updated Requested Credit Limit (optional)
                </label>
                <input
                  id="revised_limit"
                  type="number"
                  min="1"
                  step="any"
                  value={revisedLimit}
                  onChange={(e) => setRevisedLimit(e.target.value)}
                  className="mt-1.5 block w-full max-w-xs rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingInfo}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submittingInfo ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MessageSquare className="h-4 w-4" />
                  )}
                  <span>
                    {submittingInfo ? 'Submitting Reply…' : 'Submit Information'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Single-Use Appeal Form or Existing Appeal Status */}
      {showAppealForm && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Appeal This Decision
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                You may file one appeal for this rejected application. Explain
                any additional context or changes in your financial situation.
              </p>
            </div>
          </div>

          {appealError && (
            <AlertBanner
              variant="error"
              message={appealError}
              onDismiss={() => setAppealError(null)}
              className="mt-4"
            />
          )}

          <form onSubmit={handleFileAppeal} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="appeal_reason"
                className="block text-sm font-medium text-slate-700"
              >
                Appeal Reason (10–2,000 characters)
              </label>
              <textarea
                id="appeal_reason"
                rows={4}
                required
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value)}
                placeholder="Explain why you believe this decision should be reconsidered…"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <p className="mt-1 text-right text-xs text-slate-400">
                {appealReason.trim().length} / 2000 characters
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingAppeal}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
              >
                {submittingAppeal ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Scale className="h-4 w-4" />
                )}
                <span>
                  {submittingAppeal ? 'Submitting Appeal…' : 'Submit Appeal'}
                </span>
              </button>
            </div>
          </form>
        </section>
      )}

      {appeal && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Scale className="h-5 w-5 text-orange-600" />
              <h2 className="text-lg font-semibold text-slate-900">
                Appeal Status
              </h2>
            </div>
            <AppealStatusBadge status={appeal.appeal_status} />
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Submitted {formatDateTime(appeal.submitted_at)}
          </p>

          {submittedAppealReason && (
            <div className="mt-4 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Submitted Reason
              </p>
              <p className="mt-1 text-sm text-slate-800">
                {submittedAppealReason}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Customer-Safe Application Timeline */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-2.5">
          <Clock className="h-5 w-5 text-indigo-600" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Application Timeline
            </h2>
            <p className="text-xs text-slate-500">
              Chronological record of your application milestones.
            </p>
          </div>
        </div>

        {(() => {
          const milestones: CustomerTimelineEvent[] = [];

          if (application.submission_date) {
            milestones.push({
              id: 'submitted',
              title: 'Application Submitted',
              description: `Requested credit limit of ${formatCurrency(
                application.requested_credit_limit
              )}.`,
              timestamp: application.submission_date,
              statusTag: 'SUBMITTED',
            });
          } else {
            milestones.push({
              id: 'draft',
              title: 'Draft Saved',
              description: 'Application saved as a draft and awaiting submission.',
              timestamp: application.updated_at,
              statusTag: 'DRAFT',
            });
          }

          info_requests.forEach((req, idx) => {
            milestones.push({
              id: `info-req-${idx}`,
              title: 'Additional Information Requested',
              description: req.message,
              timestamp: req.created_at,
              statusTag: 'NEEDS_INFORMATION',
            });
          });

          if (application.customer_response_note) {
            milestones.push({
              id: 'info-response',
              title: 'Information Response Submitted',
              description: application.customer_response_note,
              timestamp: application.updated_at,
              statusTag: 'UNDER_REVIEW',
            });
          }

          if (decision) {
            milestones.push({
              id: 'decision',
              title:
                decision.decision_outcome === 'APPROVED'
                  ? 'Application Approved'
                  : 'Application Declined',
              description:
                decision.decision_outcome === 'APPROVED'
                  ? `Approved credit limit: ${formatCurrency(
                      decision.approved_credit_limit
                    )}.`
                  : decision.customer_explanation,
              timestamp: decision.decided_at,
              statusTag: decision.decision_outcome,
            });
          }

          if (appeal) {
            milestones.push({
              id: 'appeal',
              title: `Appeal ${appeal.appeal_status}`,
              description: 'Customer appeal recorded for manager review.',
              timestamp: appeal.submitted_at,
              statusTag: 'UNDER_APPEAL',
            });
          }

          if (
            application.application_status === 'WITHDRAWN' &&
            application.updated_at
          ) {
            milestones.push({
              id: 'withdrawn',
              title: 'Application Withdrawn',
              description: 'You withdrew this application.',
              timestamp: application.updated_at,
              statusTag: 'WITHDRAWN',
            });
          } else if (
            application.application_status === 'UNDER_REVIEW' &&
            !application.customer_response_note &&
            application.updated_at
          ) {
            milestones.push({
              id: 'under-review',
              title: 'Under Staff Review',
              description: 'Your application is currently being reviewed.',
              timestamp: application.updated_at,
              statusTag: 'UNDER_REVIEW',
            });
          }

          milestones.sort((a, b) => {
            const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
            const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
            return ta - tb;
          });

          return milestones.length === 0 ? (
            <p className="text-sm text-slate-500">
              No timeline events recorded yet.
            </p>
          ) : (
            <ol className="relative ml-3 space-y-6 border-l border-slate-200 pl-6">
              {milestones.map((evt) => (
                <li key={evt.id} className="relative">
                  <span className="absolute -left-[1.95rem] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-indigo-600 ring-4 ring-white" />
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm font-semibold text-slate-900">
                      {evt.title}
                    </p>
                    <time className="text-xs text-slate-500">
                      {formatDateTime(evt.timestamp)}
                    </time>
                  </div>
                  {evt.description && (
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {evt.description}
                    </p>
                  )}
                  {evt.statusTag && (
                    <div className="mt-1.5">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                        {evt.statusTag}
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          );
        })()}
      </section>
    </div>
  );
}
