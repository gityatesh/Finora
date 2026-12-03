"""Portfolio dashboard + CSV export (FR-30, FR-33, UC-05). Analysts and managers only."""
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.db import get_db
from app.models import CreditApplication, RoleName, User
from app.services import audit
from app.services.dashboard import (
    APPLICATION_COLUMNS, MAX_EXPORT_ROWS, application_rows, build_summary, summary_rows, to_csv,
)
from app.services.queries import build_application_query
from app.services.views import SYNTHETIC_NOTICE
from app.services.monitoring import build_model_monitoring

router = APIRouter(prefix="/dashboard", tags=["dashboard"])
STAFF = require_roles(RoleName.ANALYST, RoleName.MANAGER)


@router.get("/summary")
def summary(date_from: date | None = None, date_to: date | None = None,
            user: User = Depends(STAFF), db: Session = Depends(get_db)):
    """Counts by status, approval/rejection rates, pending queue and risk mix, optionally for a date window."""
    return {**build_summary(db, date_from, date_to), "notice": SYNTHETIC_NOTICE}


@router.get("/export.csv")
def export_csv(report: Literal["applications", "summary"] = "applications",
               status: str | None = None, date_from: date | None = None, date_to: date | None = None,
               risk_category: Literal["LOW", "MEDIUM", "HIGH"] | None = None,
               user: User = Depends(STAFF), db: Session = Depends(get_db)):
    """Downloads the filtered application list (or the dashboard numbers) as CSV, restricted fields removed.
    Every export is written to the audit log: who took data out, and how much."""
    if report == "summary":
        content = to_csv(["section", "key", "value"], summary_rows(build_summary(db, date_from, date_to)))
        count = 0
    else:
        q = build_application_query(status=status, date_from=date_from, date_to=date_to,
                                    risk_category=risk_category)
        rows = db.execute(q.order_by(func.coalesce(CreditApplication.submission_date, CreditApplication.updated_at).desc(),
                                     CreditApplication.application_id).limit(MAX_EXPORT_ROWS)).all()
        content = to_csv(APPLICATION_COLUMNS, application_rows(rows))
        count = len(rows)
    audit.log_event(db, "DATA_EXPORTED", f"{report} CSV export by {user.role_name.lower()} ({count} rows)",
                    actor_user_id=user.user_id)
    db.commit()
    name = f"finora_{report}_{datetime.now(timezone.utc):%Y%m%d}.csv"
    return Response(content, media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})

@router.get("/model-monitoring")
def model_monitoring(date_from: date | None = None, date_to: date | None = None,
                     user: User = Depends(require_roles(RoleName.MANAGER)), db: Session = Depends(get_db)):
    """Approval rate, risk mix, failures and manager-override rate per AI model version (Bank Managers only)."""
    return {**build_model_monitoring(db, date_from, date_to), "notice": SYNTHETIC_NOTICE}