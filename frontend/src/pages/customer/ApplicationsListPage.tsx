import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FilePlus2,
  FileText,
  Pencil,
} from 'lucide-react';
import { applicationsApi, isApiError } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import { ApplicationStatusBadge } from '../../components/StatusBadge';
import type {
  ApplicationListItemBase,
  ApplicationStatus,
  CustomerApplicationDetail,
} from '../../types/api';
import { formatCurrency, formatDateTime } from '../../utils/format';

const STATUS_FILTER_OPTIONS: Array<{ value: '' | ApplicationStatus; label: string }> = [
  { value: '', label: 'All Statuses' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'NEEDS_INFORMATION', label: 'Needs Information' },
  { value: 'PENDING_SECOND_APPROVAL', label: 'Pending Second Approval' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'UNDER_APPEAL', label: 'Under Appeal' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
];

const PAGE_SIZE = 15;

export function ApplicationsListPage() {
  const [items, setItems] = useState<ApplicationListItemBase[]>([]);
  const [approvedLimits, setApprovedLimits] = useState<Record<string, number | null>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'' | ApplicationStatus>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await applicationsApi.list<ApplicationListItemBase>({
        status: statusFilter || undefined,
        page,
        page_size: PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);

      // Fetch approved_credit_limit for APPROVED rows so it displays directly in the list
      const approvedRows = res.items.filter(
        (item) => item.application_status === 'APPROVED'
      );
      if (approvedRows.length > 0) {
        const details = await Promise.allSettled(
          approvedRows.map((row) =>
            applicationsApi.get<CustomerApplicationDetail>(row.application_id)
          )
        );
        const limitsMap: Record<string, number | null> = {};
        details.forEach((result, idx) => {
          if (result.status === 'fulfilled') {
            limitsMap[approvedRows[idx].application_id] =
              result.value.decision?.approved_credit_limit ?? null;
          }
        });
        setApprovedLimits(limitsMap);
      } else {
        setApprovedLimits({});
      }
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load your applications.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Applications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your credit limit applications, edit drafts, or review
            decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | ApplicationStatus);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <Link
            to="/customer/applications/new"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>New Application</span>
          </Link>
        </div>
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load applications"
          message={error}
          action={
            <button
              type="button"
              onClick={() => void loadApplications()}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Retry
            </button>
          }
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading your applications…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title={
            statusFilter
              ? 'No applications match this status'
              : 'No credit applications yet'
          }
          description={
            statusFilter
              ? 'Try clearing the status filter to view all your applications.'
              : 'Create a new credit limit application or save a draft to get started.'
          }
          action={
            statusFilter ? (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('');
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Show All Applications
              </button>
            ) : (
              <Link
                to="/customer/applications/new"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>New Credit Application</span>
              </Link>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Requested Limit</th>
                  <th className="px-5 py-3.5">Approved Limit</th>
                  <th className="px-5 py-3.5">Purpose</th>
                  <th className="px-5 py-3.5">Submission Date</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {items.map((app) => {
                  const isApproved = app.application_status === 'APPROVED';
                  const approvedLimit = approvedLimits[app.application_id];
                  return (
                    <tr key={app.application_id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-4">
                        <ApplicationStatusBadge
                          status={app.application_status}
                          label={app.status_label}
                        />
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-900">
                        {formatCurrency(app.requested_credit_limit)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-semibold">
                        {isApproved ? (
                          <span className="text-emerald-700">
                            {formatCurrency(approvedLimit)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="max-w-xs truncate px-5 py-4 text-slate-600">
                        {app.application_purpose || (
                          <span className="italic text-slate-400">
                            Not specified
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                        {app.submission_date
                          ? formatDateTime(app.submission_date)
                          : 'Draft (not submitted)'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {app.application_status === 'DRAFT' && (
                            <Link
                              to={`/customer/applications/${app.application_id}/edit`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </Link>
                          )}
                          <Link
                            to={`/customer/applications/${app.application_id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3">
              <p className="text-xs text-slate-600">
                Page <span className="font-semibold">{page}</span> of{' '}
                <span className="font-semibold">{totalPages}</span> ({total}{' '}
                total)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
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
