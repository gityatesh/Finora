import type {
  AiRecommendation,
  AppealStatus,
  ApplicationStatus,
  BureauScoreBand,
  RiskCategory,
  ServiceStatus,
} from '../types/api';
import { formatAiRecommendation } from '../utils/format';

const APPLICATION_STATUS_CLASSES: Record<ApplicationStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 ring-slate-300',
  SUBMITTED: 'bg-sky-50 text-sky-700 ring-sky-200',
  UNDER_REVIEW: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  NEEDS_INFORMATION: 'bg-amber-50 text-amber-800 ring-amber-300',
  PENDING_SECOND_APPROVAL: 'bg-purple-50 text-purple-700 ring-purple-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 ring-rose-200',
  UNDER_APPEAL: 'bg-orange-50 text-orange-800 ring-orange-200',
  WITHDRAWN: 'bg-slate-100 text-slate-500 ring-slate-200',
};

const APPEAL_STATUS_CLASSES: Record<AppealStatus, string> = {
  OPEN: 'bg-orange-50 text-orange-800 ring-orange-200',
  UPHELD: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  DENIED: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const RISK_CATEGORY_CLASSES: Record<RiskCategory, string> = {
  LOW: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  MEDIUM: 'bg-amber-50 text-amber-800 ring-amber-200',
  HIGH: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const RECOMMENDATION_CLASSES: Record<AiRecommendation, string> = {
  APPROVE_WITHIN_LIMIT: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  APPROVE_REDUCED_LIMIT: 'bg-amber-50 text-amber-800 ring-amber-200',
  DECLINE: 'bg-rose-50 text-rose-700 ring-rose-200',
};

const BUREAU_BAND_CLASSES: Record<BureauScoreBand, string> = {
  EXCELLENT: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  GOOD: 'bg-sky-50 text-sky-700 ring-sky-200',
  FAIR: 'bg-amber-50 text-amber-800 ring-amber-200',
  POOR: 'bg-rose-50 text-rose-700 ring-rose-200',
  NO_HISTORY: 'bg-slate-100 text-slate-600 ring-slate-200',
};

interface StatusBadgeProps {
  status: ApplicationStatus;
  label?: string;
}

export function ApplicationStatusBadge({ status, label }: StatusBadgeProps) {
  const classes = APPLICATION_STATUS_CLASSES[status] ?? 'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${classes}`}
    >
      {label || status}
    </span>
  );
}

export function AppealStatusBadge({ status }: { status: AppealStatus }) {
  const classes = APPEAL_STATUS_CLASSES[status] ?? 'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${classes}`}
    >
      {status}
    </span>
  );
}

export function RiskCategoryBadge({
  category,
  assessmentStatus,
}: {
  category: RiskCategory | null | undefined;
  assessmentStatus?: ServiceStatus | null;
}) {
  if (assessmentStatus === 'FAILED') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-300">
        Assessment Failed
      </span>
    );
  }
  if (!category) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
        Unassessed
      </span>
    );
  }
  const classes =
    RISK_CATEGORY_CLASSES[category] ??
    'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${classes}`}
    >
      {category} RISK
    </span>
  );
}

export function RecommendationBadge({
  recommendation,
}: {
  recommendation: AiRecommendation | null | undefined;
}) {
  if (!recommendation) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-inset ring-slate-200">
        —
      </span>
    );
  }
  const classes =
    RECOMMENDATION_CLASSES[recommendation] ??
    'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${classes}`}
    >
      {formatAiRecommendation(recommendation)}
    </span>
  );
}

export function BureauBandBadge({
  band,
}: {
  band: BureauScoreBand | null | undefined;
}) {
  if (!band) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-inset ring-slate-200">
        —
      </span>
    );
  }
  const classes =
    BUREAU_BAND_CLASSES[band] ?? 'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${classes}`}
    >
      {band === 'NO_HISTORY' ? 'NO HISTORY' : band}
    </span>
  );
}
