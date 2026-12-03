import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Filter,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { dashboardApi, isApiError } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import { useToast } from '../../context/ToastContext';
import type {
  DailyAssessmentCount,
  ModelMonitoringItem,
  RiskCategory,
} from '../../types/api';
import { formatDateTime } from '../../utils/format';

function formatPctValue(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '—';
  return `${value.toFixed(1)}%`;
}

function DailyAssessmentsChart({
  data,
}: {
  data: DailyAssessmentCount[];
}) {
  if (data.length === 0) {
    return (
      <p className="py-4 text-center text-xs text-slate-400">
        No daily assessment activity in this window.
      </p>
    );
  }

  const maxCount = Math.max(1, ...data.map((d) => d.count));
  const chartHeight = 76;
  const barWidth = Math.max(10, Math.min(28, Math.floor(320 / data.length) - 4));
  const gap = 4;
  const svgWidth = Math.max(240, data.length * (barWidth + gap));

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <svg
          width={svgWidth}
          height={chartHeight + 18}
          viewBox={`0 0 ${svgWidth} ${chartHeight + 18}`}
          role="img"
          aria-label="Daily assessment counts"
          className="min-w-full"
        >
          {data.map((item, idx) => {
            const barHeight = Math.max(
              item.count > 0 ? 4 : 1,
              Math.round((item.count / maxCount) * (chartHeight - 14))
            );
            const x = idx * (barWidth + gap);
            const y = chartHeight - barHeight;
            return (
              <g key={item.date}>
                <title>{`${item.date}: ${item.count} assessments`}</title>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={3}
                  className="fill-indigo-500 transition-opacity hover:opacity-80"
                />
                {data.length <= 14 && (
                  <text
                    x={x + barWidth / 2}
                    y={chartHeight + 12}
                    textAnchor="middle"
                    className="fill-slate-400 text-[9px]"
                  >
                    {item.date.slice(5)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>{data[0]?.date}</span>
        <span>
          Peak: {maxCount} / day ({data.length}{' '}
          {data.length === 1 ? 'day' : 'days'})
        </span>
        <span>{data[data.length - 1]?.date}</span>
      </div>
    </div>
  );
}

const RISK_META: Array<{
  key: RiskCategory;
  label: string;
  dotClass: string;
  barClass: string;
}> = [
  { key: 'LOW', label: 'Low', dotClass: 'bg-emerald-500', barClass: 'bg-emerald-500' },
  { key: 'MEDIUM', label: 'Medium', dotClass: 'bg-amber-500', barClass: 'bg-amber-500' },
  { key: 'HIGH', label: 'High', dotClass: 'bg-rose-500', barClass: 'bg-rose-500' },
];

export function ModelMonitoringPage() {
  const { showToast } = useToast();

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [appliedFrom, setAppliedFrom] = useState('');
  const [appliedTo, setAppliedTo] = useState('');

  const [models, setModels] = useState<ModelMonitoringItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMonitoring = useCallback(async (from: string, to: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await dashboardApi.modelMonitoring({
        date_from: from || undefined,
        date_to: to || undefined,
      });
      setModels(res.models);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load model monitoring metrics.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMonitoring(appliedFrom, appliedTo);
  }, [appliedFrom, appliedTo, loadMonitoring]);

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            LimitForge AI Model Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track assessment volume, failure rates, risk mix, approval rates,
            and human override rates per model version.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadMonitoring(appliedFrom, appliedTo)}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Date Range Filters */}
      <form
        onSubmit={handleApplyFilters}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div>
          <label
            htmlFor="mm-date-from"
            className="block text-xs font-semibold text-slate-700"
          >
            Assessed From
          </label>
          <input
            id="mm-date-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="mm-date-to"
            className="block text-xs font-semibold text-slate-700"
          >
            Assessed To
          </label>
          <input
            id="mm-date-to"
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
      </form>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load model monitoring"
          message={error}
          action={
            <button
              type="button"
              onClick={() => void loadMonitoring(appliedFrom, appliedTo)}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Retry
            </button>
          }
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading model performance metrics…" />
      ) : models.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-6 w-6" />}
          title="No model assessments found"
          description="No LimitForge AI assessments were recorded in the selected date window."
        />
      ) : (
        <>
          {/* Comparison Summary Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Model Version Comparison
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Model &amp; Version</th>
                    <th className="px-5 py-3">Assessments</th>
                    <th className="px-5 py-3">Failure Rate</th>
                    <th className="px-5 py-3">Avg Risk Score</th>
                    <th className="px-5 py-3">Approval Rate</th>
                    <th className="px-5 py-3">Override Rate</th>
                    <th className="px-5 py-3">Last Seen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {models.map((m) => (
                    <tr
                      key={`${m.model_name}-${m.model_version}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <Cpu className="h-4 w-4 text-indigo-600" />
                          <span className="font-semibold text-slate-900">
                            {m.model_name}
                          </span>
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                            {m.model_version}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-800">
                        {m.assessments.toLocaleString()}
                        {m.failed > 0 && (
                          <span className="ml-1.5 text-xs text-rose-600">
                            ({m.failed} failed)
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono">
                        <span
                          className={
                            (m.failure_rate_pct ?? 0) > 5
                              ? 'font-semibold text-rose-600'
                              : 'text-slate-700'
                          }
                        >
                          {formatPctValue(m.failure_rate_pct)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-800">
                        {m.avg_risk_score !== null
                          ? m.avg_risk_score.toFixed(3)
                          : '—'}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-emerald-700">
                        {formatPctValue(m.approval_rate_pct)}
                        <span className="ml-1 text-xs text-slate-400">
                          ({m.approved}/{m.decided})
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-amber-700">
                        {formatPctValue(m.override_rate_pct)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">
                        {formatDateTime(m.last_seen)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-Model Version Detailed Cards */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {models.map((m) => {
              const completedRiskTotal =
                (m.risk_mix.LOW ?? 0) +
                (m.risk_mix.MEDIUM ?? 0) +
                (m.risk_mix.HIGH ?? 0);

              return (
                <section
                  key={`${m.model_name}-${m.model_version}-card`}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-slate-900">
                          {m.model_name}
                        </h3>
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                          {m.model_version}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Active {formatDateTime(m.first_seen)} →{' '}
                        {formatDateTime(m.last_seen)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Total Assessments
                      </p>
                      <p className="text-2xl font-bold text-slate-900">
                        {m.assessments.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Key Metrics Grid */}
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                        <span>Failure Rate</span>
                      </div>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                        {formatPctValue(m.failure_rate_pct)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Activity className="h-3.5 w-3.5 text-indigo-500" />
                        <span>Avg Score</span>
                      </div>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                        {m.avg_risk_score !== null
                          ? m.avg_risk_score.toFixed(3)
                          : '—'}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Approval Rate</span>
                      </div>
                      <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
                        {formatPctValue(m.approval_rate_pct)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                        <span>Override Rate</span>
                      </div>
                      <p className="mt-1 font-mono text-lg font-bold text-amber-700">
                        {formatPctValue(m.override_rate_pct)}
                      </p>
                    </div>
                  </div>

                  {/* Risk Mix */}
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>Risk Mix Distribution</span>
                      <span className="font-normal text-slate-500">
                        {completedRiskTotal} scored
                      </span>
                    </div>
                    <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      {RISK_META.map(({ key, barClass }) => {
                        const count = m.risk_mix[key] ?? 0;
                        const pct =
                          completedRiskTotal > 0
                            ? (count / completedRiskTotal) * 100
                            : 0;
                        if (pct <= 0) return null;
                        return (
                          <div
                            key={key}
                            title={`${key}: ${count} (${pct.toFixed(1)}%)`}
                            className={barClass}
                            style={{ width: `${pct}%` }}
                          />
                        );
                      })}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
                      {RISK_META.map(({ key, label, dotClass }) => {
                        const count = m.risk_mix[key] ?? 0;
                        return (
                          <span key={key} className="inline-flex items-center gap-1.5">
                            <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                            <span>
                              {label}:{' '}
                              <strong className="font-mono text-slate-900">
                                {count}
                              </strong>
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Daily Assessment Counts */}
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p className="mb-2 text-xs font-semibold text-slate-700">
                      Daily Assessment Volume
                    </p>
                    <DailyAssessmentsChart data={m.daily_assessments} />
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
