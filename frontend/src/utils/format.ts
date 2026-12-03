import type {
  AiRecommendation,
  AnalystRecommendation,
  EmploymentStatus,
  ReviewNote,
} from '../types/api';

/**
 * Formatting helpers for currency, dates, and enums.
 * All UTC ISO-8601 timestamps from the API are converted to readable local date/time strings.
 */

export function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDate(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatRelativeTime(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absSeconds = Math.abs(diffSeconds);

  if (absSeconds < 60) return 'Just now';
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (absSeconds < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute');
  if (absSeconds < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour');
  if (absSeconds < 604800) return rtf.format(Math.round(diffSeconds / 86400), 'day');
  return formatDateTime(isoString);
}

export function formatPercent(
  ratio: number | null | undefined,
  digits = 1
): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '—';
  return `${(ratio * 100).toFixed(digits)}%`;
}

export function formatEmploymentStatus(
  status: EmploymentStatus | null | undefined
): string {
  switch (status) {
    case 'SALARIED':
      return 'Salaried';
    case 'SELF_EMPLOYED':
      return 'Self-Employed';
    case 'STUDENT':
      return 'Student';
    case 'UNEMPLOYED':
      return 'Unemployed';
    default:
      return '—';
  }
}

export function formatAiRecommendation(
  rec: AiRecommendation | null | undefined
): string {
  switch (rec) {
    case 'APPROVE_WITHIN_LIMIT':
      return 'Approve Within Limit';
    case 'APPROVE_REDUCED_LIMIT':
      return 'Approve Reduced Limit';
    case 'DECLINE':
      return 'Decline';
    default:
      return '—';
  }
}

export function formatCreditHistory(months: number | null | undefined): string {
  if (months === null || months === undefined || Number.isNaN(months)) return '—';
  if (months < 12) {
    return `${months} ${months === 1 ? 'month' : 'months'}`;
  }
  const years = Math.floor(months / 12);
  const rem = months % 12;
  const yearLabel = `${years} ${years === 1 ? 'yr' : 'yrs'}`;
  if (rem === 0) {
    return `${months} months (${yearLabel})`;
  }
  return `${months} months (${yearLabel} ${rem} ${rem === 1 ? 'mo' : 'mos'})`;
}

export interface ParsedAnalystRecommendation {
  recommendation: AnalystRecommendation;
  note: string;
  authorName: string | null;
  createdAt: string;
}

export function extractAnalystRecommendation(
  reviewNotes: ReviewNote[] | null | undefined
): ParsedAnalystRecommendation | null {
  if (!reviewNotes || reviewNotes.length === 0) return null;
  const sorted = [...reviewNotes].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  for (const item of sorted) {
    const match = item.note_text.match(
      /^ANALYST RECOMMENDATION:\s*(APPROVE|REJECT)\.\s*([\s\S]*)$/
    );
    if (match) {
      return {
        recommendation: match[1] as AnalystRecommendation,
        note: match[2].trim(),
        authorName: item.author?.full_name ?? null,
        createdAt: item.created_at,
      };
    }
  }
  return null;
}
