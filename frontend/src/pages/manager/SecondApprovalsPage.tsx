import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { applicationsApi, decisionsApi, isApiError } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import {
  ApplicationStatusBadge,
  RiskCategoryBadge,
} from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  StaffApplicationDetail,
  StaffApplicationListItem,
} from '../../types/api';
import { formatCurrency, formatDateTime } from '../../utils/format';

const PAGE_SIZE = 10;

interface HydratedSecondApproval {
  summary: StaffApplicationListItem;
  detail: StaffApplicationDetail | null;
}

export function SecondApprovalsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [entries, setEntries] = useState<HydratedSecondApproval[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState<
    'confirm' | 'decline' | null
  >(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await applicationsApi.list<StaffApplicationListItem>({
        status: 'PENDING_SECOND_APPROVAL',
        page,
        page_size: PAGE_SIZE,
      });

      const detailResults = await Promise.allSettled(
        res.items.map((item) =>
          applicationsApi.get<StaffApplicationDetail>(item.application_id)
        )
      );

      const hydrated: HydratedSecondApproval[] = res.items.map((item, idx) => {
        const result = detailResults[idx];
        return {
          summary: item,
          detail: result?.status === 'fulfilled' ? result.value : null,
        };
      });

      setEntries(hydrated);
      setTotal(res.total);
    } catch (err) {
      setError(
        isApiError(err)
          ? err.message
          : 'Failed to load pending second approvals.'
      );
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleAction = async (applicationId: string, confirm: boolean) => {
    const note = (reviewNotes[applicationId] ?? '').trim();
    setCardErrors((prev) => {
      const next = { ...prev };
      delete next[applicationId];
      return next;
    });

    if (!confirm && !note) {
      setCardErrors((prev) => ({
        ...prev,
        [applicationId]:
          'A written review note is required when declining an override.',
      }));
      return;
    }

    setSubmittingId(applicationId);
    setSubmittingAction(confirm ? 'confirm' : 'decline');
    try {
      const res = await decisionsApi.secondApproval(applicationId, {
        confirm,
        review_note: note || null,
      });
      showToast({
        type: confirm ? 'success' : 'info',
        title: confirm ? 'Override confirmed' : 'Override declined',
        message: confirm
          ? `Final decision recorded (${res.application.status_label}).`
          : `Case returned to ${res.application.status_label}.`,
      });
      setReviewNotes((prev) => {
        const next = { ...prev };
        delete next[applicationId];
        return next;
      });
      await loadQueue();
    } catch (err) {
      const message = isApiError(err)
        ? err.message
        : 'Unable to process second approval.';
      setCardErrors((prev) => ({
        ...prev,
        [applicationId]: message,
      }));
      showToast({
        type: 'error',
        title:
          isApiError(err) && err.error_code === 'SAME_MANAGER'
            ? 'Four-eyes rule violation'
            : 'Second approval failed',
        message,
      });
    } finally {
      setSubmittingId(null);
      setSubmittingAction(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Second Approvals (Four-Eyes)
            </h1>
            <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-800">
              {total} pending
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Override approvals exceeding the dual-approval threshold require
            confirmation by a second, different Bank Manager.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadQueue()}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load second approvals"
          message={error}
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading pending second approvals…" />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="h-7 w-7" />}
          title="No pending second approvals"
          description="All override decisions have been confirmed or declined."
          action={
            <Link
              to="/analyst"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Go to Case Queue
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {entries.map(({ summary, detail }) => {
            const pending = detail?.pending_second_approval ?? null;
            const isSameManager =
              Boolean(pending?.proposed_by?.user_id) &&
              pending?.proposed_by?.user_id === user?.user_id;
            const isBusy = submittingId === summary.application_id;
            const cardError = cardErrors[summary.application_id];

            return (
              <article
                key={summary.application_id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <ApplicationStatusBadge
                        status={summary.application_status}
                        label={summary.status_label}
                      />
                      <RiskCategoryBadge
                        category={summary.risk_category}
                        assessmentStatus={summary.assessment_status}
                      />
                      <span className="font-mono text-xs text-slate-500">
                        {summary.customer_reference}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900">
                      {summary.customer_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Requested:{' '}
                      <strong className="text-slate-700">
                        {formatCurrency(summary.requested_credit_limit)}
                      </strong>
                      {pending && (
                        <>
                          {' · '}Proposed {formatDateTime(pending.created_at)}
                        </>
                      )}
                    </p>
                  </div>

                  <Link
                    to={`/analyst/cases/${summary.application_id}`}
                    className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <span>Inspect Full Case</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {pending && (
                  <div className="mt-4 rounded-xl border border-purple-200 bg-purple-50/60 p-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <p className="text-xs font-medium text-purple-700">
                          Proposed Outcome
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {pending.proposed_outcome}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-purple-700">
                          Proposed Credit Limit
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">
                          {formatCurrency(pending.proposed_credit_limit)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-purple-700">
                          Proposed By
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900">
                          {pending.proposed_by?.full_name ?? 'Manager'}
                        </p>
                        {pending.proposed_by?.email && (
                          <p className="font-mono text-xs text-slate-500">
                            {pending.proposed_by.email}
                          </p>
                        )}
                      </div>
                    </div>

                    {pending.decision_reason && (
                      <div className="mt-3 rounded-lg bg-white/90 p-3 text-xs">
                        <p className="font-semibold uppercase tracking-wider text-slate-500">
                          Internal Override Reason
                        </p>
                        <p className="mt-1 text-slate-800">
                          {pending.decision_reason}
                        </p>
                      </div>
                    )}

                    <div className="mt-2 rounded-lg bg-white/90 p-3 text-xs">
                      <p className="font-semibold uppercase tracking-wider text-slate-500">
                        Customer Explanation
                      </p>
                      <p className="mt-1 text-slate-800">
                        {pending.customer_explanation}
                      </p>
                    </div>
                  </div>
                )}

                {cardError && (
                  <div className="mt-4">
                    <AlertBanner variant="error" message={cardError} />
                  </div>
                )}

                {isSameManager ? (
                  <div className="mt-4">
                    <AlertBanner
                      variant="info"
                      message="You proposed this override. Under the four-eyes rule, a different Bank Manager must confirm or decline it."
                    />
                  </div>
                ) : (
                  <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div>
                      <label
                        htmlFor={`note-${summary.application_id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Second Manager Review Note (required if declining)
                      </label>
                      <textarea
                        id={`note-${summary.application_id}`}
                        rows={2}
                        disabled={isBusy}
                        value={reviewNotes[summary.application_id] ?? ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({
                            ...prev,
                            [summary.application_id]: e.target.value,
                          }))
                        }
                        placeholder="Optional confirmation note, or mandatory reason when declining this override…"
                        className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleAction(summary.application_id, false)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        {isBusy && submittingAction === 'decline' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        <span>Decline Override</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleAction(summary.application_id, true)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {isBusy && submittingAction === 'confirm' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>Confirm Approval</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
              <span>
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
