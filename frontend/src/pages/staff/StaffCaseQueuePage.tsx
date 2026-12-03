import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Eye,
  Hand,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import {
  adminApi,
  applicationsApi,
  isApiError,
  reviewsApi,
} from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import {
  ApplicationStatusBadge,
  RecommendationBadge,
  RiskCategoryBadge,
} from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  ApplicationStatus,
  RiskCategory,
  StaffApplicationDetail,
  StaffApplicationListItem,
  User,
} from '../../types/api';
import {
  extractAnalystRecommendation,
  formatCurrency,
  formatDateTime,
  type ParsedAnalystRecommendation,
} from '../../utils/format';

type StatusTabValue = '' | ApplicationStatus;
type AssignmentFilter = 'all' | 'unassigned' | 'mine';

const STATUS_TABS: Array<{ value: StatusTabValue; label: string }> = [
  { value: '', label: 'All' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'NEEDS_INFORMATION', label: 'Needs Info' },
  { value: 'UNDER_APPEAL', label: 'Under Appeal' },
  { value: 'PENDING_SECOND_APPROVAL', label: 'Pending 2nd Approval' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

const PAGE_SIZE = 20;

export function StaffCaseQueuePage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<StaffApplicationListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [statusFilter, setStatusFilter] = useState<StatusTabValue>('');
  const [riskFilter, setRiskFilter] = useState<'' | RiskCategory>('');
  const [assignmentFilter, setAssignmentFilter] =
    useState<AssignmentFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [analystsById, setAnalystsById] = useState<Record<string, User>>({});
  const [analystRecs, setAnalystRecs] = useState<
    Record<string, ParsedAnalystRecommendation>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  // Managers can resolve analyst names from GET /api/v1/admin/analysts
  useEffect(() => {
    if (user?.role !== 'MANAGER') return;
    let active = true;
    adminApi
      .listAnalysts()
      .then((analysts) => {
        if (!active) return;
        const map: Record<string, User> = {};
        for (const analyst of analysts) {
          map[analyst.user_id] = analyst;
        }
        setAnalystsById(map);
      })
      .catch(() => {
        // Non-blocking: falls back to short ID badge
      });
    return () => {
      active = false;
    };
  }, [user?.role]);

  const loadCases = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await applicationsApi.list<StaffApplicationListItem>({
        status: statusFilter || undefined,
        risk_category: riskFilter || undefined,
        unassigned: assignmentFilter === 'unassigned' ? true : undefined,
        mine: assignmentFilter === 'mine' ? true : undefined,
        page,
        page_size: PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load the staff case queue.'
      );
    } finally {
      setLoading(false);
    }
  }, [assignmentFilter, page, riskFilter, statusFilter]);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  useEffect(() => {
    const underReviewIds = items
      .filter((item) => item.application_status === 'UNDER_REVIEW')
      .map((item) => item.application_id);
    if (underReviewIds.length === 0) {
      setAnalystRecs({});
      return;
    }
    let active = true;
    Promise.allSettled(
      underReviewIds.map((id) =>
        applicationsApi.get<StaffApplicationDetail>(id)
      )
    ).then((results) => {
      if (!active) return;
      const next: Record<string, ParsedAnalystRecommendation> = {};
      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          const parsed = extractAnalystRecommendation(res.value.review_notes);
          if (parsed) {
            next[underReviewIds[idx]] = parsed;
          }
        }
      });
      setAnalystRecs(next);
    });
    return () => {
      active = false;
    };
  }, [items]);

  const handleClaim = async (item: StaffApplicationListItem) => {
    setClaimingId(item.application_id);
    try {
      const updated = await reviewsApi.claim(item.application_id);
      showToast({
        type: 'success',
        title: 'Case claimed',
        message: `${updated.customer.full_name}'s case is now Under Review${updated.assigned_analyst
            ? ` and assigned to ${updated.assigned_analyst.full_name}`
            : ''
          }.`,
      });
      await loadCases();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not claim case',
        message: isApiError(err) ? err.message : 'Failed to claim case.',
      });
    } finally {
      setClaimingId(null);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const analyst = item.assigned_analyst_id
        ? analystsById[item.assigned_analyst_id]
        : undefined;
      return (
        item.customer_name.toLowerCase().includes(q) ||
        item.customer_reference.toLowerCase().includes(q) ||
        item.application_id.toLowerCase().includes(q) ||
        (item.application_purpose ?? '').toLowerCase().includes(q) ||
        (analyst?.full_name.toLowerCase().includes(q) ?? false) ||
        (analyst?.email.toLowerCase().includes(q) ?? false)
      );
    });
  }, [analystsById, items, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const renderAssignedBadge = (assignedAnalystId: string | null) => {
    if (!assignedAnalystId) {
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
          Unassigned
        </span>
      );
    }
    if (user && assignedAnalystId === user.user_id) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
          <UserCheck className="h-3 w-3" />
          <span>Assigned to You</span>
        </span>
      );
    }
    const analyst = analystsById[assignedAnalystId];
    if (analyst) {
      return (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
          {analyst.full_name}
        </span>
      );
    }
    return (
      <span
        title={assignedAnalystId}
        className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200"
      >
        Analyst · {assignedAnalystId.slice(0, 6)}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {user?.role === 'MANAGER' ? 'Staff Case Queue' : 'Analyst Work Queue'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review submitted credit applications, inspect LimitForge AI risk
            scores and synthetic bureau reports, and claim unassigned cases.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadCases()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Status Filter Tabs & Secondary Filters */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Filter cases by status"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value || 'ALL'}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-center md:justify-between">
          {/* Client-side search across current page */}
          <div className="relative flex-1 md:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search applicant, reference, purpose, or ID…"
              aria-label="Search cases"
              className="block w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by risk category"
              value={riskFilter}
              onChange={(e) => {
                setRiskFilter(e.target.value as '' | RiskCategory);
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">All Risk Levels</option>
              <option value="LOW">Low Risk</option>
              <option value="MEDIUM">Medium Risk</option>
              <option value="HIGH">High Risk</option>
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setAssignmentFilter('all');
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${assignmentFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                All Cases
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssignmentFilter('unassigned');
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${assignmentFilter === 'unassigned'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Unassigned
              </button>
              {user?.role === 'ANALYST' && (
                <button
                  type="button"
                  onClick={() => {
                    setAssignmentFilter('mine');
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${assignmentFilter === 'mine'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Assigned to Me
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load case queue"
          message={error}
          action={
            <button
              type="button"
              onClick={() => void loadCases()}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Retry
            </button>
          }
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading credit applications…" />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="No matching cases found"
          description={
            searchQuery.trim()
              ? 'No cases on this page match your search query. Try clearing the search box or switching filters.'
              : 'No credit applications match the selected filters right now.'
          }
          action={
            (statusFilter ||
              riskFilter ||
              assignmentFilter !== 'all' ||
              searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('');
                  setRiskFilter('');
                  setAssignmentFilter('all');
                  setSearchQuery('');
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset All Filters
              </button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Applicant</th>
                  <th className="px-5 py-3.5">Requested Limit</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">AI Risk &amp; Recommendation</th>
                  <th className="px-5 py-3.5">Assigned Analyst</th>
                  <th className="px-5 py-3.5">Submitted</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredItems.map((item) => {
                  const canClaim =
                    item.application_status === 'SUBMITTED' &&
                    !item.assigned_analyst_id;
                  const isClaiming = claimingId === item.application_id;

                  return (
                    <tr
                      key={item.application_id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900">
                          {item.customer_name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono font-medium text-slate-700">
                            {item.customer_reference}
                          </span>
                          <span>·</span>
                          <span
                            className="font-mono text-slate-400"
                            title={item.application_id}
                          >
                            {item.application_id.slice(0, 8)}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900">
                          {formatCurrency(item.requested_credit_limit)}
                        </div>
                        <p className="mt-0.5 max-w-[14rem] truncate text-xs text-slate-500">
                          {item.application_purpose || '—'}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <ApplicationStatusBadge
                            status={item.application_status}
                            label={item.status_label}
                          />
                          {item.application_status === 'UNDER_REVIEW' &&
                            analystRecs[item.application_id] && (
                              <span
                                title={analystRecs[item.application_id].note}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${analystRecs[item.application_id].recommendation ===
                                    'APPROVE'
                                    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                                    : 'bg-rose-50 text-rose-800 ring-rose-200'
                                  }`}
                              >
                                <MessageSquareText className="h-3 w-3 shrink-0" />
                                <span>
                                  Analyst Recommendation:{' '}
                                  {analystRecs[item.application_id].recommendation}
                                </span>
                              </span>
                            )}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <RiskCategoryBadge
                            category={item.risk_category}
                            assessmentStatus={item.assessment_status}
                          />
                          {item.risk_score !== null && (
                            <span className="font-mono text-xs font-semibold text-slate-700">
                              {item.risk_score.toFixed(2)}
                            </span>
                          )}
                        </div>
                        {item.recommendation && (
                          <div className="mt-1.5">
                            <RecommendationBadge
                              recommendation={item.recommendation}
                            />
                          </div>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        {renderAssignedBadge(item.assigned_analyst_id)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                        {formatDateTime(item.submission_date ?? item.updated_at)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canClaim && (
                            <button
                              type="button"
                              disabled={isClaiming}
                              onClick={() => void handleClaim(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {isClaiming ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Hand className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {isClaiming ? 'Claiming…' : 'Claim Case'}
                              </span>
                            </button>
                          )}

                          <Link
                            to={`/analyst/cases/${item.application_id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Review</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-600">
              Page <span className="font-semibold">{page}</span> of{' '}
              <span className="font-semibold">{totalPages}</span> ({total}{' '}
              {total === 1 ? 'case' : 'cases'} total)
            </p>
            {totalPages > 1 && (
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
            )}
          </div>
        </div>
      )}
    </div>
  );
}
