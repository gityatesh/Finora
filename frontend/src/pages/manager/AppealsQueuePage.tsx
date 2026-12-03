import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Scale,
} from 'lucide-react';
import { appealsApi, isApiError } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import {
  AppealStatusBadge,
  ApplicationStatusBadge,
} from '../../components/StatusBadge';
import type { AppealQueueItem, AppealStatus } from '../../types/api';
import { formatCurrency, formatDateTime } from '../../utils/format';

type AppealTab = AppealStatus | 'ALL';

const TABS: Array<{ value: AppealTab; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'UPHELD', label: 'Upheld' },
  { value: 'DENIED', label: 'Denied' },
  { value: 'ALL', label: 'All' },
];

const PAGE_SIZE = 15;

export function AppealsQueuePage() {
  const navigate = useNavigate();

  const [items, setItems] = useState<AppealQueueItem[]>([]);
  const [total, setTotal] = useState(0);
  const [openCount, setOpenCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusTab, setStatusTab] = useState<AppealTab>('OPEN');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAppeals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await appealsApi.list({
        appeal_status: statusTab === 'ALL' ? undefined : statusTab,
        page,
        page_size: PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
      setOpenCount(res.open_count);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load customer appeals queue.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, statusTab]);

  useEffect(() => {
    void loadAppeals();
  }, [loadAppeals]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Customer Appeals Queue
            </h1>
            <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-bold text-orange-800">
              {openCount} open
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Review customer appeals on rejected applications. Click an open
            appeal to inspect the case and issue an appeal decision.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAppeals()}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((tab) => {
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
                      : 'bg-orange-100 text-orange-800'
                  }`}
                >
                  {openCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load appeals"
          message={error}
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading appeals queue…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Scale className="h-7 w-7" />}
          title={`No ${statusTab === 'ALL' ? '' : statusTab.toLowerCase() + ' '}appeals`}
          description="Customer appeals matching this filter will appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((appeal) => {
            const isOpen = appeal.appeal_status === 'OPEN';
            return (
              <article
                key={appeal.appeal_id}
                onClick={() => {
                  if (isOpen) {
                    navigate(`/analyst/cases/${appeal.application_id}`);
                  }
                }}
                className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all ${
                  isOpen
                    ? 'cursor-pointer hover:border-orange-300 hover:shadow-md'
                    : ''
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <AppealStatusBadge status={appeal.appeal_status} />
                      <ApplicationStatusBadge
                        status={appeal.application_status}
                        label={appeal.status_label}
                      />
                      <span className="font-mono text-xs text-slate-500">
                        {appeal.customer_reference}
                      </span>
                    </div>

                    <h2 className="text-base font-bold text-slate-900">
                      {appeal.customer_name}
                    </h2>

                    <p className="text-xs text-slate-500">
                      Requested Limit:{' '}
                      <strong className="text-slate-800">
                        {formatCurrency(appeal.requested_credit_limit)}
                      </strong>
                      {' · '}Submitted {formatDateTime(appeal.submitted_at)}
                      {appeal.resolved_at && (
                        <> · Resolved {formatDateTime(appeal.resolved_at)}</>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/analyst/cases/${appeal.application_id}`);
                    }}
                    className={`inline-flex items-center gap-1.5 self-start rounded-xl px-3.5 py-2 text-xs font-semibold ${
                      isOpen
                        ? 'bg-orange-600 text-white shadow-sm hover:bg-orange-700'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{isOpen ? 'Decide Appeal' : 'Inspect Case'}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Customer Appeal Reason
                  </p>
                  <p className="mt-1 leading-relaxed">{appeal.appeal_reason}</p>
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
