import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  FileSpreadsheet,
  Gavel,
  Hand,
  HelpCircle,
  History,
  Loader2,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  Scale,
  ShieldCheck,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  adminApi,
  applicationsApi,
  isApiError,
  reviewsApi,
} from '../../api/client';
import { AlertBanner, LoadingSpinner } from '../../components/Feedback';
import { DecisionWorkbenchPanel } from '../../components/staff/DecisionWorkbenchPanel';
import { RequestInfoModal } from '../../components/staff/RequestInfoModal';
import {
  AppealStatusBadge,
  ApplicationStatusBadge,
  BureauBandBadge,
  RecommendationBadge,
  RiskCategoryBadge,
} from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  AuditEvent,
  StaffApplicationDetail,
  User,
} from '../../types/api';
import {
  formatCreditHistory,
  formatCurrency,
  formatDateTime,
  formatEmploymentStatus,
  formatPercent,
} from '../../utils/format';

export function StaffCaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [application, setApplication] =
    useState<StaffApplicationDetail | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditRestricted, setAuditRestricted] = useState(false);
  const [auditRestrictionMessage, setAuditRestrictionMessage] = useState<
    string | null
  >(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Header actions
  const [claiming, setClaiming] = useState(false);
  const [reassessing, setReassessing] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);

  // Manager analyst assignment
  const [analysts, setAnalysts] = useState<User[]>([]);
  const [selectedAnalystId, setSelectedAnalystId] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Internal review note form
  const [noteText, setNoteText] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  // Assessment history toggle
  const [showAssessmentHistory, setShowAssessmentHistory] = useState(false);

  const fetchAudit = useCallback(async (applicationId: string) => {
    try {
      const events = await applicationsApi.getAudit(applicationId);
      setAuditEvents(events);
      setAuditRestricted(false);
      setAuditRestrictionMessage(null);
    } catch (err) {
      if (isApiError(err) && err.status === 403) {
        setAuditEvents([]);
        setAuditRestricted(true);
        setAuditRestrictionMessage(err.message);
      }
    }
  }, []);

  const loadCase = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [appResult, auditResult] = await Promise.allSettled([
        applicationsApi.get<StaffApplicationDetail>(id),
        applicationsApi.getAudit(id),
      ]);

      if (appResult.status === 'rejected') {
        const err = appResult.reason;
        setError(
          isApiError(err)
            ? err.message
            : 'Unable to load application details.'
        );
        return;
      }

      const appData = appResult.value;
      setApplication(appData);
      setSelectedAnalystId(appData.assigned_analyst?.user_id ?? '');

      if (auditResult.status === 'fulfilled') {
        setAuditEvents(auditResult.value);
        setAuditRestricted(false);
        setAuditRestrictionMessage(null);
      } else {
        const auditErr = auditResult.reason;
        if (isApiError(auditErr) && auditErr.status === 403) {
          setAuditEvents([]);
          setAuditRestricted(true);
          setAuditRestrictionMessage(auditErr.message);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadCase();
  }, [loadCase]);

  useEffect(() => {
    if (user?.role !== 'MANAGER') return;
    let active = true;
    adminApi
      .listAnalysts()
      .then((list) => {
        if (active) setAnalysts(list);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, [user?.role]);

  const handleUpdated = useCallback(
    (updated: StaffApplicationDetail) => {
      setApplication(updated);
      setSelectedAnalystId(updated.assigned_analyst?.user_id ?? '');
      if (id) {
        void fetchAudit(id);
      }
    },
    [fetchAudit, id]
  );

  const handleClaim = async () => {
    if (!id) return;
    setClaiming(true);
    try {
      const updated = await reviewsApi.claim(id);
      handleUpdated(updated);
      showToast({
        type: 'success',
        title: 'Case claimed',
        message: 'Case is now Under Review.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Claim failed',
        message: isApiError(err) ? err.message : 'Unable to claim case.',
      });
    } finally {
      setClaiming(false);
    }
  };

  const handleReassess = async () => {
    if (!id) return;
    setReassessing(true);
    try {
      const updated = await reviewsApi.reassess(id);
      handleUpdated(updated);
      const aiOk = updated.latest_assessment?.assessment_status === 'COMPLETED';
      const bureauOk =
        updated.latest_bureau_report?.report_status === 'COMPLETED';
      showToast({
        type: aiOk && bureauOk ? 'success' : 'warning',
        title: 'Reassessment completed',
        message:
          aiOk && bureauOk
            ? 'Fresh synthetic bureau report and LimitForge AI assessment stored.'
            : 'Reassessment ran with one or more service errors. Inspect the cards below.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Reassessment failed',
        message: isApiError(err) ? err.message : 'Unable to run reassessment.',
      });
    } finally {
      setReassessing(false);
    }
  };

  const handleAssignAnalyst = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !selectedAnalystId) return;
    setAssigning(true);
    try {
      const updated = await reviewsApi.assign(id, {
        analyst_user_id: selectedAnalystId,
      });
      handleUpdated(updated);
      showToast({
        type: 'success',
        title: 'Analyst assigned',
        message: updated.assigned_analyst
          ? `Case assigned to ${updated.assigned_analyst.full_name}.`
          : 'Assignment updated.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Assignment failed',
        message: isApiError(err) ? err.message : 'Could not assign analyst.',
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setNoteError(null);

    const trimmed = noteText.trim();
    if (trimmed.length < 1 || trimmed.length > 4000) {
      setNoteError('Note must be between 1 and 4,000 characters.');
      return;
    }

    setAddingNote(true);
    try {
      const updated = await reviewsApi.addNote(id, { note_text: trimmed });
      setNoteText('');
      handleUpdated(updated);
      showToast({
        type: 'success',
        title: 'Internal note added',
        message: 'Saved to staff-only review notes.',
      });
    } catch (err) {
      setNoteError(
        isApiError(err) ? err.message : 'Failed to save review note.'
      );
    } finally {
      setAddingNote(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading case workbench…" />;
  }

  if (error || !application || !user) {
    return (
      <div className="space-y-4">
        <Link
          to="/analyst"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Case Queue</span>
        </Link>
        <AlertBanner
          variant="error"
          title="Could not load case"
          message={error ?? 'Application not found.'}
          action={
            <button
              type="button"
              onClick={() => void loadCase()}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Retry
            </button>
          }
        />
      </div>
    );
  }

  const {
    customer,
    assigned_analyst,
    latest_assessment,
    assessments,
    latest_bureau_report,
    routing,
    review_notes,
    assignments,
    decisions,
    appeal,
    permissions,
  } = application;

  const assessmentCompleted =
    latest_assessment?.assessment_status === 'COMPLETED';
  const bureauCompleted =
    latest_bureau_report?.report_status === 'COMPLETED';
  const riskScore = assessmentCompleted ? latest_assessment.risk_score : null;
  const riskPct =
    riskScore !== null ? Math.min(100, Math.max(0, riskScore * 100)) : 0;

  const bureauScore = bureauCompleted
    ? latest_bureau_report.bureau_score
    : null;
  const bureauPct =
    bureauScore !== null
      ? Math.min(100, Math.max(0, ((bureauScore - 300) / 600) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/analyst"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Case Queue</span>
        </Link>

        <button
          type="button"
          onClick={() => void loadCase()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh Case</span>
        </button>
      </div>

      {/* Case Header Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <ApplicationStatusBadge
                status={application.application_status}
                label={application.status_label}
              />
              <RiskCategoryBadge
                category={latest_assessment?.risk_category}
                assessmentStatus={latest_assessment?.assessment_status}
              />
              <span className="font-mono text-xs text-slate-400">
                ID: {application.application_id}
              </span>
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {customer.full_name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="font-mono">{customer.email}</span>
                <span>·</span>
                <span>
                  Ref:{' '}
                  <strong className="font-mono text-slate-800">
                    {customer.customer_reference}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Submitted {formatDateTime(application.submission_date)}
                </span>
                {application.updated_at && (
                  <>
                    <span>·</span>
                    <span>Updated {formatDateTime(application.updated_at)}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="font-medium text-slate-500">
                Assigned Analyst:
              </span>
              {assigned_analyst ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>{assigned_analyst.full_name}</span>
                  <span className="font-mono font-normal text-indigo-600">
                    ({assigned_analyst.email})
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                  Unassigned
                </span>
              )}
            </div>
          </div>

          {/* Primary Case Actions */}
          <div className="flex flex-col items-stretch gap-3 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              {permissions.can_claim && (
                <button
                  type="button"
                  disabled={claiming}
                  onClick={() => void handleClaim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                >
                  {claiming ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Hand className="h-4 w-4" />
                  )}
                  <span>{claiming ? 'Claiming…' : 'Claim Case'}</span>
                </button>
              )}

              {permissions.can_request_info && (
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <HelpCircle className="h-4 w-4" />
                  <span>Request More Info</span>
                </button>
              )}

              {permissions.can_reassess && (
                <button
                  type="button"
                  disabled={reassessing}
                  onClick={() => void handleReassess()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                >
                  {reassessing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  <span>{reassessing ? 'Reassessing…' : 'Reassess'}</span>
                </button>
              )}
            </div>

            {permissions.can_assign && analysts.length > 0 && (
              <form
                onSubmit={handleAssignAnalyst}
                className="flex flex-wrap items-center gap-2"
              >
                <select
                  aria-label="Assign credit analyst"
                  value={selectedAnalystId}
                  disabled={assigning}
                  onChange={(e) => setSelectedAnalystId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Select analyst to assign…</option>
                  {analysts.map((a) => (
                    <option key={a.user_id} value={a.user_id}>
                      {a.full_name} ({a.email})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={
                    assigning ||
                    !selectedAnalystId ||
                    selectedAnalystId === assigned_analyst?.user_id
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {assigning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {assigned_analyst ? 'Reassign' : 'Assign'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Appeal Banner */}
      {appeal && (
        <section className="rounded-2xl border border-orange-200 bg-orange-50/70 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Customer Appeal
              </h2>
              <AppealStatusBadge status={appeal.appeal_status} />
            </div>
            <span className="text-xs text-slate-600">
              Submitted {formatDateTime(appeal.submitted_at)}
            </span>
          </div>
          <p className="mt-2 rounded-xl bg-white/80 p-3.5 text-sm leading-relaxed text-slate-800">
            {appeal.appeal_reason}
          </p>
        </section>
      )}

      {/* Customer Clarification Response Banner */}
      {application.customer_response_note && (
        <AlertBanner
          variant="info"
          title="Customer Clarification Response"
          message={application.customer_response_note}
        />
      )}

      {/* Routing & Policy Evaluation Banner */}
      {(routing.escalation_required || routing.analyst_blockers.length > 0) && (
        <AlertBanner
          variant="warning"
          title={`Policy Routing Evaluation (Rule v${routing.rule_version_number})`}
          message={
            routing.escalation_required
              ? 'Manager escalation is required under active credit policy rules.'
              : 'This case exceeds analyst approval ceilings and requires a Bank Manager decision.'
          }
          details={(routing.reasons.length > 0
            ? routing.reasons
            : routing.analyst_blockers
          ).map((reason) => ({ field: 'Trigger', message: reason }))}
        />
      )}

      {/* Two-Column Workbench */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Applicant Financials, LimitForge AI, Synthetic Bureau */}
        <div className="space-y-6 xl:col-span-7">
          {/* Applicant Financial Snapshot */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Applicant Financial Snapshot
                  </h2>
                  <p className="text-xs text-slate-500">
                    Submitted credit request and verified profile metrics.
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
                  customer.income_source === 'STATEMENT'
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-slate-100 text-slate-700 ring-slate-200'
                }`}
              >
                {customer.income_source === 'STATEMENT' ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Source: STATEMENT (Bank Statement)</span>
                  </>
                ) : (
                  <span>
                    Source: {customer.income_source ?? 'MANUAL'} (Manual Entry)
                  </span>
                )}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-indigo-50/70 p-3.5">
                <p className="text-xs font-medium text-indigo-700">
                  Requested Limit
                </p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {formatCurrency(application.requested_credit_limit)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-xs font-medium text-slate-500">
                  Annual Income
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {formatCurrency(customer.annual_income)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-xs font-medium text-slate-500">
                  Monthly Expenses
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {formatCurrency(customer.monthly_expenses)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-xs font-medium text-slate-500">
                  Existing Debt
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {formatCurrency(customer.existing_debt)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-xs font-medium text-slate-500">
                  Employment Status
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {formatEmploymentStatus(customer.employment_status)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="text-xs font-medium text-slate-500">
                  Credit History
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {formatCreditHistory(customer.credit_history_months)}
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div
                className={`rounded-xl p-3.5 ${
                  routing.dti_breach
                    ? 'border border-rose-200 bg-rose-50/70'
                    : 'bg-slate-50'
                }`}
              >
                <p className="text-xs font-medium text-slate-500">
                  Debt-to-Income (DTI)
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`text-base font-bold ${
                      routing.dti_breach ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {formatPercent(routing.dti_ratio)}
                  </span>
                  {routing.dti_breach && (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-800">
                      Breach
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
                <p className="text-xs font-medium text-slate-500">
                  Application Purpose
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">
                  {application.application_purpose || 'Not specified'}
                </p>
              </div>
            </div>
          </section>

          {/* LimitForge AI Assessment Panel */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Brain className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-slate-900">
                      LimitForge AI Assessment
                    </h2>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                      {latest_assessment?.label ??
                        'Advisory Model Recommendation'}
                    </span>
                  </div>
                  {latest_assessment && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      Model: <span className="font-mono">{latest_assessment.model_name}</span>{' '}
                      v{latest_assessment.model_version}
                      {latest_assessment.rule_version_number !== null &&
                        ` · Policy Rule v${latest_assessment.rule_version_number}`}
                      {' · '}Assessed {formatDateTime(latest_assessment.assessed_at)}
                    </p>
                  )}
                </div>
              </div>

              <RiskCategoryBadge
                category={latest_assessment?.risk_category}
                assessmentStatus={latest_assessment?.assessment_status}
              />
            </div>

            {!latest_assessment ||
            latest_assessment.assessment_status === 'FAILED' ? (
              <div className="mt-4">
                <AlertBanner
                  variant="error"
                  title="LimitForge AI Assessment Failed"
                  message={
                    latest_assessment?.error_detail ||
                    'No completed AI risk assessment is available for this case.'
                  }
                  action={
                    permissions.can_reassess ? (
                      <button
                        type="button"
                        disabled={reassessing}
                        onClick={() => void handleReassess()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
                      >
                        {reassessing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {reassessing ? 'Reassessing…' : 'Reassess'}
                        </span>
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                {/* Risk Gauge & Key Metrics */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-slate-500">
                        Risk Score (0–1)
                      </p>
                      <span className="font-mono text-base font-bold text-slate-900">
                        {riskScore !== null ? riskScore.toFixed(3) : '—'}
                      </span>
                    </div>
                    <div
                      className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
                      aria-label={`Risk score ${riskPct.toFixed(0)} percent`}
                    >
                      <div
                        className={`h-full rounded-full transition-all ${
                          latest_assessment.risk_category === 'HIGH'
                            ? 'bg-rose-600'
                            : latest_assessment.risk_category === 'MEDIUM'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                        }`}
                        style={{ width: `${riskPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-400">
                      <span>0.0 Low</span>
                      <span>0.5</span>
                      <span>1.0 High</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-xs font-medium text-slate-500">
                      Recommended Credit Limit
                    </p>
                    <p className="mt-1 text-xl font-bold text-slate-900">
                      {formatCurrency(
                        latest_assessment.recommended_credit_limit
                      )}
                    </p>
                    {latest_assessment.spending_forecast !== null && (
                      <p className="mt-1 text-xs text-slate-500">
                        Spending Forecast:{' '}
                        {formatCurrency(latest_assessment.spending_forecast)}/mo
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-xs font-medium text-slate-500">
                      AI Recommendation
                    </p>
                    <div className="mt-2">
                      <RecommendationBadge
                        recommendation={latest_assessment.recommendation}
                      />
                    </div>
                  </div>
                </div>

                {/* Reason Codes */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Explainability Reason Codes (
                      {latest_assessment.reason_codes.length})
                    </h3>
                    <span className="text-xs text-slate-500">
                      Positive impact increases risk; negative decreases risk
                    </span>
                  </div>

                  {latest_assessment.reason_codes.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                      No reason codes returned for this assessment.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {latest_assessment.reason_codes.map((rc, idx) => {
                        const increasesRisk = rc.impact > 0;
                        const impactFormatted = `${
                          increasesRisk ? '+' : ''
                        }${rc.impact.toFixed(3)}`;
                        return (
                          <li
                            key={`${rc.code}-${idx}`}
                            className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <span className="inline-block rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                                {rc.code}
                              </span>
                              <p className="mt-1 text-sm font-medium text-slate-800">
                                {rc.label}
                              </p>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center self-start rounded-full px-2.5 py-1 font-mono text-xs font-bold ring-1 ring-inset sm:self-center ${
                                increasesRisk
                                  ? 'bg-rose-50 text-rose-700 ring-rose-200'
                                  : rc.impact < 0
                                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                    : 'bg-slate-100 text-slate-700 ring-slate-200'
                              }`}
                            >
                              Impact: {impactFormatted}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* Previous Assessments Collapsible */}
            {assessments.length > 1 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAssessmentHistory((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  {showAssessmentHistory ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                  <span>
                    {showAssessmentHistory ? 'Hide' : 'Show'} prior assessments (
                    {assessments.length - 1})
                  </span>
                </button>

                {showAssessmentHistory && (
                  <div className="mt-3 space-y-2">
                    {assessments.slice(1).map((hist) => (
                      <div
                        key={hist.assessment_id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <RiskCategoryBadge
                            category={hist.risk_category}
                            assessmentStatus={hist.assessment_status}
                          />
                          {hist.risk_score !== null && (
                            <span className="font-mono font-semibold text-slate-700">
                              Score {hist.risk_score.toFixed(2)}
                            </span>
                          )}
                          {hist.recommended_credit_limit !== null && (
                            <span className="text-slate-600">
                              Rec:{' '}
                              {formatCurrency(hist.recommended_credit_limit)}
                            </span>
                          )}
                          {hist.rule_version_number !== null && (
                            <span className="text-slate-400">
                              Rule v{hist.rule_version_number}
                            </span>
                          )}
                        </div>
                        <span className="text-slate-500">
                          {formatDateTime(hist.assessed_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Synthetic Credit Bureau Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-slate-900">
                      Credit Bureau Report
                    </h2>
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-inset ring-teal-200">
                      Synthetic Bureau Data
                    </span>
                  </div>
                  {latest_bureau_report && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      Provider: {latest_bureau_report.provider} · Pulled{' '}
                      {formatDateTime(latest_bureau_report.pulled_at)}
                    </p>
                  )}
                </div>
              </div>

              {bureauCompleted && (
                <BureauBandBadge band={latest_bureau_report.score_band} />
              )}
            </div>

            {!latest_bureau_report ||
            latest_bureau_report.report_status === 'FAILED' ? (
              <div className="mt-4">
                <AlertBanner
                  variant="error"
                  title="Credit Bureau Pull Failed"
                  message={
                    latest_bureau_report?.error_detail ||
                    'No completed synthetic bureau report is available.'
                  }
                  action={
                    permissions.can_reassess ? (
                      <button
                        type="button"
                        disabled={reassessing}
                        onClick={() => void handleReassess()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
                      >
                        {reassessing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {reassessing ? 'Reassessing…' : 'Reassess'}
                        </span>
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-slate-500">
                      Bureau Score (300–900)
                    </p>
                    <span className="font-mono text-2xl font-bold text-slate-900">
                      {bureauScore ?? '—'}
                    </span>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${
                        latest_bureau_report.score_band === 'EXCELLENT'
                          ? 'bg-emerald-600'
                          : latest_bureau_report.score_band === 'GOOD'
                            ? 'bg-sky-600'
                            : latest_bureau_report.score_band === 'FAIR'
                              ? 'bg-amber-500'
                              : 'bg-rose-600'
                      }`}
                      style={{ width: `${bureauPct}%` }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-400">
                    <span>300 Poor</span>
                    <span>600</span>
                    <span>900 Excellent</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-slate-50 p-3 text-center">
                    <p className="text-[11px] font-medium text-slate-500">
                      Active Accounts
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {latest_bureau_report.active_accounts ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 text-center">
                    <p className="text-[11px] font-medium text-slate-500">
                      Delinq. (24m)
                    </p>
                    <p
                      className={`mt-1 text-lg font-bold ${
                        (latest_bureau_report.delinquencies_24m ?? 0) > 0
                          ? 'text-rose-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {latest_bureau_report.delinquencies_24m ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 text-center">
                    <p className="text-[11px] font-medium text-slate-500">
                      Enquiries (6m)
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {latest_bureau_report.enquiries_6m ?? '—'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Decision Workbench & Internal Review Notes */}
        <div className="space-y-6 xl:col-span-5">
          <DecisionWorkbenchPanel
            application={application}
            currentUser={user}
            onUpdated={handleUpdated}
          />

          {/* Internal Staff Review Notes */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-slate-600" />
                <h2 className="text-lg font-semibold text-slate-900">
                  Internal Review Notes
                </h2>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                Staff-Only · Never Shown to Customers
              </span>
            </div>

            {review_notes.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No internal notes or recommendations recorded yet.
              </p>
            ) : (
              <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
                {review_notes.map((note) => (
                  <div
                    key={note.review_note_id}
                    className={`rounded-xl border p-3.5 ${
                      note.is_info_request
                        ? 'border-amber-200 bg-amber-50/60'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-slate-900">
                          {note.author?.full_name ?? 'Staff'}
                        </span>
                        {note.author?.role && (
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                            {note.author.role}
                          </span>
                        )}
                        {note.author?.email && (
                          <span className="font-mono text-[11px] text-slate-500">
                            {note.author.email}
                          </span>
                        )}
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          note.is_info_request
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {note.is_info_request
                          ? 'Sent to Customer (Info Request)'
                          : 'Internal Only'}
                      </span>
                    </div>

                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                      {note.note_text}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      {formatDateTime(note.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {permissions.can_add_note && (
              <form
                onSubmit={handleAddNote}
                className="mt-4 space-y-3 border-t border-slate-100 pt-4"
              >
                {noteError && (
                  <AlertBanner
                    variant="error"
                    message={noteError}
                    onDismiss={() => setNoteError(null)}
                  />
                )}
                <div>
                  <label
                    htmlFor="internal-review-note"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    Add Internal Staff Note
                  </label>
                  <textarea
                    id="internal-review-note"
                    rows={3}
                    disabled={addingNote}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Record underwriting observations, verification checks, or risk notes (internal only)…"
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingNote}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
                  >
                    {addingNote ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                    )}
                    <span>{addingNote ? 'Saving Note…' : 'Add Note'}</span>
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>

      {/* Bottom Governance Row: Assignment History, Decision History & Hash-Chained Audit Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Assignment & Decision History */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <History className="h-5 w-5 text-indigo-600" />
              <h2 className="text-lg font-semibold text-slate-900">
                Assignment History
              </h2>
            </div>

            {assignments.length === 0 ? (
              <p className="text-sm text-slate-500">
                No analyst assignments recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {assignments.map((rec, idx) => (
                  <div
                    key={`${rec.assigned_at}-${idx}`}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="text-xs">
                      <p className="font-semibold text-slate-900">
                        Analyst: {rec.analyst?.full_name ?? '—'}{' '}
                        {rec.analyst?.email && (
                          <span className="font-mono font-normal text-slate-500">
                            ({rec.analyst.email})
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-slate-600">
                        Assigned by: {rec.assigned_by?.full_name ?? '—'}{' '}
                        {rec.assigned_by?.email && (
                          <span className="font-mono text-slate-500">
                            ({rec.assigned_by.email})
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-slate-500">
                        {formatDateTime(rec.assigned_at)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex self-start rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset sm:self-center ${
                        rec.assignment_status === 'ACTIVE'
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                          : 'bg-slate-100 text-slate-600 ring-slate-200'
                      }`}
                    >
                      {rec.assignment_status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Gavel className="h-5 w-5 text-indigo-600" />
              <h2 className="text-lg font-semibold text-slate-900">
                Decision History
              </h2>
            </div>

            {decisions.length === 0 ? (
              <p className="text-sm text-slate-500">
                No decisions recorded yet.
              </p>
            ) : (
              <div className="space-y-3">
                {decisions.map((dec, idx) => (
                  <div
                    key={`${dec.decided_at}-${idx}`}
                    className={`rounded-xl border p-4 ${
                      dec.decision_outcome === 'APPROVED'
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-rose-200 bg-rose-50/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {dec.decision_outcome === 'APPROVED' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-600" />
                        )}
                        <span className="text-sm font-bold text-slate-900">
                          {dec.decision_stage} · {dec.decision_outcome}
                        </span>
                        {dec.is_override && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            <AlertTriangle className="h-3 w-3" />
                            Override
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-500">
                        {formatDateTime(dec.decided_at)}
                      </span>
                    </div>

                    {dec.decision_outcome === 'APPROVED' && (
                      <p className="mt-2 text-sm font-semibold text-emerald-800">
                        Approved Limit:{' '}
                        {formatCurrency(dec.approved_credit_limit)}
                      </p>
                    )}

                    <div className="mt-2 space-y-1 text-xs text-slate-600">
                      <p>
                        Decided by:{' '}
                        <strong className="text-slate-900">
                          {dec.decided_by?.full_name ?? '—'}
                        </strong>{' '}
                        {dec.decided_by?.email && (
                          <span className="font-mono text-slate-500">
                            ({dec.decided_by.email})
                          </span>
                        )}
                      </p>
                      {dec.second_approver && (
                        <p>
                          Confirmed by 2nd Manager:{' '}
                          <strong className="text-slate-900">
                            {dec.second_approver.full_name}
                          </strong>{' '}
                          <span className="font-mono text-slate-500">
                            ({dec.second_approver.email})
                          </span>
                        </p>
                      )}
                    </div>

                    {dec.decision_reason && (
                      <div className="mt-2.5 rounded-lg bg-white/80 p-2.5 text-xs">
                        <p className="font-semibold uppercase tracking-wider text-slate-500">
                          Internal Reason
                        </p>
                        <p className="mt-0.5 text-slate-800">
                          {dec.decision_reason}
                        </p>
                      </div>
                    )}

                    <div className="mt-2 rounded-lg bg-white/80 p-2.5 text-xs">
                      <p className="font-semibold uppercase tracking-wider text-slate-500">
                        Customer Explanation
                      </p>
                      <p className="mt-0.5 text-slate-800">
                        {dec.customer_explanation}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Hash-Chained Audit Log */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Audit Timeline
                </h2>
                <p className="text-xs text-slate-500">
                  Tamper-evident hash-chained chronological event log.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <ShieldCheck className="h-3 w-3" />
              Hash-Chained
            </span>
          </div>

          {auditRestricted ? (
            <AlertBanner
              variant="info"
              title="Audit trail restricted until involved"
              message={
                auditRestrictionMessage ??
                'Analysts can view the audit trail once assigned to, noting on, or deciding this case.'
              }
            />
          ) : auditEvents.length === 0 ? (
            <p className="text-sm text-slate-500">
              No audit events recorded yet.
            </p>
          ) : (
            <ol className="relative ml-3 max-h-[34rem] space-y-5 overflow-y-auto border-l border-slate-200 pl-6 pr-2">
              {auditEvents.map((evt) => (
                <li key={evt.sequence_number} className="relative">
                  <span className="absolute -left-[1.95rem] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-indigo-600 ring-4 ring-white" />
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                        #{evt.sequence_number}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-600">
                        {evt.event_type}
                      </span>
                    </div>
                    <time className="text-xs text-slate-500">
                      {formatDateTime(evt.timestamp)}
                    </time>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {evt.event_description}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {evt.new_state && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                        {evt.previous_state
                          ? `${evt.previous_state} → ${evt.new_state}`
                          : evt.new_state}
                      </span>
                    )}
                    {evt.actor && (
                      <span>
                        by {evt.actor.full_name} ({evt.actor.role})
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Request More Information Modal */}
      <RequestInfoModal
        applicationId={application.application_id}
        customerName={customer.full_name}
        open={infoModalOpen}
        onClose={() => setInfoModalOpen(false)}
        onUpdated={handleUpdated}
      />
    </div>
  );
}
