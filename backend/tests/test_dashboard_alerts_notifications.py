"""Step 9 tests: notifications (FR-31), alerts (FR-32), portfolio dashboard (FR-30) and CSV export (FR-33)."""
import csv
import io
import uuid

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Alert, AuditEvent
from tests.conftest import login, submit

API = "/api/v1"
APPROVE = {"outcome": "APPROVED", "approved_credit_limit": 30000, "customer_explanation": "Approved within policy."}
REJECT = {"outcome": "REJECTED", "customer_explanation": "Debt is too high compared with income.",
          "decision_reason": "Risk too high for this limit"}


def claim(client, headers, app_id):
    assert client.post(f"{API}/reviews/{app_id}/claim", headers=headers).status_code == 200


def decide(client, headers, app_id, body):
    return client.post(f"{API}/decisions/{app_id}/decide", headers=headers, json=body)


def audit_types():
    with SessionLocal() as db:
        return [e.event_type for e in db.scalars(select(AuditEvent).order_by(AuditEvent.sequence_number))]


def parse_csv(text):
    return list(csv.reader(io.StringIO(text)))


# =============================================================== notifications
def test_customer_notification_lifecycle(client, h):
    a1, a2 = submit(client, h["customer"]), submit(client, h["customer"])
    for a in (a1, a2):
        claim(client, h["analyst"], a)
        assert decide(client, h["analyst"], a, APPROVE).status_code == 200

    r = client.get(f"{API}/notifications", headers=h["customer"]).json()
    assert r["total"] == 2 and r["unread_count"] == 2
    assert all(n["is_read"] is False for n in r["items"])

    first = r["items"][0]["notification_id"]
    done = client.patch(f"{API}/notifications/{first}/read", headers=h["customer"])
    assert done.status_code == 200 and done.json()["is_read"] is True
    # marking the same one again is harmless
    assert client.patch(f"{API}/notifications/{first}/read", headers=h["customer"]).status_code == 200

    after = client.get(f"{API}/notifications?unread_only=true", headers=h["customer"]).json()
    assert after["total"] == 1 and after["unread_count"] == 1

    bulk = client.post(f"{API}/notifications/read-all", headers=h["customer"]).json()
    assert bulk["marked_read"] == 1 and bulk["unread_count"] == 0
    assert client.get(f"{API}/notifications?unread_only=true", headers=h["customer"]).json()["total"] == 0


def test_cannot_read_or_mark_someone_elses_notification(client, h):
    app_id = submit(client, h["customer"])
    claim(client, h["analyst"], app_id)
    decide(client, h["analyst"], app_id, APPROVE)
    nid = client.get(f"{API}/notifications", headers=h["customer"]).json()["items"][0]["notification_id"]

    # the analyst's own feed does not contain the customer's notification
    assert all(n["notification_id"] != nid for n in
               client.get(f"{API}/notifications", headers=h["analyst"]).json()["items"])
    # ...and marking it gives 404, not 403, so ids cannot be probed
    assert client.patch(f"{API}/notifications/{nid}/read", headers=h["analyst"]).status_code == 404
    # it is still unread for its real owner
    assert client.get(f"{API}/notifications?unread_only=true", headers=h["customer"]).json()["total"] == 1


def test_notifications_need_login_and_validate_paging(client, h):
    assert client.get(f"{API}/notifications").status_code == 401
    assert client.get(f"{API}/notifications?page_size=1000", headers=h["customer"]).status_code == 422
    assert client.get(f"{API}/notifications?page=0", headers=h["customer"]).status_code == 422
    r = client.get(f"{API}/notifications", headers=h["customer"]).json()
    assert r["items"] == [] and r["total"] == 0 and r["unread_count"] == 0


def test_notification_paging(client, h):
    ids = [submit(client, h["customer"]) for _ in range(3)]
    for a in ids:
        claim(client, h["analyst"], a)
        decide(client, h["analyst"], a, APPROVE)
    p1 = client.get(f"{API}/notifications?page=1&page_size=2", headers=h["customer"]).json()
    p2 = client.get(f"{API}/notifications?page=2&page_size=2", headers=h["customer"]).json()
    assert p1["total"] == 3 and len(p1["items"]) == 2 and len(p2["items"]) == 1
    seen = {n["notification_id"] for n in p1["items"]} | {n["notification_id"] for n in p2["items"]}
    assert len(seen) == 3        # no duplicates and nothing missing across pages


# =============================================================== alerts
def test_failed_assessment_raises_alert_that_staff_can_acknowledge(client, h, fake):
    fake.ai_mode = "error"
    app_id = submit(client, h["customer"])

    feed = client.get(f"{API}/alerts", headers=h["manager"]).json()
    types = {a["alert_type"] for a in feed["items"]}
    assert "ASSESSMENT_FAILED" in types and feed["open_count"] == feed["total"] >= 1
    alert = next(a for a in feed["items"] if a["alert_type"] == "ASSESSMENT_FAILED")
    assert alert["related_application_id"] == app_id and alert["severity"] == "CRITICAL"

    # an unassigned case is visible to analysts too
    assert any(a["alert_id"] == alert["alert_id"] for a in
               client.get(f"{API}/alerts", headers=h["analyst"]).json()["items"])

    ack = client.patch(f"{API}/alerts/{alert['alert_id']}/acknowledge", headers=h["analyst"])
    assert ack.status_code == 200 and ack.json()["alert_status"] == "ACKNOWLEDGED"
    assert "ALERT_ACKNOWLEDGED" in audit_types()

    # acknowledging twice is refused, and the filters see the change
    again = client.patch(f"{API}/alerts/{alert['alert_id']}/acknowledge", headers=h["manager"])
    assert again.status_code == 409 and again.json()["error_code"] == "ALERT_NOT_OPEN"
    acked = client.get(f"{API}/alerts?alert_status=ACKNOWLEDGED", headers=h["manager"]).json()
    assert [a["alert_id"] for a in acked["items"]] == [alert["alert_id"]]
    assert acked["open_count"] == feed["open_count"] - 1


def test_alert_filters_and_validation(client, h, fake):
    fake.risk = 0.9
    submit(client, h["customer"])                                   # high-risk -> WARNING alert
    fake.ai_mode = "error"
    submit(client, h["customer"])                                   # failed -> CRITICAL alert
    crit = client.get(f"{API}/alerts?severity=CRITICAL", headers=h["manager"]).json()
    warn = client.get(f"{API}/alerts?severity=WARNING", headers=h["manager"]).json()
    assert crit["total"] >= 1 and all(a["severity"] == "CRITICAL" for a in crit["items"])
    assert warn["total"] >= 1 and all(a["severity"] == "WARNING" for a in warn["items"])
    assert client.get(f"{API}/alerts?severity=BANANA", headers=h["manager"]).status_code == 422
    assert client.get(f"{API}/alerts?alert_status=NOPE", headers=h["manager"]).status_code == 422


def test_alerts_are_staff_only(client, h):
    assert client.get(f"{API}/alerts", headers=h["customer"]).status_code == 403
    assert client.get(f"{API}/alerts", headers=h["admin"]).status_code == 403
    assert client.get(f"{API}/alerts").status_code == 401
    assert client.patch(f"{API}/alerts/00000000-0000-0000-0000-000000000000/acknowledge",
                        headers=h["customer"]).status_code == 403


def test_unknown_alert_is_404(client, h):
    r = client.patch(f"{API}/alerts/00000000-0000-0000-0000-000000000000/acknowledge", headers=h["manager"])
    assert r.status_code == 404 and r.json()["error_code"] == "NOT_FOUND"


def test_analyst_cannot_see_alerts_of_another_analysts_case(client, h, fake):
    fake.ai_mode = "error"
    app_id = submit(client, h["customer"])
    claim(client, h["analyst"], app_id)                              # assigned to analyst 1
    other = login(client, "analyst2@finora.dev")

    mine = client.get(f"{API}/alerts", headers=h["analyst"]).json()
    theirs = client.get(f"{API}/alerts", headers=other).json()
    boss = client.get(f"{API}/alerts", headers=h["manager"]).json()
    assert any(a["related_application_id"] == app_id for a in mine["items"])
    assert not any(a["related_application_id"] == app_id for a in theirs["items"])
    assert any(a["related_application_id"] == app_id for a in boss["items"])

    target = next(a for a in boss["items"] if a["related_application_id"] == app_id)
    assert client.patch(f"{API}/alerts/{target['alert_id']}/acknowledge", headers=other).status_code == 404
    with SessionLocal() as db:       # still untouched
        assert db.get(Alert, uuid.UUID(target["alert_id"])).alert_status == "OPEN"


# =============================================================== dashboard
def test_empty_dashboard_has_zeros_and_no_fake_rates(client, h):
    d = client.get(f"{API}/dashboard/summary", headers=h["manager"]).json()
    assert d["total_applications"] == 0
    assert d["decisions"]["approval_rate"] is None and d["decisions"]["rejection_rate"] is None
    assert d["pending"]["total"] == 0 and d["pending"]["awaiting_assignment"] == 0
    assert d["risk_distribution"] == {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "UNASSESSED": 0}
    assert set(d["by_status"]) == {"SUBMITTED", "UNDER_REVIEW", "NEEDS_INFORMATION", "PENDING_SECOND_APPROVAL",
                                   "APPROVED", "REJECTED", "UNDER_APPEAL", "WITHDRAWN"}


def _portfolio(client, h, fake):
    """2 approved (LOW), 1 rejected (HIGH), 1 open and unassigned (MEDIUM), 1 open and claimed (LOW)."""
    ids = {}
    fake.risk = 0.10
    for key in ("ok1", "ok2"):
        ids[key] = submit(client, h["customer"])
        claim(client, h["analyst"], ids[key])
        assert decide(client, h["analyst"], ids[key], APPROVE).status_code == 200
    fake.risk = 0.90
    ids["bad"] = submit(client, h["customer"])
    claim(client, h["manager"], ids["bad"])
    assert decide(client, h["manager"], ids["bad"], REJECT).status_code == 200
    fake.risk = 0.40
    ids["open"] = submit(client, h["customer"])
    fake.risk = 0.10
    ids["claimed"] = submit(client, h["customer"])
    claim(client, h["analyst"], ids["claimed"])
    return ids


def test_dashboard_numbers_are_correct(client, h, fake):
    _portfolio(client, h, fake)
    d = client.get(f"{API}/dashboard/summary", headers=h["manager"]).json()
    assert d["total_applications"] == 5
    assert d["by_status"]["APPROVED"] == 2 and d["by_status"]["REJECTED"] == 1
    assert d["by_status"]["SUBMITTED"] == 1 and d["by_status"]["UNDER_REVIEW"] == 1
    assert d["decisions"]["decided_total"] == 3
    assert d["decisions"]["approval_rate"] == round(2 / 3, 4)
    assert d["decisions"]["rejection_rate"] == round(1 / 3, 4)
    assert d["pending"]["total"] == 2 and d["pending"]["awaiting_assignment"] == 1
    assert d["risk_distribution"] == {"LOW": 3, "MEDIUM": 1, "HIGH": 1, "UNASSESSED": 0}
    assert sum(d["by_status"].values()) == d["total_applications"] == sum(d["risk_distribution"].values())
    # the analyst may view it too (UC-05)
    assert client.get(f"{API}/dashboard/summary", headers=h["analyst"]).json()["total_applications"] == 5


def test_failed_assessment_counts_as_unassessed(client, h, fake):
    fake.ai_mode = "error"
    submit(client, h["customer"])
    d = client.get(f"{API}/dashboard/summary", headers=h["manager"]).json()
    assert d["risk_distribution"]["UNASSESSED"] == 1 and d["total_applications"] == 1


def test_drafts_are_never_counted(client, h):
    r = client.post(f"{API}/applications/draft", headers=h["customer"],
                    json={"requested_credit_limit": 20000, "application_purpose": "Maybe later"})
    assert r.status_code in (200, 201)
    d = client.get(f"{API}/dashboard/summary", headers=h["manager"]).json()
    assert d["total_applications"] == 0 and "DRAFT" not in d["by_status"]


def test_dashboard_date_window(client, h, fake):
    _portfolio(client, h, fake)
    future = client.get(f"{API}/dashboard/summary?date_from=2999-01-01", headers=h["manager"]).json()
    assert future["total_applications"] == 0 and future["decisions"]["approval_rate"] is None
    past = client.get(f"{API}/dashboard/summary?date_to=2000-01-01", headers=h["manager"]).json()
    assert past["total_applications"] == 0
    wide = client.get(f"{API}/dashboard/summary?date_from=2000-01-01&date_to=2999-01-01",
                      headers=h["manager"]).json()
    assert wide["total_applications"] == 5
    assert client.get(f"{API}/dashboard/summary?date_from=not-a-date", headers=h["manager"]).status_code == 422


def test_overrides_are_counted(client, h, fake):
    fake.risk = 0.90                                                # model says DECLINE
    app_id = submit(client, h["customer"])
    claim(client, h["manager"], app_id)
    r = decide(client, h["manager"], app_id, {**APPROVE, "decision_reason": "Collateral verified in branch"})
    assert r.status_code == 200
    d = client.get(f"{API}/dashboard/summary", headers=h["manager"]).json()
    assert d["decisions"]["overrides"] == 1


def test_dashboard_is_staff_only(client, h):
    for who in ("customer", "admin"):
        assert client.get(f"{API}/dashboard/summary", headers=h[who]).status_code == 403
        assert client.get(f"{API}/dashboard/export.csv", headers=h[who]).status_code == 403
    assert client.get(f"{API}/dashboard/summary").status_code == 401


# =============================================================== CSV export
def test_application_export_strips_restricted_fields(client, h, fake):
    _portfolio(client, h, fake)
    r = client.get(f"{API}/dashboard/export.csv", headers=h["analyst"])
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers["content-disposition"] and ".csv" in r.headers["content-disposition"]
    rows = parse_csv(r.text)
    assert rows[0] == ["application_id", "status", "submitted_at", "requested_credit_limit", "application_purpose",
                       "customer_reference", "assessment_status", "risk_category", "risk_score", "recommendation"]
    assert len(rows) == 6                                           # header + 5 applications
    for forbidden_text in ("customer@finora.dev", "Priya", "annual_income", "bureau", "SECRET", "Risk too high"):
        assert forbidden_text not in r.text
    assert all(row[5].startswith("CUST-") for row in rows[1:])               # only the pseudonymous reference


def test_export_respects_filters(client, h, fake):
    _portfolio(client, h, fake)
    only_approved = parse_csv(client.get(f"{API}/dashboard/export.csv?status=APPROVED", headers=h["manager"]).text)
    assert len(only_approved) == 3 and {row[1] for row in only_approved[1:]} == {"Approved"}
    high = parse_csv(client.get(f"{API}/dashboard/export.csv?risk_category=HIGH", headers=h["manager"]).text)
    assert len(high) == 2 and high[1][7] == "HIGH"
    none = parse_csv(client.get(f"{API}/dashboard/export.csv?date_from=2999-01-01", headers=h["manager"]).text)
    assert len(none) == 1                                           # header only


def test_export_blocks_csv_formula_injection(client, h):
    evil = '=HYPERLINK("http://evil.example","click")'
    client.post(f"{API}/applications", headers=h["customer"],
                json={"requested_credit_limit": 30000, "application_purpose": evil})
    rows = parse_csv(client.get(f"{API}/dashboard/export.csv", headers=h["manager"]).text)
    purpose = rows[1][4]
    assert purpose.startswith("'=") and not purpose.startswith("=")


def test_summary_export_and_audit_trail(client, h, fake):
    _portfolio(client, h, fake)
    r = client.get(f"{API}/dashboard/export.csv?report=summary", headers=h["manager"])
    rows = parse_csv(r.text)
    assert rows[0] == ["section", "key", "value"]
    flat = {(a, b): c for a, b, c in rows[1:]}
    assert flat[("overview", "total_applications")] == "5"
    assert flat[("status", "Approved")] == "2" and flat[("risk_tier", "LOW")] == "3"
    assert flat[("decisions", "approval_rate")] == str(round(2 / 3, 4))
    assert audit_types().count("DATA_EXPORTED") == 1               # every export is logged
    client.get(f"{API}/dashboard/export.csv", headers=h["manager"])
    assert audit_types().count("DATA_EXPORTED") == 2
    assert client.get(f"{API}/dashboard/export.csv?report=bogus", headers=h["manager"]).status_code == 422