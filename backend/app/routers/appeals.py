"""Appeals (feature 9): a rejected customer may appeal ONCE; a Bank Manager decides it.

Customer files  ->  Rejected becomes Under Appeal  ->  a manager decides through the normal
/decisions/{id}/decide endpoint (stage APPEAL)  ->  the appeal is marked UPHELD or DENIED (services/decisions.py).
"""
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.core.errors import conflict
from app.db import get_db
from app.models import (
    AccountStatus, Appeal, AppStatus, CreditApplication, CustomerProfile, Role, RoleName, User,
)
from app.routers.applications import active_config, get_own_application
from app.schemas.appeals import AppealIn
from app.services.alerts import raise_alert
from app.services.notifications import notify
from app.services.serializers import iso, num
from app.services.views import serialize_application_customer
from app.services.workflow import LABELS, change_state

router = APIRouter(prefix="/appeals", tags=["appeals"])


@router.post("/{application_id}", status_code=201)
def file_appeal(application_id: uuid.UUID, body: AppealIn, user: User = Depends(require_roles(RoleName.CUSTOMER)),
                db: Session = Depends(get_db)):
    """Customer appeals a rejection, once, with a reason. The case moves to Under Appeal for a manager."""
    app = get_own_application(db, user, application_id)          # someone else's application -> 404
    if db.scalars(select(Appeal).where(Appeal.application_id == app.application_id)).first():
        raise conflict("APPEAL_ALREADY_FILED", "This application has already been appealed. "
                                               "An application can be appealed only once.")
    if app.application_status != AppStatus.REJECTED:
        raise conflict("APPEAL_NOT_ALLOWED", "Only a rejected application can be appealed.")

    db.add(Appeal(application_id=app.application_id, appeal_reason=body.appeal_reason))
    change_state(db, app, AppStatus.UNDER_APPEAL, user, "APPEAL_FILED", "Customer appealed the rejection")
    raise_alert(db, "APPEAL_FILED", "A customer appealed a rejection. A Bank Manager must review it.",
                "WARNING", app.application_id)
    # role_name is a Python property on User, not a column, so go through the roles table
    managers = db.scalars(select(User).join(Role, Role.role_id == User.role_id)
                          .where(Role.role_name == RoleName.MANAGER,
                                 User.account_status == AccountStatus.ACTIVE)).all()
    for m in managers:
        notify(db, m.user_id, app.application_id, "Appeal to review", "A customer appealed a rejected application.")
    notify(db, user.user_id, app.application_id, "Appeal received",
           "Your appeal was received. A Bank Manager will review it.")
    try:
        db.commit()
    except IntegrityError:               # two clicks at the same moment: the database allows only one appeal
        db.rollback()
        raise conflict("APPEAL_ALREADY_FILED", "This application has already been appealed.")
    return serialize_application_customer(db, app, active_config(db))


@router.get("")
def list_appeals(appeal_status: Literal["OPEN", "UPHELD", "DENIED"] | None = None,
                 page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
                 user: User = Depends(require_roles(RoleName.MANAGER)), db: Session = Depends(get_db)):
    """The managers' appeals queue, newest first, with how many are still open."""
    where = [Appeal.appeal_status == appeal_status] if appeal_status else []
    total = db.scalar(select(func.count()).select_from(Appeal).where(*where))
    open_count = db.scalar(select(func.count()).select_from(Appeal).where(Appeal.appeal_status == "OPEN"))
    rows = db.execute(
        select(Appeal, CreditApplication, CustomerProfile, User)
        .join(CreditApplication, CreditApplication.application_id == Appeal.application_id)
        .join(CustomerProfile, CustomerProfile.customer_profile_id == CreditApplication.customer_profile_id)
        .join(User, User.user_id == CustomerProfile.user_id)
        .where(*where).order_by(Appeal.submitted_at.desc(), Appeal.appeal_id)
        .limit(page_size).offset((page - 1) * page_size)).all()
    items = [{"appeal_id": str(a.appeal_id), "application_id": str(app.application_id),
              "appeal_status": a.appeal_status, "appeal_reason": a.appeal_reason,
              "submitted_at": iso(a.submitted_at), "resolved_at": iso(a.resolved_at),
              "application_status": app.application_status, "status_label": LABELS[app.application_status],
              "requested_credit_limit": num(app.requested_credit_limit),
              "customer_name": cust.full_name, "customer_reference": profile.customer_reference}
             for a, app, profile, cust in rows]
    return {"items": items, "total": total, "open_count": open_count, "page": page, "page_size": page_size}