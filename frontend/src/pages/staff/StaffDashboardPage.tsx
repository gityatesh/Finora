import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { dashboardApi, isApiError } from '../../api/client';
import { AlertBanner, LoadingSpinner } from '../../components/Feedback';
import { useToast } from '../../context/ToastContext';
import type {
  DashboardRiskTier,
  DashboardSummaryResponse,
  ExportReportType,
} from '../../types/api';
import { formatDateTime, formatPercent } from '../../utils/format';

const RISK_TIER_META: Array<{
  tier: DashboardRiskTier;
  label: string;
  barClass: string;
  badgeClass: string;
}> = [
  {
    tier: 'LOW',
    label: 'Low Risk',
    barClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  {
    tier: 'MEDIUM',
    label: 'Medium Risk',
    barClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  {
    tier: 'HIGH',
    label: 'High Risk',
    barClass: 'bg-rose-500',
    badgeClass: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
  {
    tier: 'UNASSESSED',
    label: 'Unassessed / Failed',
    barClass: 'bg-slate-400',
    badgeClass: 'bg-slate-100 text-slate-700 ring-slate-200',
  },
];

const STATUS_BAR_CLASSES: Record<string, string> = {
  SUBMITTED: 'bg-sky-500',
  UNDER_REVIEW: 'bg-indigo-500',
  NEEDS_INFORMATION: 'bg-amber-500',
  PENDING_SECOND_APPROVAL: 'bg-purple-500',
  APPROVED: 'bg-emerald-500',
  REJECTED: 'bg-rose-500',
  UNDER_APPEAL: 'bg-orange-500',
  WITHDRAWN: 'bg-slate-400',
};

export function StaffDashboardPage() {
  const { showToast } = useToast();

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [appliedFrom, setAppliedFrom] = useState('');
  const [appliedTo, setAppliedTo] = useState('');

  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportReportType | null>(null);

  const loadSummary = useCallback(async (from: string, to: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await dashboardApi.summary({
        date_from: from || undefined,
        date_to: to || undefined,
      });
      setSummary(res);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load portfolio dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary(appliedFrom, appliedTo);
  }, [appliedFrom, appliedTo, loadSummary]);

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    if (dateFrom && dateTo && dateFrom > dateTo) {
      showToast({
        type: 'error',
        title: 'Invalid date range',
        message: 'Start date must be on or before end date.',
      });
      return;
    }
    setAppliedFrom(dateFrom);
    setAppliedTo(dateTo);
  };

  const handleResetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setAppliedFrom('');
    setAppliedTo('');
  };

  const handleExport = async (report: ExportReportType) => {
    setExporting(report);
    try {
      const { blob, filename } = await dashboardApi.exportCsv({
        report,
        date_from: appliedFrom || undefined,
        date_to: appliedTo || undefined,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showToast({
        type: 'success',
        title: 'CSV exported',
        message: `Downloaded ${filename}`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'CSV export failed',
        message: isApiError(err) ? err.message : 'Unable to export CSV report.',
      });
    } finally {
      setExporting(null);
    }
  };

  const statusEntries = summary ? Object.entries(summary.by_status) : [];
  const maxStatusCount = Math.max(
    1,
    ...statusEntries.map(([, count]) => count)
  );
  const totalRiskCount = summary
    ? Object.values(summary.risk_distribution).reduce((acc, v) => acc + v, 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header + CSV Export Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Portfolio Analytics Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor application volume, decision outcomes, pending queue depth,
            and AI risk distribution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleExport('applications')}
            disabled={exporting !== null}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            {exporting === 'applications' ? (
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            ) : (
              <Download className="h-4 w-4 text-indigo-600" />
            )}
            <span>Export Applications CSV</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExport('summary')}
            disabled={exporting !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60"
          >
            {exporting === 'summary' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" />
            )}
            <span>Export Summary CSV</span>
          </button>
        </div>
      </div>

      {/* Date Range Filters */}
      <form
        onSubmit={handleApplyFilters}
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-5"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="dashboard-date-from"
              className="block text-xs font-semibold text-slate-700"
            >
              Submitted From
            </label>
            <input
              id="dashboard-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="dashboard-date-to"
              className="block text-xs font-semibold text-slate-700"
            >
              Submitted To
            </label>
            <input
              id="dashboard-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
          >
            <Filter className="h-4 w-4" />
            <span>Apply Filters</span>
          </button>

          {(dateFrom || dateTo || appliedFrom || appliedTo) && (
            <button
              type="button"
              onClick={handleResetFilters}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          {summary && (
            <span>Generated {formatDateTime(summary.generated_at)}</span>
          )}
          <button
            type="button"
            onClick={() => void loadSummary(appliedFrom, appliedTo)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </form>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load dashboard summary"
          message={error}
          action={
            <button
              type="button"
              onClick={() => void loadSummary(appliedFrom, appliedTo)}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Retry
            </button>
          }
        />
      )}

      {loading && !summary ? (
        <LoadingSpinner label="Loading portfolio analytics…" />
      ) : summary ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Applications
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <BarChart3 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {summary.total_applications.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.decisions.decided_total.toLocaleString()} decided ·{' '}
                {summary.decisions.overrides.toLocaleString()} overrides
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Approval Rate
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {formatPercent(summary.decisions.approval_rate)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.decisions.approved.toLocaleString()} approved of{' '}
                {summary.decisions.decided_total.toLocaleString()} decided
              </p>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                  Rejection Rate
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <XCircle className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {formatPercent(summary.decisions.rejection_rate)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.decisions.rejected.toLocaleString()} rejected of{' '}
                {summary.decisions.decided_total.toLocaleString()} decided
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                  Pending Queue
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Clock className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {summary.pending.total.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.pending.awaiting_assignment.toLocaleString()} awaiting
                analyst assignment
              </p>
            </div>
          </div>

          {/* Visualizations: Status Breakdown & Risk Mix Distribution */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Status Breakdown */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Applications by Status
                  </h2>
                  <p className="text-xs text-slate-500">
                    Excludes customer drafts
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {summary.total_applications} total
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {statusEntries.map(([status, count]) => {
                  const pctOfMax = Math.round((count / maxStatusCount) * 100);
                  const pctOfTotal =
                    summary.total_applications > 0
                      ? ((count / summary.total_applications) * 100).toFixed(1)
                      : '0.0';
                  const barClass =
                    STATUS_BAR_CLASSES[status] ?? 'bg-indigo-500';
                  return (
                    <div key={status} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">
                          {summary.status_labels[status] || status}
                        </span>
                        <span className="font-mono text-slate-600">
                          {count.toLocaleString()} ({pctOfTotal}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                          style={{ width: `${count > 0 ? Math.max(pctOfMax, 2) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Risk Mix Distribution */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-indigo-600" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      AI Risk Mix Distribution
                    </h2>
                    <p className="text-xs text-slate-500">
                      Based on each application&apos;s latest LimitForge assessment
                    </p>
                  </div>
                </div>
              </div>

              {/* Stacked Horizontal Bar */}
              <div className="mt-5">
                <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
                  {RISK_TIER_META.map(({ tier, label, barClass }) => {
                    const count = summary.risk_distribution[tier] ?? 0;
                    const widthPct =
                      totalRiskCount > 0 ? (count / totalRiskCount) * 100 : 0;
                    if (widthPct <= 0) return null;
                    return (
                      <div
                        key={tier}
                        title={`${label}: ${count} (${widthPct.toFixed(1)}%)`}
                        className={`${barClass} transition-all duration-300`}
                        style={{ width: `${widthPct}%` }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Risk Tier Breakdown Cards */}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {RISK_TIER_META.map(({ tier, label, badgeClass, barClass }) => {
                  const count = summary.risk_distribution[tier] ?? 0;
                  const share =
                    totalRiskCount > 0
                      ? ((count / totalRiskCount) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div
                      key={tier}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${badgeClass}`}
                        >
                          {label}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {share}%
                        </span>
                      </div>
                      <p className="mt-2.5 text-2xl font-bold text-slate-900">
                        {count.toLocaleString()}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full ${barClass}`}
                          style={{
                            width: `${count > 0 ? Math.max(Number(share), 3) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
