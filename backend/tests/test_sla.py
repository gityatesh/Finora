"""Step 11 tests: background SLA check (feature 8)."""
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Alert, AppStatus, CreditApplication
from app.worker import check_sla_breaches
from tests.conftest import submit


def make_waiting(app_id: str, status: str, hours_ago: int):
    """Put an application into `status` and pretend it has been there for `hours_ago` hours."""
    with SessionLocal() as db:
        app = db.get(CreditApplication, uuid.UUID(app_id))
        app.application_status = status
        app.updated_at = datetime.now(timezone.utc) - timedelta(hours=hours_ago)
        db.commit()


def run_check() -> int:
    with SessionLocal() as db:
        return check_sla_breaches(db)


def sla_alerts():
    with SessionLocal() as db:
        return db.scalars(select(Alert).where(Alert.alert_type == "SLA_BREACH")).all()


def test_old_pending_application_raises_one_alert(client, h):
    app_id = submit(client, h["customer"])
    make_waiting(app_id, AppStatus.UNDER_REVIEW, hours_ago=72)       # rule limit is 48 hours
    assert run_check() == 1
    alerts = sla_alerts()
    assert len(alerts) == 1 and str(alerts[0].related_application_id) == app_id
    assert alerts[0].severity == "WARNING" and alerts[0].alert_status == "OPEN"


def test_same_application_is_not_alerted_twice(client, h):
    app_id = submit(client, h["customer"])
    make_waiting(app_id, AppStatus.UNDER_REVIEW, hours_ago=72)
    assert run_check() == 1
    assert run_check() == 0
    assert len(sla_alerts()) == 1


def test_recent_application_is_not_alerted(client, h):
    app_id = submit(client, h["customer"])
    make_waiting(app_id, AppStatus.UNDER_REVIEW, hours_ago=1)
    assert run_check() == 0
    assert sla_alerts() == []


def test_decided_application_is_not_alerted(client, h):
    app_id = submit(client, h["customer"])
    make_waiting(app_id, AppStatus.APPROVED, hours_ago=500)
    assert run_check() == 0
    assert sla_alerts() == []


def test_waiting_for_second_manager_also_counts(client, h):
    app_id = submit(client, h["customer"])
    make_waiting(app_id, AppStatus.PENDING_SECOND_APPROVAL, hours_ago=72)
    assert run_check() == 1