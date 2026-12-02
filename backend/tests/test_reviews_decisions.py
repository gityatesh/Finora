"""Step 8 tests: reviews (FR-15, 17, 18, 22), decisions + overrides (FR-19, 20, BR-04, 05),
maker-checker (feature 3) and atomicity (NFR-10)."""
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.db import SessionLocal
from app.main import app as fastapi_app
from app.models import AuditEvent, CreditApplication, Decision, Notification
from app.services import decisions as decisions_module
from tests.conftest import login, submit

API = "/api/v1"
APPROVE = {"outcome": "APPROVED", "approved_credit_limit": 30000, "customer_explanation": "Approved within policy."}
REJECT = {"outcome": "REJECTED", "customer_explanation": "Debt is too high compared with income."}


def claim(client, headers, app_id):
    r = client.post(f"{API}/reviews/{app_id}/claim", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def decide(client, headers, app_id, body):
    return client.post(f"{API}/decisions/{app_id}/decide", headers=headers, json=body)


def events(app_id):
    with SessionLocal() as db:
        return [e.event_type for e in db.scalars(select(AuditEvent).where(AuditEvent.application_id == app_id)
                                                 .order_by(AuditEvent.sequence_number))]


# ---------------- reviews ----------------
def test_claim_assigns_analyst_and_only_once(client, h):
    app_id = submit(client, h["customer"])
    d = claim(client, h["analyst"], app_id)
    assert d["application_status"] == "UNDER_REVIEW" and d["assigned_analyst"]["email"] == "analyst@finora.dev"
    assert client.post(f"{API}/reviews/{app_id}/claim", headers=h["manager"]).status_code == 409


def test_other_analyst_cannot_touch_my_case(client, h):
    app_id = submit(client, h["customer"])
    claim(client, h["analyst"], app_id)
    other = login(client, "analyst2@finora.dev")
    r = client.post(f"{API}/reviews/{app_id}/notes", headers=other, json={"note_text": "hi"})
    assert r.status_code == 403


def test_manager_assigns_and_reassigns_with_history(client, h):
    app_id = submit(client, h["customer"])
    analysts = {a["email"]: a["user_id"] for a in client.get(f"{API}/admin/analysts", headers=h["manager"]).json()}
    r = client.post(f"{API}/reviews/{app_id}/assign", headers=h["manager"],
                    json={"analyst_user_id": analysts["analyst@finora.dev"]})
    assert r.json()["application_status"] == "UNDER_REVIEW"
    r = client.post(f"{API}/reviews/{app_id}/assign", headers=h["manager"],
                    json={"analyst_user_id": analysts["analyst2@finora.dev"]})
    assert [a["assignment_status"] for a in r.json()["assignments"]] == ["REASSIGNED", "ACTIVE"]
    assert client.post(f"{API}/reviews/{app_id}/assign", headers=h["analyst"],
                       json={"analyst_user_id": analysts["analyst@finora.dev"]}).status_code == 403


def test_information_loop(client, h):
    app_id = submit(client, h["customer"])
    claim(client, h["analyst"], app_id)
    client.post(f"{API}/reviews/{app_id}/notes", headers=h["analyst"], json={"note_text": "SECRET NOTE"})
    r = client.post(f"{API}/reviews/{app_id}/request-info", headers=h["analyst"],
                    json={"message": "Please confirm your monthly rent."})
    assert r.json()["application_status"] == "NEEDS_INFORMATION"

    view = client.get(f"{API}/applications/{app_id}", headers=h["customer"]).json()
    assert view["info_requests"][0]["message"] == "Please confirm your monthly rent."
    assert "SECRET NOTE" not in str(view)                                   # internal notes stay internal

    r = client.post(f"{API}/applications/{app_id}/submit-info", headers=h["customer"],
                    json={"customer_response_note": "Rent is 15,000 a month."})
    assert r.json()["application_status"] == "UNDER_REVIEW"
    assert client.post(f"{API}/applications/{app_id}/submit-info", headers=h["customer"],
                       json={"customer_response_note": "again"}).status_code == 409


def test_customer_can_withdraw_while_info_is_requested(client, h):
    app_id = submit(client, h["customer"])
    claim(client, h["analyst"], app_id)
    client.post(f"{API}/reviews/{app_id}/request-info", headers=h["analyst"], json={"message": "Send payslips"})
    r = client.post(f"{API}/applications/{app_id}/withdraw", headers=h["customer"])
    assert r.json()["application_status"] == "WITHDRAWN"


def test_reassessment_keeps_history_and_uses_new_rule_version(client, h, fake):
    fake.ai_mode = "error"
    app_id = submit(client, h["customer"])
    fake.ai_mode = "ok"
    rule = client.get(f"{API}/rules", headers=h["admin"]).json()[0]
    client.put(f"{API}/rules/{rule['rule_id']}", headers=h["admin"], json={
        "rule_configuration": {**rule["latest_version"]["rule_configuration"], "min_bureau_score": 700}})
    claim(client, h["analyst"], app_id)
    d = client.post(f"{API}/reviews/{app_id}/reassess", headers=h["analyst"]).json()
    assert [a["assessment_status"] for a in d["assessments"]] == ["COMPLETED", "FAILED"]
    assert len(d["bureau_reports"]) == 2
    assert d["routing"]["rule_version_number"] == 2


def test_recommend_is_advice_only(client, h):
    app_id = submit(client, h["customer"], 120000)
    claim(client, h["analyst"], app_id)
    d = client.post(f"{API}/reviews/{app_id}/recommend", headers=h["analyst"],
                    json={"recommendation": "APPROVE", "note": "Stable salary"}).json()
    assert d["application_status"] == "UNDER_REVIEW"
    assert d["review_notes"][-1]["note_text"].startswith("ANALYST RECOMMENDATION: APPROVE")
    assert client.post(f"{API}/reviews/{app_id}/recommend", headers=h["manager"],
                       json={"recommendation": "APPROVE", "note": "x y z"}).status_code == 403


# ---------------- decisions ----------------
def test_analyst_decides_small_safe_case(client, h):
    app_id = submit(client, h["customer"], 30000)
    claim(client, h["analyst"], app_id)
    r = decide(client, h["analyst"], app_id, APPROVE)
    assert r.status_code == 200 and r.json()["result"] == "APPROVED"
    d = r.json()["application"]["decisions"][0]
    assert d["is_override"] is False and d["approved_credit_limit"] == 30000
    with SessionLocal() as db:
        titles = [n.title for n in db.scalars(select(Notification)).all()]
    assert "Application approved" in titles


def test_analyst_blocked_above_ceiling_and_from_overrides(client, h, fake):
    app_id = submit(client, h["customer"], 120000)
    claim(client, h["analyst"], app_id)
    r = decide(client, h["analyst"], app_id, {**APPROVE, "approved_credit_limit": 120000})
    assert r.status_code == 403 and r.json()["error_code"] == "ANALYST_NOT_AUTHORISED"

    fake.recommended_ratio = 0.5
    app2 = submit(client, h["customer"], 40000)
    claim(client, h["analyst"], app2)
    r = decide(client, h["analyst"], app2, {**APPROVE, "approved_credit_limit": 40000, "decision_reason": "I think so"})
    assert r.status_code == 403 and r.json()["error_code"] == "OVERRIDE_REQUIRES_MANAGER"
    assert decide(client, h["analyst"], app2, {**APPROVE, "approved_credit_limit": 20000}).status_code == 200


def test_rejecting_against_an_approve_recommendation_is_an_override(client, h):
    app_id = submit(client, h["customer"])
    claim(client, h["manager"], app_id)
    r = decide(client, h["manager"], app_id, REJECT)
    assert r.status_code == 422 and r.json()["error_code"] == "OVERRIDE_REASON_REQUIRED"
    r = decide(client, h["manager"], app_id, {**REJECT, "decision_reason": "Fraud check failed"})
    assert r.json()["application"]["decisions"][0]["is_override"] is True


def test_manager_override_needs_a_real_reason_and_is_audited(client, h, fake):
    fake.risk = 0.9                                     # DECLINE recommendation
    app_id = submit(client, h["customer"], 30000)
    claim(client, h["manager"], app_id)
    for reason in (None, "   "):
        r = decide(client, h["manager"], app_id, {**APPROVE, "decision_reason": reason})
        assert r.status_code == 422 and r.json()["error_code"] == "OVERRIDE_REASON_REQUIRED"
    r = decide(client, h["manager"], app_id, {**APPROVE, "decision_reason": "Collateral verified in branch"})
    assert r.json()["application"]["decisions"][0]["is_override"] is True
    assert "OVERRIDE_RECORDED" in events(app_id)
    customer_view = str(client.get(f"{API}/applications/{app_id}", headers=h["customer"]).json())
    assert "Collateral verified" not in customer_view and "is_override" not in customer_view


def test_decisions_only_from_review_states(client, h):
    app_id = submit(client, h["customer"])
    r = decide(client, h["manager"], app_id, APPROVE)
    assert r.status_code == 409 and r.json()["error_code"] == "INVALID_STATE_TRANSITION"


def test_approved_limit_rules_and_no_double_decision(client, h):
    app_id = submit(client, h["customer"], 30000)
    claim(client, h["manager"], app_id)
    assert decide(client, h["manager"], app_id, {**APPROVE, "approved_credit_limit": None}).status_code == 422
    assert decide(client, h["manager"], app_id, {**APPROVE, "approved_credit_limit": 90000}).json()[
        "error_code"] == "APPROVED_LIMIT_TOO_HIGH"
    assert decide(client, h["manager"], app_id, APPROVE).status_code == 200
    assert decide(client, h["manager"], app_id, REJECT).status_code == 409


def test_customers_and_admins_cannot_decide(client, h):
    app_id = submit(client, h["customer"])
    for role in ("customer", "admin"):
        assert decide(client, h[role], app_id, APPROVE).status_code == 403


# ---------------- maker-checker ----------------
def big_override_case(client, h, fake):
    fake.recommended_ratio = 0.5                         # AI recommends 4,00,000 of 8,00,000
    app_id = submit(client, h["customer"], 800000)
    claim(client, h["manager"], app_id)
    r = decide(client, h["manager"], app_id, {**APPROVE, "approved_credit_limit": 700000,
                                              "decision_reason": "Long relationship, collateral held"})
    assert r.status_code == 200 and r.json()["result"] == "PENDING_SECOND_APPROVAL"
    return app_id


def test_big_override_waits_for_a_second_manager(client, h, fake):
    app_id = big_override_case(client, h, fake)
    d = client.get(f"{API}/applications/{app_id}", headers=h["manager2"]).json()
    assert d["application_status"] == "PENDING_SECOND_APPROVAL" and d["decisions"] == []
    assert d["pending_second_approval"]["proposed_credit_limit"] == 700000
    assert d["permissions"]["can_confirm_second_approval"] is True

    same = client.post(f"{API}/decisions/{app_id}/second-approval", headers=h["manager"], json={"confirm": True})
    assert same.status_code == 403 and same.json()["error_code"] == "SAME_MANAGER"      # four-eyes rule
    assert decide(client, h["manager"], app_id, APPROVE).json()["error_code"] == "SECOND_APPROVAL_PENDING"

    r = client.post(f"{API}/decisions/{app_id}/second-approval", headers=h["manager2"], json={"confirm": True})
    final = r.json()["application"]
    assert final["application_status"] == "APPROVED"
    dec = final["decisions"][0]
    assert dec["is_override"] and dec["decided_by"]["email"] == "manager@finora.dev"
    assert dec["second_approver"]["email"] == "manager2@finora.dev"


def test_second_manager_can_decline_with_a_note(client, h, fake):
    app_id = big_override_case(client, h, fake)
    r = client.post(f"{API}/decisions/{app_id}/second-approval", headers=h["manager2"], json={"confirm": False})
    assert r.status_code == 422 and r.json()["error_code"] == "REVIEW_NOTE_REQUIRED"
    r = client.post(f"{API}/decisions/{app_id}/second-approval", headers=h["manager2"],
                    json={"confirm": False, "review_note": "Collateral not documented"})
    assert r.json()["application"]["application_status"] == "UNDER_REVIEW"
    # the first manager can now take a different decision
    assert decide(client, h["manager"], app_id, {**APPROVE, "approved_credit_limit": 400000}).status_code == 200


def test_small_override_does_not_need_second_manager(client, h, fake):
    fake.recommended_ratio = 0.5
    app_id = submit(client, h["customer"], 300000)
    claim(client, h["manager"], app_id)
    r = decide(client, h["manager"], app_id, {**APPROVE, "approved_credit_limit": 250000,
                                              "decision_reason": "Verified bonus income"})
    assert r.json()["result"] == "APPROVED"


# ---------------- atomicity ----------------
def test_decision_is_all_or_nothing(client, h, monkeypatch):
    app_id = submit(client, h["customer"])
    claim(client, h["manager"], app_id)

    def crash(*a, **k):
        raise RuntimeError("notification system down")
    monkeypatch.setattr(decisions_module, "notify", crash)
    r = decide(TestClient(fastapi_app, raise_server_exceptions=False), h["manager"], app_id, APPROVE)
    assert r.status_code == 500 and "notification system" not in r.text
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Decision)) == 0
        assert db.get(CreditApplication, app_id).application_status == "UNDER_REVIEW"