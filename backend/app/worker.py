"""Background worker (features 6 and 8): SLA checks and email sending.
Runs as its OWN container so each job runs exactly once (the backend runs 2 processes)."""
import logging
from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.blocking import BlockingScheduler
from sqlalchemy import select

from app.db import SessionLocal
from app.models import Alert, AppStatus, CreditApplication
from app.routers.applications import active_config
from app.services.alerts import raise_alert
from app.services.mailer import send_pending_emails

log = logging.getLogger("worker")
PENDING = (AppStatus.UNDER_REVIEW, AppStatus.UNDER_APPEAL, AppStatus.PENDING_SECOND_APPROVAL)
CHECK_EVERY_MINUTES = 5
EMAIL_EVERY_SECONDS = 10


def check_sla_breaches(db, now: datetime | None = None) -> int:
    """Raise ONE SLA_BREACH alert per application that has waited longer than the rule allows."""
    cfg = active_config(db)
    if not cfg:
        return 0
    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=int(cfg["sla_pending_hours"]))
    stale = db.scalars(select(CreditApplication).where(
        CreditApplication.application_status.in_(PENDING), CreditApplication.updated_at < cutoff)).all()
    raised = 0
    for app in stale:
        already = db.scalars(select(Alert).where(Alert.alert_type == "SLA_BREACH",
                                                 Alert.related_application_id == app.application_id)).first()
        if already:
            continue
        raise_alert(db, "SLA_BREACH",
                    f"Application has waited more than {cfg['sla_pending_hours']} hours in "
                    f"'{app.application_status}'.", "WARNING", app.application_id)
        raised += 1
    db.commit()
    return raised


def run_job():
    with SessionLocal() as db:
        try:
            n = check_sla_breaches(db)
            log.info("SLA check done: %s new alert(s)", n)
        except Exception:
            db.rollback()
            log.exception("SLA check failed")


def run_email_job():
    with SessionLocal() as db:
        try:
            n = send_pending_emails(db)
            if n:
                log.info("Sent %s email(s)", n)
        except Exception:
            db.rollback()
            log.exception("Email job failed")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_job()                                   # once at start-up
    scheduler = BlockingScheduler()
    scheduler.add_job(run_job, "interval", minutes=CHECK_EVERY_MINUTES)
    scheduler.add_job(run_email_job, "interval", seconds=EMAIL_EVERY_SECONDS)
    log.info("Worker started: SLA check every %s min, emails every %s s", CHECK_EVERY_MINUTES, EMAIL_EVERY_SECONDS)
    scheduler.start()