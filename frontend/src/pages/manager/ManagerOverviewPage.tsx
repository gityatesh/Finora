import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckSquare,
  MessageSquareText,
  RefreshCw,
  Scale,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import {
  alertsApi,
  appealsApi,
  applicationsApi,
  isApiError,
} from '../../api/client';
import { AlertBanner, LoadingSpinner } from '../../components/Feedback';
import { AppealStatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import type {
  AlertItem,
  AppealQueueItem,
  StaffApplicationDetail,
  StaffApplicationListItem,
} from '../../types/api';
import {
  extractAnalystRecommendation,
  formatCurrency,
  formatDateTime,
  type ParsedAnalystRecommendation,
} from '../../utils/format';

interface RecommendedCasePreview {
  item: StaffApplicationListItem;
  rec: ParsedAnalystRecommendation;
}

interface OverviewState {
  openAppealsCount: number;
  recentAppeals: AppealQueueItem[];
  pendingSecondApprovalsCount: number;
  recentSecondApprovals: StaffApplicationListItem[];
  openAlertsCount: number;
  recentAlerts: AlertItem[];
  activeReviewCount: number;
  recommendedCases: RecommendedCasePreview[];
}

export function ManagerOverviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState<OverviewState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [appealsRes, secondRes, alertsRes, reviewRes] = await Promise.all([
        appealsApi.list({ appeal_status: 'OPEN', page: 1, page_size: 4 }),
        applicationsApi.list<StaffApplicationListItem>({
          status: 'PENDING_SECOND_APPROVAL',
          page: 1,
          page_size: 4,
        }),
        alertsApi.list({ alert_status: 'OPEN', page: 1, page_size: 4 }),
        applicationsApi.list<StaffApplicationListItem>({
          status: 'UNDER_REVIEW',
          page: 1,
          page_size: 20,
        }),
      ]);

      const detailResults = await Promise.allSettled(
        reviewRes.items.map((item) =>
          applicationsApi.get<StaffApplicationDetail>(item.application_id)
        )
      );
      const recommendedCases: RecommendedCasePreview[] = [];
      detailResults.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          const rec = extractAnalystRecommendation(res.value.review_notes);
          if (rec) {
            recommendedCases.push({
              item: reviewRes.items[idx],
              rec,
            });
          }
        }
      });

      setData({
        openAppealsCount: appealsRes.open_count,
        recentAppeals: appealsRes.items,
        pendingSecondApprovalsCount: secondRes.total,
        recentSecondApprovals: secondRes.items,
        openAlertsCount: alertsRes.open_count,
        recentAlerts: alertsRes.items,
        activeReviewCount: reviewRes.total,
        recommendedCases,
      });
    } catch (err) {
      setError(
        isApiError(err)
          ? err.message
          : 'Unable to load Manager Workbench summary.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (loading) {
    return <LoadingSpinner label="Loading Manager Workbench…" />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bank Manager Workbench
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Welcome back, {user?.full_name}. Review four-eyes override
            approvals, customer appeals, and operational alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load summary"
          message={error}
        />
      )}

      {/* Summary KPI Cards */}
      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Link
            to="/manager/second-approvals"
            className="group rounded-2xl border border-purple-200 bg-white p-5 shadow-sm transition-all hover:border-purple-300 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-purple-700">
                Pending 2nd Approvals
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                <CheckSquare className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {data.pendingSecondApprovalsCount}
            </p>
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-purple-700 group-hover:underline">
              <span>Review four-eyes queue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </p>
          </Link>

          <Link
            to="/manager/appeals"
            className="group rounded-2xl border border-orange-200 bg-white p-5 shadow-sm transition-all hover:border-orange-300 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-orange-700">
                Open Appeals
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                <Scale className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {data.openAppealsCount}
            </p>
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-orange-700 group-hover:underline">
              <span>Inspect appeals queue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </p>
          </Link>

          <Link
            to="/manager/alerts"
            className="group rounded-2xl border border-rose-200 bg-white p-5 shadow-sm transition-all hover:border-rose-300 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                Unacknowledged Alerts
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {data.openAlertsCount}
            </p>
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 group-hover:underline">
              <span>Open alerts center</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </p>
          </Link>

          <Link
            to="/analyst"
            className="group rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm transition-all hover:border-indigo-300 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                Cases Under Review
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Briefcase className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {data.activeReviewCount}
            </p>
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 group-hover:underline">
              <span>Open full case queue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </p>
          </Link>
        </div>
      )}

      {/* Analyst Recommendations Awaiting Manager Review */}
      {data && data.recommendedCases.length > 0 && (
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-3">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Analyst Recommendations Awaiting Manager Review
                </h2>
                <p className="text-xs text-slate-600">
                  Under-review cases where an analyst logged an approval or
                  rejection recommendation for your decision.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-semibold text-white">
              {data.recommendedCases.length}{' '}
              {data.recommendedCases.length === 1 ? 'case' : 'cases'}
            </span>
          </div>

          <ul className="mt-3 divide-y divide-indigo-100">
            {data.recommendedCases.map(({ item, rec }) => (
              <li
                key={item.application_id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.customer_name}{' '}
                      <span className="font-mono text-xs font-normal text-slate-500">
                        ({item.customer_reference})
                      </span>
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                        rec.recommendation === 'APPROVE'
                          ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                          : 'bg-rose-50 text-rose-800 ring-rose-200'
                      }`}
                    >
                      Analyst Recommendation: {rec.recommendation}
                    </span>
                  </div>
                  {rec.note && (
                    <p className="line-clamp-2 text-xs text-slate-700">
                      &ldquo;{rec.note}&rdquo;
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Requested {formatCurrency(item.requested_credit_limit)} ·{' '}
                    {rec.authorName ? `Recommended by ${rec.authorName} · ` : ''}
                    {formatDateTime(rec.createdAt)}
                  </p>
                </div>

                <Link
                  to={`/analyst/cases/${item.application_id}`}
                  className="shrink-0 self-start rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 sm:self-center"
                >
                  Review Case
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Actionable Previews */}
      {data && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Pending Second Approvals Preview */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-purple-600" />
                <h2 className="text-base font-semibold text-slate-900">
                  Second Approvals Needed
                </h2>
              </div>
              <Link
                to="/manager/second-approvals"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                View all
              </Link>
            </div>

            {data.recentSecondApprovals.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No overrides currently awaiting second manager approval.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.recentSecondApprovals.map((item) => (
                  <li
                    key={item.application_id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.customer_name}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          ({item.customer_reference})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Requested {formatCurrency(item.requested_credit_limit)} ·
                        Updated {formatDateTime(item.updated_at)}
                      </p>
                    </div>
                    <Link
                      to={`/analyst/cases/${item.application_id}`}
                      className="shrink-0 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                    >
                      Inspect
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Open Appeals Preview */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-orange-600" />
                <h2 className="text-base font-semibold text-slate-900">
                  Open Customer Appeals
                </h2>
              </div>
              <Link
                to="/manager/appeals"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                View all
              </Link>
            </div>

            {data.recentAppeals.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No open customer appeals at the moment.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.recentAppeals.map((appeal) => (
                  <li
                    key={appeal.appeal_id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {appeal.customer_name}
                        </p>
                        <AppealStatusBadge status={appeal.appeal_status} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-600">
                        {appeal.appeal_reason}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Submitted {formatDateTime(appeal.submitted_at)}
                      </p>
                    </div>
                    <Link
                      to={`/analyst/cases/${appeal.application_id}`}
                      className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Analytics & Governance Shortcuts (Phase 5) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
          Analytics &amp; Governance
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            to="/manager/dashboard"
            className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 transition-colors hover:bg-slate-50"
          >
            <BarChart3 className="h-5 w-5 text-indigo-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Portfolio Dashboard
              </p>
              <p className="text-xs text-slate-500">
                KPIs, risk mix &amp; CSV exports
              </p>
            </div>
          </Link>
          <Link
            to="/manager/model-monitoring"
            className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 transition-colors hover:bg-slate-50"
          >
            <Activity className="h-5 w-5 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Model Monitoring
              </p>
              <p className="text-xs text-slate-500">
                LimitForge accuracy &amp; override rates
              </p>
            </div>
          </Link>
          <Link
            to="/manager/rules"
            className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 transition-colors hover:bg-slate-50"
          >
            <Settings2 className="h-5 w-5 text-slate-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Policy Rules
              </p>
              <p className="text-xs text-slate-500">
                Active thresholds &amp; SLA limits
              </p>
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
}
