import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { alertsApi, isApiError } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import { useToast } from '../../context/ToastContext';
import type { AlertItem, AlertSeverity, AlertStatus } from '../../types/api';
import { formatDateTime } from '../../utils/format';

type StatusTab = AlertStatus | 'ALL';
type SeverityFilter = AlertSeverity | 'ALL';

const STATUS_TABS: Array<{ value: StatusTab; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'ALL', label: 'All' },
];

const SEVERITY_BADGE_CLASSES: Record<AlertSeverity, string> = {
  INFO: 'bg-sky-50 text-sky-700 ring-sky-200',
  WARNING: 'bg-amber-50 text-amber-800 ring-amber-200',
  CRITICAL: 'bg-rose-50 text-rose-700 ring-rose-300',
};

const STATUS_BADGE_CLASSES: Record<AlertStatus, string> = {
  OPEN: 'bg-rose-50 text-rose-700 ring-rose-200',
  ACKNOWLEDGED: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

const PAGE_SIZE = 20;

function formatAlertType(alertType: string): string {
  return alertType
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function SeverityIcon({ severity }: { severity: AlertSeverity }) {
  if (severity === 'CRITICAL') {
    return <ShieldAlert className="h-3.5 w-3.5" />;
  }
  if (severity === 'WARNING') {
    return <AlertTriangle className="h-3.5 w-3.5" />;
  }
  return <Info className="h-3.5 w-3.5" />;
}

export function StaffAlertsPage() {
  const { showToast } = useToast();

  const [items, setItems] = useState<AlertItem[]>([]);
  const [total, setTotal] = useState(0);
  const [openCount, setOpenCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusTab, setStatusTab] = useState<StatusTab>('OPEN');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('ALL');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await alertsApi.list({
        alert_status: statusTab === 'ALL' ? undefined : statusTab,
        severity: severityFilter === 'ALL' ? undefined : severityFilter,
        page,
        page_size: PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
      setOpenCount(res.open_count);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load staff alerts.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, severityFilter, statusTab]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const handleAcknowledge = async (alertId: string) => {
    setAcknowledgingId(alertId);
    try {
      await alertsApi.acknowledge(alertId);
      showToast({
        type: 'success',
        title: 'Alert acknowledged',
        message: 'Alert status updated to ACKNOWLEDGED.',
      });
      window.dispatchEvent(new CustomEvent('finora:alerts-updated'));
      await loadAlerts();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Acknowledge failed',
        message: isApiError(err) ? err.message : 'Could not acknowledge alert.',
      });
    } finally {
      setAcknowledgingId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Staff Alerts Center
            </h1>
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
              {openCount} open
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Monitor assessment failures, high-risk escalations, second-approval
            requests, appeals, and SLA breaches.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAlerts()}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => {
            const active = statusTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusTab(tab.value);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{tab.label}</span>
                {tab.value === 'OPEN' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {openCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="severity-filter"
            className="text-xs font-semibold text-slate-500"
          >
            Severity:
          </label>
          <select
            id="severity-filter"
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value as SeverityFilter);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="WARNING">Warning</option>
            <option value="INFO">Info</option>
          </select>
        </div>
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load alerts"
          message={error}
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading operational alerts…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="h-7 w-7" />}
          title="No alerts found"
          description="No operational alerts match the selected status and severity filters."
        />
      ) : (
        <div className="space-y-3">
          {items.map((alert) => {
            const isAcking = acknowledgingId === alert.alert_id;
            return (
              <article
                key={alert.alert_id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                        SEVERITY_BADGE_CLASSES[alert.severity]
                      }`}
                    >
                      <SeverityIcon severity={alert.severity} />
                      <span>{alert.severity}</span>
                    </span>

                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                        STATUS_BADGE_CLASSES[alert.alert_status]
                      }`}
                    >
                      {alert.alert_status}
                    </span>

                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {formatAlertType(alert.alert_type)}
                    </span>

                    <span className="text-xs text-slate-400">
                      {formatDateTime(alert.created_at)}
                    </span>
                  </div>

                  <p className="text-sm font-medium text-slate-900">
                    {alert.message}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {alert.related_application_id && (
                    <Link
                      to={`/analyst/cases/${alert.related_application_id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <span>View Case</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  )}

                  {alert.alert_status === 'OPEN' && (
                    <button
                      type="button"
                      disabled={isAcking}
                      onClick={() => void handleAcknowledge(alert.alert_id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {isAcking ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>{isAcking ? 'Acknowledging…' : 'Acknowledge'}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}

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
