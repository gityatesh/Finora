"""Portfolio dashboard numbers (FR-30) and safe CSV building (FR-33).

All figures are computed by the database with GROUP BY, never by looping over rows in Python,
so they stay fast on 10,000 applications (NFR-03). Drafts are never counted.
"""
import csv
import io
from datetime import date, datetime, time, timezone

from sqlalchemy import func, literal_column, select
from sqlalchemy.orm import Session

from app.models import AppStatus, CreditApplication, Decision
from app.services.queries import LatestA, latest_assessment_subquery
from app.services.serializers import iso, num
from app.services.workflow import LABELS

RISK_TIERS = ("LOW", "MEDIUM", "HIGH", "UNASSESSED")
MAX_EXPORT_ROWS = 10_000


def _conditions(date_from: date | None, date_to: date | None) -> list:
    """WHERE parts shared by every dashboard query: no drafts, optional submission-date window."""
    conds = [CreditApplication.application_status != AppStatus.DRAFT]
    if date_from:
        conds.append(CreditApplication.submission_date >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
    if date_to:
        conds.append(CreditApplication.submission_date <= datetime.combine(date_to, time.max, tzinfo=timezone.utc))
    return conds


def _rate(part: int, whole: int) -> float | None:
    """part/whole rounded to 4 places, or None when nothing has been decided yet (avoids a fake 0%)."""
    return round(part / whole, 4) if whole else None


def build_summary(db: Session, date_from: date | None = None, date_to: date | None = None) -> dict:
    """The whole dashboard in one dict: status counts, approval rates, pending queue, risk mix, overrides."""
    conds = _conditions(date_from, date_to)

    # 1) applications per status (every status is present, even with 0)
    counted = dict(db.execute(select(CreditApplication.application_status, func.count())
                              .where(*conds).group_by(CreditApplication.application_status)).all())
    by_status = {s: counted.get(s, 0) for s in AppStatus.ALL if s != AppStatus.DRAFT}
    total = sum(by_status.values())

    # 2) approval / rejection rates are measured over FINISHED decisions only
    approved, rejected = by_status[AppStatus.APPROVED], by_status[AppStatus.REJECTED]
    decided = approved + rejected

    # 3) the pending queue = every case the bank is still working on
    pending_by_status = {s: by_status[s] for s in AppStatus.OPEN}
    awaiting_assignment = db.scalar(select(func.count()).select_from(CreditApplication).where(
        *conds, CreditApplication.application_status.in_(AppStatus.OPEN),
        CreditApplication.assigned_analyst_id.is_(None))) or 0

    # 4) risk tier of each application's LATEST assessment (failed/missing assessment = UNASSESSED)
    latest = latest_assessment_subquery()
    tier = func.coalesce(LatestA.risk_category, literal_column("'UNASSESSED'")).label("tier")
    tiers = dict(db.execute(
        select(tier, func.count()).select_from(CreditApplication)
        .outerjoin(latest, latest.c.application_id == CreditApplication.application_id)
        .outerjoin(LatestA, (LatestA.application_id == CreditApplication.application_id)
                   & (LatestA.assessed_at == latest.c.max_at))
        .where(*conds).group_by(tier)).all())
    risk_distribution = {t: tiers.get(t, 0) for t in RISK_TIERS}

    # 5) how many final decisions overrode the model or a rule
    overrides = db.scalar(select(func.count()).select_from(Decision)
                          .join(CreditApplication, CreditApplication.application_id == Decision.application_id)
                          .where(*conds, Decision.is_override.is_(True))) or 0

    return {
        "filters": {"date_from": date_from.isoformat() if date_from else None,
                    "date_to": date_to.isoformat() if date_to else None},
        "total_applications": total,
        "by_status": by_status,
        "status_labels": {s: LABELS[s] for s in by_status},
        "decisions": {"approved": approved, "rejected": rejected, "decided_total": decided,
                      "approval_rate": _rate(approved, decided), "rejection_rate": _rate(rejected, decided),
                      "overrides": overrides},
        "pending": {"total": sum(pending_by_status.values()), "by_status": pending_by_status,
                    "awaiting_assignment": awaiting_assignment},
        "risk_distribution": risk_distribution,
        "generated_at": iso(datetime.now(timezone.utc)),
    }


# ------------------------------------------------------------------ CSV
def safe_cell(value):
    """Stops 'CSV injection': a text starting with = + - @ would run as a formula when opened in Excel.
    (application_purpose is typed by customers, so it must be treated as hostile.)"""
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


def to_csv(header: list[str], rows: list[list]) -> str:
    """Builds a CSV string with every cell made formula-safe."""
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    for r in rows:
        w.writerow([safe_cell("" if v is None else v) for v in r])
    return buf.getvalue()


APPLICATION_COLUMNS = ["application_id", "status", "submitted_at", "requested_credit_limit", "application_purpose",
                       "customer_reference", "assessment_status", "risk_category", "risk_score", "recommendation"]


def application_rows(rows) -> list[list]:
    """Export rows. Restricted fields are NOT exported: customer name/email, income, debt, bureau data,
    notes and override reasons. Only the pseudonymous customer_reference identifies the person."""
    out = []
    for app, a, profile, _cust in rows:
        out.append([str(app.application_id), LABELS[app.application_status], iso(app.submission_date),
                    num(app.requested_credit_limit), app.application_purpose, profile.customer_reference,
                    a.assessment_status if a else None, a.risk_category if a else None,
                    num(a.risk_score) if a else None, a.recommendation if a else None])
    return out


def summary_rows(summary: dict) -> list[list]:
    """Flattens the dashboard dict into section,key,value lines for a CSV."""
    rows = [["overview", "total_applications", summary["total_applications"]]]
    rows += [["status", LABELS[s], n] for s, n in summary["by_status"].items()]
    rows += [["decisions", k, v] for k, v in summary["decisions"].items()]
    rows += [["pending", "total", summary["pending"]["total"]],
             ["pending", "awaiting_assignment", summary["pending"]["awaiting_assignment"]]]
    rows += [["risk_tier", t, n] for t, n in summary["risk_distribution"].items()]
    return rows