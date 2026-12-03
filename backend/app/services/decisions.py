"""Final decisions, overrides and maker-checker (FR-19, FR-20, BR-03..05, feature 3).

Flow of a decision:
  1. checks: right state, right role, valid amounts
  2. is it an OVERRIDE? (goes against the AI or a rule)  -> written reason is mandatory, only managers
  3. override APPROVAL above dual_approval_override_limit -> PENDING_SECOND_APPROVAL (a DIFFERENT manager must confirm)
  4. otherwise -> Decision row + state change + customer notification + audit, in ONE transaction
"""
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, conflict, forbidden
from app.models import (
    Appeal, AppStatus, ApprovalRequest, Assessment, CreditApplication, Decision, DecisionStage, RoleName, User,
)
from app.services import audit
from app.services.alerts import raise_alert
from app.services.notifications import notify
from app.services.workflow import assert_transition, change_state, routing_for

APPROVE_RECS = ("APPROVE_WITHIN_LIMIT", "APPROVE_REDUCED_LIMIT")


def detect_override(outcome: str, approved_limit: float | None, assessment: Assessment | None,
                    routing: dict) -> list[str]:
    """Why this decision goes against the AI or a rule. Empty list = not an override."""
    reasons: list[str] = []
    completed = assessment is not None and assessment.assessment_status == "COMPLETED"
    rec = assessment.recommendation if completed else None
    if outcome == "APPROVED":
        if not completed:
            reasons.append("approving without a completed AI assessment")
        if rec == "DECLINE":
            reasons.append("approving against a DECLINE recommendation")
        if completed and approved_limit is not None and approved_limit > float(assessment.recommended_credit_limit):
            reasons.append("approved limit above the recommended limit")
        if routing["high_risk"]:
            reasons.append("approving a case above the high-risk threshold")
        if routing["dti_breach"]:
            reasons.append("approving a case above the maximum debt-to-income ratio")
        if routing["bureau_breach"]:
            reasons.append("approving despite a weak, missing or failed bureau report")
    elif rec in APPROVE_RECS:
        reasons.append(f"rejecting against an {rec} recommendation")
    return reasons


def _stage_for(app: CreditApplication) -> str:
    return DecisionStage.APPEAL if app.application_status == AppStatus.UNDER_APPEAL else DecisionStage.INITIAL


def _pending_request(db: Session, app: CreditApplication) -> ApprovalRequest | None:
    return db.scalars(select(ApprovalRequest).where(ApprovalRequest.application_id == app.application_id,
                                                    ApprovalRequest.request_status == "PENDING")).first()


def _finalise(db: Session, app: CreditApplication, stage: str, decided_by: User, outcome: str, limit: float | None,
              is_override: bool, reason: str | None, explanation: str, assessment: Assessment | None,
              actor: User, second_approver: User | None = None) -> Decision:
    decision = Decision(application_id=app.application_id, decision_stage=stage,
                        assessment_id=assessment.assessment_id if assessment else None,
                        decided_by_user_id=decided_by.user_id,
                        second_approver_user_id=second_approver.user_id if second_approver else None,
                        decision_outcome=outcome, approved_credit_limit=limit, is_override=is_override,
                        decision_reason=reason, customer_explanation=explanation)
    db.add(decision)
    if stage == DecisionStage.APPEAL:                       # close the customer's appeal in the same transaction
        appeal = db.scalars(select(Appeal).where(Appeal.application_id == app.application_id)).first()
        if appeal:
            appeal.appeal_status = "UPHELD" if outcome == "APPROVED" else "DENIED"
            appeal.resolved_at = datetime.now(timezone.utc)
    change_state(db, app, outcome, actor, "DECISION_RECORDED",
                 f"{stage.title()} decision {outcome}" + (f" with limit {limit:,.0f}" if limit else "")
                 + (f", confirmed by {second_approver.full_name}" if second_approver else ""))
    title = "Application approved" if outcome == "APPROVED" else "Decision on your application"
    message = (f"Your credit limit of {limit:,.0f} has been approved." if outcome == "APPROVED"
               else "A decision has been made on your application. Open it to read the explanation.")
    notify(db, app.customer_profile.user_id, app.application_id, title, message)
    return decision


def record_decision(db: Session, app: CreditApplication, actor: User, outcome: str, approved_limit: float | None,
                    decision_reason: str | None, customer_explanation: str) -> dict:
    stage = _stage_for(app)
    assert_transition(app.application_status, outcome)                     # BR-05: only from a review state
    if _pending_request(db, app):
        raise conflict("SECOND_APPROVAL_PENDING", "A decision is already waiting for a second manager.")
    if db.scalars(select(Decision).where(Decision.application_id == app.application_id,
                                         Decision.decision_stage == stage)).first():
        raise conflict("DECISION_EXISTS", "A decision has already been recorded at this stage.")

    if outcome == "APPROVED":
        if not approved_limit or approved_limit <= 0:
            raise AppError(422, "APPROVED_LIMIT_REQUIRED", "An approved credit limit above zero is required.")
        if approved_limit > float(app.requested_credit_limit):
            raise AppError(422, "APPROVED_LIMIT_TOO_HIGH", "Approved limit cannot exceed the requested limit.")
    else:
        approved_limit = None

    assessment, _, routing = routing_for(db, app)
    overrides = detect_override(outcome, approved_limit, assessment, routing)
    is_override = bool(overrides)
    reason = (decision_reason or "").strip() or None

    if actor.role_name == RoleName.ANALYST:   # RBAC Condition 1
        if stage == DecisionStage.APPEAL:
            raise forbidden("Appeals are decided by Bank Managers.")
        if is_override:
            raise AppError(403, "OVERRIDE_REQUIRES_MANAGER",
                           "This decision would override the AI or a rule. Recommend it to a Bank Manager.",
                           [{"field": "decision", "message": r} for r in overrides])
        if not routing["analyst_can_decide"]:
            raise AppError(403, "ANALYST_NOT_AUTHORISED", "Active rules require a Bank Manager for this case.",
                           [{"field": "routing", "message": r} for r in routing["analyst_blockers"]])
    elif actor.role_name != RoleName.MANAGER:
        raise forbidden("Only Credit Analysts or Bank Managers may decide applications.")

    if is_override and not reason:                                          # FR-20, BR-04
        raise AppError(422, "OVERRIDE_REASON_REQUIRED", "This decision is an override. A written reason is mandatory.",
                       [{"field": "decision_reason", "message": r} for r in overrides])

    # Maker-checker (feature 3): a big override APPROVAL needs a second manager
    if is_override and outcome == "APPROVED" and approved_limit > routing["dual_approval_override_limit"]:
        req = ApprovalRequest(application_id=app.application_id, decision_stage=stage,
                              proposed_by_user_id=actor.user_id, proposed_outcome=outcome,
                              proposed_credit_limit=approved_limit, decision_reason=reason,
                              customer_explanation=customer_explanation.strip())
        db.add(req)
        change_state(db, app, AppStatus.PENDING_SECOND_APPROVAL, actor, "SECOND_APPROVAL_REQUESTED",
                     f"Override approval of {approved_limit:,.0f} exceeds "
                     f"{routing['dual_approval_override_limit']:,.0f}: waiting for a second manager")
        audit.log_event(db, "OVERRIDE_PROPOSED", f"Override proposed ({'; '.join(overrides)}). Reason: {reason}",
                        actor_user_id=actor.user_id, application_id=app.application_id)
        raise_alert(db, "SECOND_APPROVAL_NEEDED", f"Override approval of {approved_limit:,.0f} awaits a second "
                    "manager.", "WARNING", app.application_id)
        return {"result": "PENDING_SECOND_APPROVAL"}

    _finalise(db, app, stage, actor, outcome, approved_limit, is_override, reason, customer_explanation.strip(),
              assessment, actor)
    if is_override:
        audit.log_event(db, "OVERRIDE_RECORDED", f"Override ({'; '.join(overrides)}). Reason: {reason}",
                        actor_user_id=actor.user_id, application_id=app.application_id)
    return {"result": outcome}


def review_second_approval(db: Session, app: CreditApplication, actor: User, confirm: bool,
                           review_note: str | None) -> dict:
    """The checker: a DIFFERENT manager confirms or declines the pending override."""
    if app.application_status != AppStatus.PENDING_SECOND_APPROVAL:
        raise conflict("NO_PENDING_APPROVAL", "This application is not waiting for a second approval.")
    req = _pending_request(db, app)
    if req.proposed_by_user_id == actor.user_id:
        raise AppError(403, "SAME_MANAGER", "A different manager must review this override (four-eyes rule).")
    note = (review_note or "").strip() or None
    req.reviewed_by_user_id = actor.user_id
    req.reviewed_at = datetime.now(timezone.utc)
    req.review_note = note

    if confirm:
        req.request_status = "CONFIRMED"
        assessment, _, _ = routing_for(db, app)
        _finalise(db, app, req.decision_stage, req.proposed_by, req.proposed_outcome,
                  float(req.proposed_credit_limit), True, req.decision_reason, req.customer_explanation,
                  assessment, actor, second_approver=actor)
        audit.log_event(db, "OVERRIDE_RECORDED", f"Override confirmed by second manager. Reason: {req.decision_reason}",
                        actor_user_id=actor.user_id, application_id=app.application_id)
        return {"result": req.proposed_outcome}

    if not note:
        raise AppError(422, "REVIEW_NOTE_REQUIRED", "Explain why you are declining the override.")
    req.request_status = "DECLINED"
    back_to = AppStatus.UNDER_APPEAL if req.decision_stage == DecisionStage.APPEAL else AppStatus.UNDER_REVIEW
    change_state(db, app, back_to, actor, "SECOND_APPROVAL_DECLINED", f"Second manager declined the override: {note}")
    notify(db, req.proposed_by_user_id, app.application_id, "Override declined",
           f"{actor.full_name} declined your proposed override: {note}")
    return {"result": "DECLINED"}