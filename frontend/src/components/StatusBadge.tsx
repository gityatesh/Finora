import type { AppealStatus, ApplicationStatus } from '../types/api';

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
