"""FR-19, FR-20, feature 3: final decisions and the second-manager check.
Everything for one decision is committed together, or rolled back together (NFR-10)."""
import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.db import get_db
from app.models import RoleName, User
from app.routers.applications import get_staff_application
from app.routers.reviews import ensure_can_act
from app.schemas.reviews import DecisionIn, SecondApprovalIn
from app.services.decisions import record_decision, review_second_approval
from app.services.views import serialize_application_staff

router = APIRouter(prefix="/decisions", tags=["decisions"])


@router.post("/{application_id}/decide")
def decide(application_id: uuid.UUID, body: DecisionIn,
           user: User = Depends(require_roles(RoleName.ANALYST, RoleName.MANAGER)), db: Session = Depends(get_db)):
    app = get_staff_application(db, application_id)
    ensure_can_act(app, user)
    try:
        result = record_decision(db, app, user, body.outcome, body.approved_credit_limit,
                                 body.decision_reason, body.customer_explanation)
        db.commit()
    except Exception:
        db.rollback()       # nothing half-saved, ever
        raise
    return {**result, "application": serialize_application_staff(db, app, user)}


@router.post("/{application_id}/second-approval")
def second_approval(application_id: uuid.UUID, body: SecondApprovalIn,
                    user: User = Depends(require_roles(RoleName.MANAGER)), db: Session = Depends(get_db)):
    app = get_staff_application(db, application_id)
    try:
        result = review_second_approval(db, app, user, body.confirm, body.review_note)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {**result, "application": serialize_application_staff(db, app, user)}