import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Loader2,
  Save,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { isApiError, profileApi } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import { useToast } from '../../context/ToastContext';
import type {
  BankStatement,
  CustomerProfile,
  EmploymentStatus,
} from '../../types/api';
import { formatCurrency, formatDateTime } from '../../utils/format';

const EMPLOYMENT_OPTIONS: Array<{ value: EmploymentStatus; label: string }> = [
  { value: 'SALARIED', label: 'Salaried' },
  { value: 'SELF_EMPLOYED', label: 'Self-Employed' },
  { value: 'STUDENT', label: 'Student' },
  { value: 'UNEMPLOYED', label: 'Unemployed' },
];

export function ProfilePage() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [statements, setStatements] = useState<BankStatement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form state
  const [annualIncome, setAnnualIncome] = useState('');
  const [monthlyExpenses, setMonthlyExpenses] = useState('');
  const [existingDebt, setExistingDebt] = useState('');
  const [employmentStatus, setEmploymentStatus] =
    useState<EmploymentStatus>('SALARIED');
  const [creditHistoryMonths, setCreditHistoryMonths] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Statement upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const syncFormFromProfile = useCallback((data: CustomerProfile) => {
    setAnnualIncome(
      data.annual_income !== null && data.annual_income !== undefined
        ? String(data.annual_income)
        : ''
    );
    setMonthlyExpenses(
      data.monthly_expenses !== null && data.monthly_expenses !== undefined
        ? String(data.monthly_expenses)
        : ''
    );
    setExistingDebt(
      data.existing_debt !== null && data.existing_debt !== undefined
        ? String(data.existing_debt)
        : ''
    );
    setEmploymentStatus(data.employment_status ?? 'SALARIED');
    setCreditHistoryMonths(
      data.credit_history_months !== null &&
        data.credit_history_months !== undefined
        ? String(data.credit_history_months)
        : ''
    );
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [profileRes, statementsRes] = await Promise.all([
        profileApi.getMe(),
        profileApi.listStatements(),
      ]);
      setProfile(profileRes);
      syncFormFromProfile(profileRes);
      setStatements(statementsRes);
    } catch (err) {
      setLoadError(
        isApiError(err) ? err.message : 'Unable to load your financial profile.'
      );
    } finally {
      setLoading(false);
    }
  }, [syncFormFromProfile]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    const errors: Record<string, string> = {};

    const parsedIncome = Number(annualIncome);
    const parsedExpenses = Number(monthlyExpenses);
    const parsedDebt = Number(existingDebt);
    const parsedMonths = Number(creditHistoryMonths);

    if (annualIncome.trim() === '' || Number.isNaN(parsedIncome) || parsedIncome < 0) {
      errors.annual_income = 'Enter a valid non-negative annual income.';
    }
    if (
      monthlyExpenses.trim() === '' ||
      Number.isNaN(parsedExpenses) ||
      parsedExpenses < 0
    ) {
      errors.monthly_expenses = 'Enter valid non-negative monthly expenses.';
    }
    if (existingDebt.trim() === '' || Number.isNaN(parsedDebt) || parsedDebt < 0) {
      errors.existing_debt = 'Enter valid non-negative existing debt.';
    }
    if (
      creditHistoryMonths.trim() === '' ||
      Number.isNaN(parsedMonths) ||
      !Number.isInteger(parsedMonths) ||
      parsedMonths < 0
    ) {
      errors.credit_history_months =
        'Enter a whole number of months (0 or greater).';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const updated = await profileApi.updateMe({
        annual_income: parsedIncome,
        monthly_expenses: parsedExpenses,
        existing_debt: parsedDebt,
        employment_status: employmentStatus,
        credit_history_months: parsedMonths,
      });
      setProfile(updated);
      syncFormFromProfile(updated);
      showToast({
        type: 'success',
        title: 'Profile updated',
        message: 'Your financial profile has been saved.',
      });
    } catch (err) {
      if (isApiError(err)) {
        setSaveError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setSaveError('Failed to save profile.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setSelectedFile(null);
      setUploadError('Only .csv files are accepted.');
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Please select a .csv bank statement file first.');
      return;
    }

    setUploadError(null);
    setUploading(true);
    try {
      const res = await profileApi.uploadStatement(selectedFile);
      setProfile(res.profile);
      syncFormFromProfile(res.profile);
      const latestStatements = await profileApi.listStatements();
      setStatements(latestStatements);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      showToast({
        type: 'success',
        title: 'Bank statement processed',
        message: `${res.statement.file_name} (${res.statement.transaction_count} transactions) updated your income and expense figures.`,
      });
    } catch (err) {
      setUploadError(
        isApiError(err) ? err.message : 'Failed to upload bank statement.'
      );
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading your financial profile…" />;
  }

  if (loadError || !profile) {
    return (
      <AlertBanner
        variant="error"
        title="Could not load financial profile"
        message={loadError ?? 'Profile data unavailable.'}
        action={
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Retry
          </button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Profile Metadata */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Financial Profile
            </h1>
            {profile.is_complete ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Complete
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                Incomplete
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Keep your financial details up to date before submitting a credit
            limit application.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Customer Reference
            </p>
            <p className="font-mono text-sm font-semibold text-slate-900">
              {profile.customer_reference}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Data Source
            </p>
            <div className="mt-0.5 flex items-center gap-1.5">
              {profile.income_source === 'STATEMENT' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Bank Statement
                </span>
              ) : profile.income_source === 'MANUAL' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
                  <UserCheck className="h-3.5 w-3.5" />
                  Manual Entry
                </span>
              ) : (
                <span className="text-xs font-medium text-slate-500">
                  Not set yet
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Financial Details Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Financial Details
              </h2>
              <p className="text-xs text-slate-500">
                {profile.updated_at
                  ? `Last updated ${formatDateTime(profile.updated_at)}`
                  : 'Enter your current income, expenses, debt, and employment information.'}
              </p>
            </div>
          </div>

          {saveError && (
            <AlertBanner
              variant="error"
              message={saveError}
              onDismiss={() => setSaveError(null)}
              className="mb-4"
            />
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="annual_income"
                  className="block text-sm font-medium text-slate-700"
                >
                  Annual Income (USD)
                </label>
                <input
                  id="annual_income"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={annualIncome}
                  onChange={(e) => setAnnualIncome(e.target.value)}
                  placeholder="e.g. 75000"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {fieldErrors.annual_income && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.annual_income}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="monthly_expenses"
                  className="block text-sm font-medium text-slate-700"
                >
                  Monthly Expenses (USD)
                </label>
                <input
                  id="monthly_expenses"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={monthlyExpenses}
                  onChange={(e) => setMonthlyExpenses(e.target.value)}
                  placeholder="e.g. 2400"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {fieldErrors.monthly_expenses && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.monthly_expenses}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="existing_debt"
                  className="block text-sm font-medium text-slate-700"
                >
                  Existing Debt (USD)
                </label>
                <input
                  id="existing_debt"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={existingDebt}
                  onChange={(e) => setExistingDebt(e.target.value)}
                  placeholder="e.g. 5000"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {fieldErrors.existing_debt && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.existing_debt}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="employment_status"
                  className="block text-sm font-medium text-slate-700"
                >
                  Employment Status
                </label>
                <select
                  id="employment_status"
                  value={employmentStatus}
                  onChange={(e) =>
                    setEmploymentStatus(e.target.value as EmploymentStatus)
                  }
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {EMPLOYMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.employment_status && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.employment_status}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="credit_history_months"
                  className="block text-sm font-medium text-slate-700"
                >
                  Credit History Length (months)
                </label>
                <input
                  id="credit_history_months"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={creditHistoryMonths}
                  onChange={(e) => setCreditHistoryMonths(e.target.value)}
                  placeholder="e.g. 36"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {fieldErrors.credit_history_months && (
                  <p className="mt-1 text-xs text-rose-600">
                    {fieldErrors.credit_history_months}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{saving ? 'Saving…' : 'Save Financial Profile'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* CSV Bank Statement Upload Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Upload Bank Statement (CSV)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Automatically calculate and verify your average income and
                monthly expenses from a CSV bank statement.
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <span>
              Upload a <code className="font-mono font-semibold">.csv</code>{' '}
              file matching the sample format in{' '}
              <code className="font-mono font-semibold text-slate-800">
                docs/sample_statement.csv
              </code>
              . Uploading a statement updates your annual income and monthly
              expenses automatically.
            </span>
          </div>

          {uploadError && (
            <AlertBanner
              variant="error"
              message={uploadError}
              onDismiss={() => setUploadError(null)}
              className="mt-4"
            />
          )}

          <form onSubmit={handleUploadStatement} className="mt-4 space-y-4">
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-4 text-center">
              <input
                ref={fileInputRef}
                id="statement_csv"
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="block w-full text-xs text-slate-600 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 py-2 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
              />
              {selectedFile && (
                <p className="mt-2 text-xs font-medium text-slate-700">
                  Selected: {selectedFile.name} (
                  {(selectedFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>{uploading ? 'Processing CSV…' : 'Upload & Analyze CSV'}</span>
            </button>
          </form>
        </section>
      </div>

      {/* Statement Upload History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Statement Upload History
            </h2>
            <p className="text-xs text-slate-500">
              Previously uploaded CSV bank statements and derived averages.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {statements.length} {statements.length === 1 ? 'upload' : 'uploads'}
          </span>
        </div>

        {statements.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-6 w-6" />}
            title="No statements uploaded yet"
            description="Upload a CSV bank statement above to verify your income and expenses."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Transactions</th>
                  <th className="px-4 py-3">Months Covered</th>
                  <th className="px-4 py-3">Avg Monthly Income</th>
                  <th className="px-4 py-3">Avg Monthly Expenses</th>
                  <th className="px-4 py-3">Uploaded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {statements.map((stmt) => (
                  <tr key={stmt.statement_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {stmt.file_name}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {stmt.transaction_count}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {stmt.months_covered}
                    </td>
                    <td className="px-4 py-3 font-medium text-emerald-700">
                      {formatCurrency(stmt.avg_monthly_income)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatCurrency(stmt.avg_monthly_expenses)}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDateTime(stmt.uploaded_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
