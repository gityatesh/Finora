import type { Assessment, DecisionOutcome, RoutingEvaluation } from '../types/api';

const APPROVE_RECS = new Set(['APPROVE_WITHIN_LIMIT', 'APPROVE_REDUCED_LIMIT']);

/**
 * Mirrors `backend/app/services/decisions.py:detect_override` so staff users
 * get real-time feedback on whether selected terms require a manager override.
 */
export function detectOverrideReasons(
  outcome: DecisionOutcome,
  approvedLimit: number | null,
  assessment: Assessment | null,
  routing: RoutingEvaluation
): string[] {
  const reasons: string[] = [];
  const completed =
    assessment !== null && assessment.assessment_status === 'COMPLETED';
  const rec = completed ? assessment.recommendation : null;

  if (outcome === 'APPROVED') {
    if (!completed) {
      reasons.push('Approving without a completed AI assessment');
    }
    if (rec === 'DECLINE') {
      reasons.push('Approving against a DECLINE AI recommendation');
    }
    if (
      completed &&
      approvedLimit !== null &&
      !Number.isNaN(approvedLimit) &&
      assessment.recommended_credit_limit !== null &&
      approvedLimit > assessment.recommended_credit_limit
    ) {
      reasons.push('Approved limit exceeds the AI recommended limit');
    }
    if (routing.high_risk) {
      reasons.push('Approving a case at or above the high-risk threshold');
    }
    if (routing.dti_breach) {
      reasons.push('Approving a case above the maximum debt-to-income ratio');
    }
    if (routing.bureau_breach) {
      reasons.push(
        'Approving despite a weak, missing, or failed credit bureau report'
      );
    }
  } else if (rec && APPROVE_RECS.has(rec)) {
    reasons.push(`Rejecting against an ${rec} AI recommendation`);
  }

  return reasons;
}
