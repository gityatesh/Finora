import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Gavel,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { decisionsApi, isApiError, reviewsApi } from '../../api/client';
import { AlertBanner } from '../Feedback';
import { useToast } from '../../context/ToastContext';
import type {
  AnalystRecommendation,
  ApiFieldError,
  DecisionOutcome,
  StaffApplicationDetail,
  User,
} from '../../types/api';
import { detectOverrideReasons } from '../../utils/decisionRules';
import { formatCurrency, formatDateTime } from '../../utils/format';

interface DecisionWorkbenchPanelProps {
  application: StaffApplicationDetail;
  currentUser: User;
  onUpdated: (updated: StaffApplicationDetail) => void;
}

function getDefaultApprovedLimit(app: StaffApplicationDetail): string {
  const requested = app.requested_credit_limit;
  const recommended =
    app.latest_assessment?.assessment_status === 'COMPLETED'
      ? app.latest_assessment.recommended_credit_limit
      : null;

  if (requested !== null && recommended !== null) {
    return String(Math.min(requested, recommended));
  }
  if (recommended !== null) return String(recommended);
  if (requested !== null) return String(requested);
  return '';
}

export function DecisionWorkbenchPanel({
  application,
  currentUser,
  onUpdated,
}: DecisionWorkbenchPanelProps) {
  const { showToast } = useToast();
  const {
    application_id,
    application_status,
    latest_assessment,
    routing,
    permissions,
    assigned_analyst,
    pending_second_approval,
    requested_credit_limit,
  } = application;

  const isAnalyst = currentUser.role === 'ANALYST';
  const isManager = currentUser.role === 'MANAGER';

  // Decision / Recommend shared state
  const [outcome, setOutcome] = useState<DecisionOutcome>(() =>
    latest_assessment?.assessment_status === 'COMPLETED' &&
    latest_assessment.recommendation === 'DECLINE'
      ? 'REJECTED'
      : 'APPROVED'
  );
  const [approvedLimit, setApprovedLimit] = useState<string>(() =>
    getDefaultApprovedLimit(application)
  );
  const [customerExplanation, setCustomerExplanation] = useState('');
  const [decisionReason, setDecisionReason] = useState('');

  // Analyst recommendation controls
  const [manualRecommendMode, setManualRecommendMode] = useState(false);
  const [recommendNote, setRecommendNote] = useState('');
  const [serverForcedRecommend, setServerForcedRecommend] = useState(false);
  const [serverOverrideRequired, setServerOverrideRequired] = useState(false);
  const [justProposedSecondApproval, setJustProposedSecondApproval] =
    useState(false);
  const [serverOverrideReasons, setServerOverrideReasons] = useState<
    ApiFieldError[]
  >([]);

  // Second approval controls
  const [secondReviewNote, setSecondReviewNote] = useState('');
  const [secondSubmitting, setSecondSubmitting] = useState<
    'confirm' | 'decline' | null
  >(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formErrorCode, setFormErrorCode] = useState<string | undefined>(
    undefined
  );

  // Sync defaults when switching between cases or after reassessment
  useEffect(() => {
    setApprovedLimit(getDefaultApprovedLimit(application));
    setOutcome(
      application.latest_assessment?.assessment_status === 'COMPLETED' &&
        application.latest_assessment.recommendation === 'DECLINE'
        ? 'REJECTED'
        : 'APPROVED'
    );
    setServerForcedRecommend(false);
    setServerOverrideRequired(false);
    setServerOverrideReasons([]);
    setFormError(null);
    setFormErrorCode(undefined);
  }, [
    application_id,
    application_status,
    latest_assessment?.assessment_id,
    latest_assessment?.assessment_status,
    latest_assessment?.recommendation,
    latest_assessment?.recommended_credit_limit,
    requested_credit_limit,
  ]);

  const parsedLimit = useMemo(() => {
    if (outcome !== 'APPROVED') return null;
    if (approvedLimit.trim() === '') return null;
    const n = Number(approvedLimit);
    return Number.isNaN(n) ? null : n;
  }, [approvedLimit, outcome]);

  const overrideReasons = useMemo(
    () =>
      detectOverrideReasons(outcome, parsedLimit, latest_assessment, routing),
    [latest_assessment, outcome, parsedLimit, routing]
  );

  const isOverride = overrideReasons.length > 0;
  const effectiveIsOverride = isOverride || serverOverrideRequired;
  const caseBlockedForAnalyst =
    isAnalyst && (!routing.analyst_can_decide || !permissions.can_decide);
  const mustRecommend =
    isAnalyst &&
    (caseBlockedForAnalyst || isOverride || serverForcedRecommend);
  const showRecommendForm = isAnalyst && (mustRecommend || manualRecommendMode);

  const assignedToOtherAnalyst =
    isAnalyst &&
    assigned_analyst !== null &&
    assigned_analyst.user_id !== currentUser.user_id;

  const needsDualApproval =
    isManager &&
    isOverride &&
    outcome === 'APPROVED' &&
    parsedLimit !== null &&
    parsedLimit > routing.dual_approval_override_limit;

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormErrorCode(undefined);

    const trimmedExplanation = customerExplanation.trim();
    if (trimmedExplanation.length < 5 || trimmedExplanation.length > 2000) {
      setFormError(
        'Customer explanation must be between 5 and 2,000 characters.'
      );
      return;
    }

    const trimmedReason = decisionReason.trim();
    if (effectiveIsOverride && !trimmedReason) {
      setFormError(
        'This decision overrides the AI recommendation or policy rules. A written internal reason is mandatory.'
      );
      return;
    }

    let finalApprovedLimit: number | undefined;
    if (outcome === 'APPROVED') {
      if (parsedLimit === null || parsedLimit <= 0) {
        setFormError('Approved credit limit must be greater than 0.');
        return;
      }
      if (
        requested_credit_limit !== null &&
        parsedLimit > requested_credit_limit
      ) {
        setFormError(
          `Approved credit limit cannot exceed the requested limit (${formatCurrency(
            requested_credit_limit
          )}).`
        );
        return;
      }
      finalApprovedLimit = parsedLimit;
    }

    setSubmitting(true);
    try {
      const res = await decisionsApi.decide(application_id, {
        outcome,
        ...(outcome === 'APPROVED'
          ? { approved_credit_limit: finalApprovedLimit }
          : {}),
        decision_reason: trimmedReason || null,
        customer_explanation: trimmedExplanation,
      });

      if (res.result === 'PENDING_SECOND_APPROVAL') {
        setJustProposedSecondApproval(true);
        showToast({
          type: 'info',
          title: 'Second manager approval required',
          message:
            'Override exceeds dual-approval limit and is now awaiting confirmation by a second Bank Manager.',
        });
      } else {
        setJustProposedSecondApproval(false);
        showToast({
          type: 'success',
          title:
            res.result === 'APPROVED'
              ? 'Application approved'
              : 'Application declined',
          message: `Decision recorded (${res.application.status_label}).`,
        });
      }

      setCustomerExplanation('');
      setDecisionReason('');
      setServerOverrideRequired(false);
      onUpdated(res.application);
    } catch (err) {
      if (isApiError(err)) {
        if (
          err.error_code === 'OVERRIDE_REQUIRES_MANAGER' ||
          err.error_code === 'ANALYST_NOT_AUTHORISED'
        ) {
          setServerForcedRecommend(true);
          setServerOverrideReasons(err.details);
          if (!recommendNote.trim()) {
            const detailSummary = err.details
              .map((d) => d.message)
              .filter(Boolean)
              .join('; ');
            setRecommendNote(
              detailSummary
                ? `Escalating to manager: ${detailSummary}`
                : 'Escalating case to Bank Manager for review.'
            );
          }
          setFormError(err.message);
          setFormErrorCode(err.error_code);
        } else if (err.error_code === 'OVERRIDE_REASON_REQUIRED') {
          setServerOverrideRequired(true);
          setServerOverrideReasons(err.details);
          setFormError(err.message);
          setFormErrorCode(err.error_code);
        } else {
          setFormError(err.message);
          setFormErrorCode(err.error_code);
        }
      } else {
        setFormError('Failed to record decision.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormErrorCode(undefined);

    const trimmedNote = recommendNote.trim();
    if (trimmedNote.length < 3 || trimmedNote.length > 2000) {
      setFormError(
        'Recommendation note must be between 3 and 2,000 characters.'
      );
      return;
    }

    const recommendation: AnalystRecommendation =
      outcome === 'APPROVED' ? 'APPROVE' : 'REJECT';

    setSubmitting(true);
    try {
      const updated = await reviewsApi.recommend(application_id, {
        recommendation,
        note: trimmedNote,
      });
      setRecommendNote('');
      setManualRecommendMode(false);
      setServerForcedRecommend(false);
      setServerOverrideReasons([]);
      showToast({
        type: 'success',
        title: 'Recommendation sent to Manager',
        message: `Your ${recommendation} recommendation has been logged for Bank Manager review.`,
      });
      onUpdated(updated);
    } catch (err) {
      setFormError(
        isApiError(err) ? err.message : 'Failed to submit recommendation.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSecondApproval = async (confirm: boolean) => {
    setFormError(null);
    setFormErrorCode(undefined);

    const trimmedNote = secondReviewNote.trim();
    if (!confirm && !trimmedNote) {
      setFormError('Please provide a review note explaining why you are declining this override.');
      return;
    }

    setSecondSubmitting(confirm ? 'confirm' : 'decline');
    try {
      const res = await decisionsApi.secondApproval(application_id, {
        confirm,
        review_note: trimmedNote || null,
      });
      setSecondReviewNote('');
      showToast({
        type: confirm ? 'success' : 'info',
        title: confirm ? 'Override confirmed' : 'Override declined',
        message: confirm
          ? `Final decision recorded (${res.application.status_label}).`
          : 'The case has been returned for review.',
      });
      onUpdated(res.application);
    } catch (err) {
      setFormError(
        isApiError(err)
          ? err.message
          : 'Failed to submit second-approval decision.'
      );
    } finally {
      setSecondSubmitting(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Gavel className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {showRecommendForm
                ? 'Recommend to a Manager'
                : 'Credit Decision Workbench'}
            </h2>
            <p className="text-xs text-slate-500">
              {isManager
                ? 'Managers can issue standard or override decisions and resolve appeals.'
                : 'Analysts can decide eligible low/medium-risk cases or recommend overrides to a Manager.'}
            </p>
          </div>
        </div>
      </div>

      {/* Non-reviewable statuses */}
      {application_status === 'SUBMITTED' && (
        <div className="mt-4">
          <AlertBanner
            variant="info"
            title="Case not yet claimed"
            message="Claim this application first to move it to Under Review before recording notes, requesting info, or making a decision."
          />
        </div>
      )}

      {application_status === 'NEEDS_INFORMATION' && (
        <div className="mt-4">
          <AlertBanner
            variant="warning"
            title="Awaiting customer response"
            message="More information has been requested from the customer. Decisions are paused until they reply."
          />
        </div>
      )}

      {(application_status === 'APPROVED' ||
        application_status === 'REJECTED' ||
        application_status === 'WITHDRAWN') && (
        <div className="mt-4">
          <AlertBanner
            variant={
              application_status === 'APPROVED'
                ? 'success'
                : application_status === 'REJECTED'
                  ? 'error'
                  : 'info'
            }
            title={`Case ${application.status_label}`}
            message="This application is in a closed state. Review the Decision History below for full details."
          />
        </div>
      )}

      {/* Pending Second Approval (Maker-Checker) */}
      {application_status === 'PENDING_SECOND_APPROVAL' &&
        pending_second_approval && (
          <div className="mt-4 space-y-4">
            {justProposedSecondApproval && (
              <AlertBanner
                variant="success"
                title="Override Proposed — Pending Second Manager Approval"
                message="Your override approval exceeds the dual-approval threshold and was NOT finalized. Under the four-eyes rule, a second, different Bank Manager must confirm it before the decision is issued."
              />
            )}
            <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Awaiting Second Manager Approval (Four-Eyes)
                </span>
                <span className="text-xs text-purple-700">
                  Proposed {formatDateTime(pending_second_approval.created_at)}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-purple-700">
                    Proposed By
                  </p>
                  <p className="font-semibold text-slate-900">
                    {pending_second_approval.proposed_by?.full_name ?? 'Manager'}
                  </p>
                  {pending_second_approval.proposed_by?.email && (
                    <p className="font-mono text-xs text-slate-500">
                      {pending_second_approval.proposed_by.email}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs font-medium text-purple-700">
                    Proposed Outcome &amp; Limit
                  </p>
                  <p className="font-semibold text-slate-900">
                    {pending_second_approval.proposed_outcome} ·{' '}
                    {formatCurrency(
                      pending_second_approval.proposed_credit_limit
                    )}
                  </p>
                </div>
              </div>

              {pending_second_approval.decision_reason && (
                <div className="mt-3 rounded-lg bg-white/80 p-3 text-xs">
                  <p className="font-semibold uppercase tracking-wider text-slate-500">
                    Internal Override Reason
                  </p>
                  <p className="mt-1 text-slate-800">
                    {pending_second_approval.decision_reason}
                  </p>
                </div>
              )}

              <div className="mt-2 rounded-lg bg-white/80 p-3 text-xs">
                <p className="font-semibold uppercase tracking-wider text-slate-500">
                  Customer Explanation
                </p>
                <p className="mt-1 text-slate-800">
                  {pending_second_approval.customer_explanation}
                </p>
              </div>
            </div>

            {formError && (
              <AlertBanner
                variant="error"
                message={formError}
                onDismiss={() => setFormError(null)}
              />
            )}

            {permissions.can_confirm_second_approval ? (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <label
                  htmlFor="second-review-note"
                  className="block text-sm font-medium text-slate-700"
                >
                  Second Manager Review Note (required if declining)
                </label>
                <textarea
                  id="second-review-note"
                  rows={2}
                  disabled={secondSubmitting !== null}
                  value={secondReviewNote}
                  onChange={(e) => setSecondReviewNote(e.target.value)}
                  placeholder="Optional confirmation note, or mandatory reason for declining…"
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={secondSubmitting !== null}
                    onClick={() => void handleSecondApproval(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                  >
                    {secondSubmitting === 'decline' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    <span>Decline Override</span>
                  </button>
                  <button
                    type="button"
                    disabled={secondSubmitting !== null}
                    onClick={() => void handleSecondApproval(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {secondSubmitting === 'confirm' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Confirm &amp; Finalise</span>
                  </button>
                </div>
              </div>
            ) : (
              <AlertBanner
                variant="info"
                message={
                  isManager
                    ? 'You proposed this override. Under the four-eyes rule, a different Bank Manager must confirm or decline it.'
                    : 'This override approval is awaiting confirmation by a second Bank Manager.'
                }
              />
            )}
          </div>
        )}

      {/* Active Review States: UNDER_REVIEW or UNDER_APPEAL */}
      {(application_status === 'UNDER_REVIEW' ||
        application_status === 'UNDER_APPEAL') && (
        <div className="mt-4 space-y-4">
          {assignedToOtherAnalyst ? (
            <AlertBanner
              variant="warning"
              title="Assigned to another analyst"
              message={`This case is currently assigned to ${assigned_analyst?.full_name}. Only the assigned analyst or a Bank Manager can record a decision or recommendation.`}
            />
          ) : isAnalyst && application_status === 'UNDER_APPEAL' ? (
            <AlertBanner
              variant="info"
              title="Appeals require a Bank Manager"
              message="Applications under appeal can only be decided by a Bank Manager. You may still add internal review notes or request a reassessment."
            />
          ) : (
            <>
              {/* Policy / Override Alerts */}
              {isAnalyst && mustRecommend && (
                <AlertBanner
                  variant="warning"
                  title="Manager approval required — Recommend to a Manager"
                  message={
                    caseBlockedForAnalyst
                      ? 'Active credit policy rules prevent a Credit Analyst from finalizing this case directly. Submit a recommendation to a Bank Manager instead.'
                      : 'The selected decision terms constitute a policy/AI override, which requires Bank Manager authorization.'
                  }
                  details={[
                    ...routing.analyst_blockers.map((msg) => ({
                      field: 'Policy rule',
                      message: msg,
                    })),
                    ...overrideReasons.map((msg) => ({
                      field: 'Override',
                      message: msg,
                    })),
                    ...serverOverrideReasons,
                  ]}
                />
              )}

              {isManager && effectiveIsOverride && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-900 ring-1 ring-inset ring-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                      Override Decision
                    </span>
                  </div>
                  <AlertBanner
                    variant="warning"
                    title="Override Decision Detected"
                    message="Proceeding with these terms overrides the AI recommendation or active policy rules. A written internal reason is mandatory."
                    details={[
                      ...overrideReasons.map((msg) => ({
                        field: 'Trigger',
                        message: msg,
                      })),
                      ...serverOverrideReasons,
                    ]}
                  />
                </div>
              )}

              {needsDualApproval && (
                <div className="flex items-start gap-2.5 rounded-xl border border-purple-200 bg-purple-50 p-3.5 text-xs text-purple-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" />
                  <div>
                    <p className="font-semibold">
                      Dual-Approval Triggered (Four-Eyes Check)
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      This override approval exceeds{' '}
                      {formatCurrency(routing.dual_approval_override_limit)}.
                      Submitting it will move the case to{' '}
                      <strong>Pending Second Approval</strong> for confirmation
                      by another Bank Manager.
                    </p>
                  </div>
                </div>
              )}

              {formError && (
                <AlertBanner
                  variant="error"
                  errorCode={formErrorCode}
                  message={formError}
                  onDismiss={() => {
                    setFormError(null);
                    setFormErrorCode(undefined);
                  }}
                />
              )}

              {/* Outcome Selector (shared across Decide & Recommend) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-700">
                    {showRecommendForm
                      ? 'Recommended Action'
                      : 'Decision Outcome'}
                  </span>
                  {isAnalyst && !mustRecommend && (
                    <button
                      type="button"
                      onClick={() => setManualRecommendMode((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      <span>
                        {manualRecommendMode
                          ? 'Switch back to Direct Decision'
                          : 'Recommend to a Manager instead'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="mt-2 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setOutcome('APPROVED');
                      setServerForcedRecommend(false);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                      outcome === 'APPROVED'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{showRecommendForm ? 'Approve' : 'Approve'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setOutcome('REJECTED');
                      setServerForcedRecommend(false);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                      outcome === 'REJECTED'
                        ? 'border-rose-600 bg-rose-50 text-rose-800 ring-1 ring-rose-600'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <XCircle className="h-4 w-4" />
                    <span>{showRecommendForm ? 'Reject' : 'Decline'}</span>
                  </button>
                </div>
              </div>

              {/* Approved limit input (shown when outcome === APPROVED and user can inspect/edit terms) */}
              {outcome === 'APPROVED' &&
                (!showRecommendForm || !caseBlockedForAnalyst) && (
                  <div>
                    <label
                      htmlFor="approved_credit_limit"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Approved Credit Limit (USD)
                    </label>
                    <div className="relative mt-1.5">
                      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-medium text-slate-400">
                        $
                      </span>
                      <input
                        id="approved_credit_limit"
                        type="number"
                        min="1"
                        step="any"
                        disabled={submitting}
                        value={approvedLimit}
                        onChange={(e) => {
                          setApprovedLimit(e.target.value);
                          setServerForcedRecommend(false);
                        }}
                        className="block w-full rounded-xl border border-slate-300 py-2.5 pl-8 pr-4 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Requested: {formatCurrency(requested_credit_limit)}
                      {latest_assessment?.assessment_status === 'COMPLETED' &&
                        latest_assessment.recommended_credit_limit !== null && (
                          <>
                            {' · '}AI Recommended:{' '}
                            {formatCurrency(
                              latest_assessment.recommended_credit_limit
                            )}
                          </>
                        )}
                    </p>
                  </div>
                )}

              {showRecommendForm ? (
                /* Recommend to a Manager Form */
                <form onSubmit={handleSubmitRecommend} className="space-y-4">
                  <div>
                    <label
                      htmlFor="recommend-note"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Recommendation Note for Bank Manager (internal, 3–2,000
                      chars)
                    </label>
                    <textarea
                      id="recommend-note"
                      rows={4}
                      required
                      disabled={submitting}
                      value={recommendNote}
                      onChange={(e) => setRecommendNote(e.target.value)}
                      placeholder="Summarize your assessment findings and why you recommend approving or rejecting this case…"
                      className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-700 disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <AlertTriangle className="h-4 w-4" />
                      )}
                      <span>
                        {submitting
                          ? 'Sending Recommendation…'
                          : 'Recommend to a Manager'}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                /* Direct Decision Form */
                <form onSubmit={handleSubmitDecision} className="space-y-4">
                  <div>
                    <label
                      htmlFor="customer_explanation"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Customer Explanation{' '}
                      <span className="font-normal text-sky-700">
                        (Visible to Customer)
                      </span>
                    </label>
                    <textarea
                      id="customer_explanation"
                      rows={3}
                      required
                      disabled={submitting}
                      value={customerExplanation}
                      onChange={(e) => setCustomerExplanation(e.target.value)}
                      placeholder="Provide a clear, polite explanation that will be shown to the customer…"
                      className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="decision_reason"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Internal Decision Reason{' '}
                      <span className="font-normal text-slate-500">
                        (Staff Only —{' '}
                        {effectiveIsOverride
                          ? 'Mandatory for Override'
                          : 'Optional'}
                        )
                      </span>
                    </label>
                    <textarea
                      id="decision_reason"
                      rows={2}
                      required={effectiveIsOverride}
                      disabled={submitting}
                      value={decisionReason}
                      onChange={(e) => setDecisionReason(e.target.value)}
                      placeholder={
                        effectiveIsOverride
                          ? 'Explain why you are overriding the AI recommendation or policy rules…'
                          : 'Optional internal underwriting rationale…'
                      }
                      className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      <span>Recorded atomically in audit ledger</span>
                    </span>

                    <button
                      type="submit"
                      disabled={submitting}
                      className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60 ${
                        outcome === 'APPROVED'
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Gavel className="h-4 w-4" />
                      )}
                      <span>
                        {submitting
                          ? 'Recording Decision…'
                          : needsDualApproval
                            ? 'Propose Override Approval'
                            : outcome === 'APPROVED'
                              ? 'Approve Application'
                              : 'Decline Application'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
