import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FilePlus2,
  FileText,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import { applicationsApi, isApiError, profileApi } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import { ApplicationStatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import type { ApplicationListItemBase, CustomerProfile } from '../../types/api';
import { formatCurrency, formatDateTime } from '../../utils/format';

export function CustomerDashboardPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [applications, setApplications] = useState<ApplicationListItemBase[]>([]);
  const [totalApplications, setTotalApplications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, appsRes] = await Promise.all([
        profileApi.getMe(),
        applicationsApi.list<ApplicationListItemBase>({ page: 1, page_size: 5 }),
      ]);
      setProfile(profileRes);
      setApplications(appsRes.items);
      setTotalApplications(appsRes.total);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load your dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <LoadingSpinner label="Loading your overview…" />;
  }

  if (error) {
    return (
      <AlertBanner
        variant="error"
        title="Could not load overview"
        message={error}
        action={
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Retry
          </button>
        }
      />
    );
  }

  const actionRequiredApps = applications.filter(
    (app) => app.application_status === 'NEEDS_INFORMATION'
  );

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Action */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {user?.full_name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your financial profile, submit credit limit applications, and
            track decisions.
          </p>
        </div>

        <Link
          to="/customer/applications/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>New Credit Application</span>
        </Link>
      </div>

      {/* Incomplete Profile Prompt */}
      {profile && !profile.is_complete && (
        <AlertBanner
          variant="warning"
          title="Complete your financial profile"
          message="Your financial profile is missing required details. Complete it or upload a CSV bank statement so you can submit credit limit applications."
          action={
            <Link
              to="/customer/profile"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              <span>Complete Profile</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
      )}

      {/* Action Required Banner */}
      {actionRequiredApps.length > 0 && (
        <AlertBanner
          variant="info"
          title="Information requested"
          message={`You have ${actionRequiredApps.length} ${
            actionRequiredApps.length === 1 ? 'application' : 'applications'
          } awaiting your response.`}
          action={
            <Link
              to={`/customer/applications/${actionRequiredApps[0].application_id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <span>Respond Now</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
      )}

      {/* Financial Profile Summary Card */}
      {profile && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <UserCircle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    Financial Profile Summary
                  </h2>
                  {profile.is_complete ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      Ready
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                      Incomplete
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Ref:{' '}
                  <span className="font-mono font-medium text-slate-700">
                    {profile.customer_reference}
                  </span>
                  {profile.income_source && (
                    <>
                      {' · '}
                      Source:{' '}
                      <span className="font-medium text-slate-700">
                        {profile.income_source === 'STATEMENT'
                          ? 'Bank Statement'
                          : 'Manual Entry'}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <Link
              to="/customer/profile"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
            >
              <span>Update Profile or Upload CSV</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs font-medium text-slate-500">Annual Income</p>
              <p className="mt-1 text-base font-semibold text-slate-900">
                {formatCurrency(profile.annual_income)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs font-medium text-slate-500">
                Monthly Expenses
              </p>
              <p className="mt-1 text-base font-semibold text-slate-900">
                {formatCurrency(profile.monthly_expenses)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs font-medium text-slate-500">Existing Debt</p>
              <p className="mt-1 text-base font-semibold text-slate-900">
                {formatCurrency(profile.existing_debt)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs font-medium text-slate-500">
                Verification
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                {profile.statement_verified ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span className="text-emerald-700">Verified CSV</span>
                  </>
                ) : (
                  <span className="text-slate-600">Self-Reported</span>
                )}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Recent Applications */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Recent Applications
            </h2>
            <p className="text-xs text-slate-500">
              Showing {applications.length} of {totalApplications}{' '}
              {totalApplications === 1 ? 'application' : 'applications'}
            </p>
          </div>
          <Link
            to="/customer/applications"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <span>View all</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {applications.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No applications yet"
            description="Start a new credit limit application or save a draft to get started."
            action={
              <Link
                to="/customer/applications/new"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>New Credit Application</span>
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {applications.map((app) => (
              <div
                key={app.application_id}
                className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <ApplicationStatusBadge
                      status={app.application_status}
                      label={app.status_label}
                    />
                    <span className="text-sm font-semibold text-slate-900">
                      {formatCurrency(app.requested_credit_limit)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-600">
                    {app.application_purpose || 'No purpose specified yet'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {app.submission_date
                      ? `Submitted ${formatDateTime(app.submission_date)}`
                      : `Updated ${formatDateTime(app.updated_at)}`}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {app.application_status === 'DRAFT' && (
                    <Link
                      to={`/customer/applications/${app.application_id}/edit`}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Edit Draft
                    </Link>
                  )}
                  <Link
                    to={`/customer/applications/${app.application_id}`}
                    className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    View Details
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
