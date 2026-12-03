"""Staff alerts (FR-32): assessment failures, high-risk cases, second approvals, SLA breaches (Step 12).

Managers see every alert. An analyst sees alerts that are not tied to a case, or tied to a case that is
unassigned or assigned to THEM, so they cannot read other analysts' cases through the alert feed (RBAC Condition 3).
"""
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.core.errors import conflict, not_found
from app.db import get_db
from app.models import Alert, CreditApplication, RoleName, User
from app.services import audit
from app.services.serializers import iso

router = APIRouter(prefix="/alerts", tags=["alerts"])
STAFF = require_roles(RoleName.ANALYST, RoleName.MANAGER)


def serialize_alert(a: Alert) -> dict:
    """Turns one alert row into a JSON-safe dict."""
    return {"alert_id": str(a.alert_id), "alert_type": a.alert_type, "message": a.message, "severity": a.severity,
            "alert_status": a.alert_status,
            "related_application_id": str(a.related_application_id) if a.related_application_id else None,
            "created_at": iso(a.created_at)}


def visible_alerts(user: User) -> Select:
    """The alerts this user may see (managers: all; analysts: not-case, unassigned or their own cases)."""
    q = select(Alert).outerjoin(CreditApplication, CreditApplication.application_id == Alert.related_application_id)
    if user.role_name == RoleName.ANALYST:
        q = q.where(or_(Alert.related_application_id.is_(None),
                        CreditApplication.assigned_analyst_id.is_(None),
                        CreditApplication.assigned_analyst_id == user.user_id))
    return q


@router.get("")
def list_alerts(alert_status: Literal["OPEN", "ACKNOWLEDGED", "RESOLVED"] | None = None,
                severity: Literal["INFO", "WARNING", "CRITICAL"] | None = None,
                page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
                user: User = Depends(STAFF), db: Session = Depends(get_db)):
    """Alerts newest first, with optional status/severity filters and the number still open."""
    base = visible_alerts(user)
    q = base
    if alert_status:
        q = q.where(Alert.alert_status == alert_status)
    if severity:
        q = q.where(Alert.severity == severity)
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(Alert.created_at.desc(), Alert.alert_id)
                      .limit(page_size).offset((page - 1) * page_size)).all()
    open_count = db.scalar(select(func.count()).select_from(base.where(Alert.alert_status == "OPEN").subquery()))
    return {"items": [serialize_alert(a) for a in rows], "total": total, "open_count": open_count,
            "page": page, "page_size": page_size}


@router.patch("/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: uuid.UUID, user: User = Depends(STAFF), db: Session = Depends(get_db)):
    """OPEN -> ACKNOWLEDGED. Who did it and when is written to the tamper-proof audit log."""
    alert = db.scalars(visible_alerts(user).where(Alert.alert_id == alert_id)).first()
    if alert is None:
        raise not_found("Alert")        # also hides alerts this analyst may not see
    if alert.alert_status != "OPEN":
        raise conflict("ALERT_NOT_OPEN", f"This alert is already {alert.alert_status.lower()}.")
    alert.alert_status = "ACKNOWLEDGED"
    audit.log_event(db, "ALERT_ACKNOWLEDGED", f"{alert.alert_type} alert acknowledged",
                    actor_user_id=user.user_id, application_id=alert.related_application_id)
    db.commit()
    return serialize_alert(alert)