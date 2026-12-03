import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Loader2,
  Save,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { applicationsApi, isApiError, profileApi } from '../../api/client';
import { AlertBanner, LoadingSpinner } from '../../components/Feedback';
import { useToast } from '../../context/ToastContext';
import type { CustomerApplicationDetail, CustomerProfile } from '../../types/api';

const PURPOSE_SUGGESTIONS = [
  'Working capital & inventory expansion',
  'Home renovation',
  'Debt consolidation',
  'Equipment purchase',
  'Emergency reserve',
];

export function ApplicationFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [existingApp, setExistingApp] =
    useState<CustomerApplicationDetail | null>(null);

  const [requestedLimit, setRequestedLimit] = useState('');
  const [purpose, setPurpose] = useState('');

  const [submittingMode, setSubmittingMode] = useState<'draft' | 'submit' | null>(
    null
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const profilePromise = profileApi.getMe();
      if (isEditMode && id) {
        const [profileRes, appRes] = await Promise.all([
          profilePromise,
          applicationsApi.get<CustomerApplicationDetail>(id),
        ]);
        setProfile(profileRes);
        setExistingApp(appRes);

        if (appRes.application_status !== 'DRAFT') {
          setLoadError(
            `Only draft applications can be edited (current status: ${appRes.status_label}).`
          );
          return;
        }

        setRequestedLimit(
          appRes.requested_credit_limit !== null &&
            appRes.requested_credit_limit !== undefined
            ? String(appRes.requested_credit_limit)
            : ''
        );
        setPurpose(appRes.application_purpose ?? '');
      } else {
        const profileRes = await profilePromise;
        setProfile(profileRes);
      }
    } catch (err) {
      setLoadError(
        isApiError(err) ? err.message : 'Unable to load application form.'
      );
    } finally {
      setLoading(false);
    }
  }, [id, isEditMode]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  const validateForSubmit = (): {
    valid: boolean;
    limitNum: number;
    trimmedPurpose: string;
  } => {
    const errors: Record<string, string> = {};
    const limitNum = Number(requestedLimit);
    const trimmedPurpose = purpose.trim();

    if (
      requestedLimit.trim() === '' ||
      Number.isNaN(limitNum) ||
      limitNum <= 0
    ) {
      errors.requested_credit_limit =
        'Enter a valid requested credit limit greater than 0.';
    }
    if (trimmedPurpose.length < 3) {
      errors.application_purpose =
        'Please describe the purpose (at least 3 characters).';
    }

    setFieldErrors(errors);
    return {
      valid: Object.keys(errors).length === 0,
      limitNum,
      trimmedPurpose,
    };
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const trimmedLimit = requestedLimit.trim();
    const parsedLimit = trimmedLimit === '' ? null : Number(trimmedLimit);
    if (
      parsedLimit !== null &&
      (Number.isNaN(parsedLimit) || parsedLimit < 0)
    ) {
      setFieldErrors({
        requested_credit_limit: 'Requested credit limit must be non-negative.',
      });
      return;
    }

    const trimmedPurpose = purpose.trim();
    const payload = {
      requested_credit_limit: parsedLimit,
      application_purpose: trimmedPurpose === '' ? null : trimmedPurpose,
    };

    setSubmittingMode('draft');
    try {
      const saved =
        isEditMode && id
          ? await applicationsApi.updateDraft(id, payload)
          : await applicationsApi.createDraft(payload);

      showToast({
        type: 'success',
        title: 'Draft saved',
        message: 'You can return to edit or submit this application anytime.',
      });
      navigate(`/customer/applications/${saved.application_id}`);
    } catch (err) {
      if (isApiError(err)) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setFormError('Failed to save draft.');
      }
    } finally {
      setSubmittingMode(null);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const { valid, limitNum, trimmedPurpose } = validateForSubmit();
    if (!valid) return;

    setSubmittingMode('submit');
    try {
      let submitted: CustomerApplicationDetail;
      if (isEditMode && id) {
        await applicationsApi.updateDraft(id, {
          requested_credit_limit: limitNum,
          application_purpose: trimmedPurpose,
        });
        submitted = await applicationsApi.submitDraft(id);
      } else {
        submitted = await applicationsApi.submitNew({
          requested_credit_limit: limitNum,
          application_purpose: trimmedPurpose,
        });
      }

      setExistingApp(submitted);
      showToast({
        type: 'success',
        title: 'Application submitted',
        message: `Status: ${submitted.status_label}. Your credit bureau and LimitForge AI risk checks are complete.`,
      });
      navigate(`/customer/applications/${submitted.application_id}`, {
        state: { application: submitted },
      });
    } catch (err) {
      if (isApiError(err)) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setFormError('Failed to submit application.');
      }
    } finally {
      setSubmittingMode(null);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading application form…" />;
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <Link
          to="/customer/applications"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Applications
        </Link>
        <AlertBanner
          variant="error"
          title="Cannot edit application"
          message={loadError}
          action={
            existingApp ? (
              <Link
                to={`/customer/applications/${existingApp.application_id}`}
                className="inline-flex items-center rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
              >
                View Application
              </Link>
            ) : undefined
          }
        />
      </div>
    );
  }

  const isBusy = submittingMode !== null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to={
            isEditMode && id
              ? `/customer/applications/${id}`
              : '/customer/applications'
          }
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isEditMode ? 'Back to Application' : 'Back to Applications'}</span>
        </Link>
      </div>

      {profile && !profile.is_complete && (
        <AlertBanner
          variant="warning"
          title="Financial profile incomplete"
          message="You can save a draft now, but you must complete your financial profile before submitting your application."
          action={
            <Link
              to="/customer/profile"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Complete Financial Profile
            </Link>
          }
        />
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-3 border-b border-slate-100 pb-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {isEditMode
                ? 'Edit Draft Credit Application'
                : 'New Credit Limit Application'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Specify the credit limit you are requesting and its intended
              purpose. Saving as a draft lets you finish later.
            </p>
          </div>
        </div>

        {formError && (
          <AlertBanner
            variant="error"
            message={formError}
            onDismiss={() => setFormError(null)}
            className="mt-5"
          />
        )}

        <form onSubmit={handleSubmitApplication} className="mt-6 space-y-6">
          <div>
            <label
              htmlFor="requested_credit_limit"
              className="block text-sm font-medium text-slate-700"
            >
              Requested Credit Limit (USD)
            </label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-medium text-slate-400">
                $
              </span>
              <input
                id="requested_credit_limit"
                type="number"
                min="1"
                step="any"
                disabled={isBusy}
                value={requestedLimit}
                onChange={(e) => setRequestedLimit(e.target.value)}
                placeholder="e.g. 25000"
                className="block w-full rounded-xl border border-slate-300 py-2.5 pl-8 pr-4 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
              />
            </div>
            {fieldErrors.requested_credit_limit && (
              <p className="mt-1.5 text-xs text-rose-600">
                {fieldErrors.requested_credit_limit}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="application_purpose"
              className="block text-sm font-medium text-slate-700"
            >
              Purpose of Credit Limit
            </label>
            <textarea
              id="application_purpose"
              rows={4}
              disabled={isBusy}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Describe how you plan to use this credit limit…"
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
            />
            {fieldErrors.application_purpose && (
              <p className="mt-1.5 text-xs text-rose-600">
                {fieldErrors.application_purpose}
              </p>
            )}

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {PURPOSE_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setPurpose(suggestion)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          {submittingMode === 'submit' && (
            <div className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-indigo-600" />
              <div>
                <p className="font-semibold">
                  Running credit bureau &amp; LimitForge AI checks…
                </p>
                <p className="text-xs text-indigo-700">
                  Please wait while we evaluate your application. This usually
                  takes a few seconds.
                </p>
              </div>
            </div>
          )}

          {profile && !profile.is_complete && (
            <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Submitting requires a complete financial profile. You can still
                save this as a draft.
              </span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleSaveDraft}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submittingMode === 'draft' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>
                {submittingMode === 'draft' ? 'Saving Draft…' : 'Save as Draft'}
              </span>
            </button>

            <button
              type="submit"
              disabled={isBusy || (profile !== null && !profile.is_complete)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submittingMode === 'submit' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>
                {submittingMode === 'submit'
                  ? 'Submitting & Assessing…'
                  : 'Submit Application'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
