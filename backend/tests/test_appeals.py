"""Step 10 tests: customer appeals (feature 9): once only, rejected only, manager decides, appeal gets resolved."""
from tests.conftest import submit

API = "/api/v1"
REASON = "I have a new salary slip and my income is higher than what was assessed."
REJECT = {"outcome": "REJECTED", "customer_explanation": "Debt is too high compared with income.",
          "decision_reason": "Debt-to-income too high for this applicant."}
APPROVE = {"outcome": "APPROVED", "approved_credit_limit": 5000, "customer_explanation": "Approved after appeal.",
           "decision_reason": "New income evidence reviewed on appeal."}


def claim(client, headers, app_id):
    r = client.post(f"{API}/reviews/{app_id}/claim", headers=headers)
    assert r.status_code == 200, r.text


def decide(client, headers, app_id, body):
    return client.post(f"{API}/decisions/{app_id}/decide", headers=headers, json=body)


def rejected_application(client, h):
    """A customer application that a manager has rejected."""
    app_id = submit(client, h["customer"])
    claim(client, h["manager"], app_id)
    r = decide(client, h["manager"], app_id, REJECT)
    assert r.status_code == 200, r.text
    return app_id


def file_appeal(client, h, app_id, reason=REASON):
    return client.post(f"{API}/appeals/{app_id}", headers=h["customer"], json={"appeal_reason": reason})


def queue(client, h, status=None):
    url = f"{API}/appeals" + (f"?appeal_status={status}" if status else "")
    r = client.get(url, headers=h["manager"])
    assert r.status_code == 200, r.text
    return r.json()


def test_customer_can_appeal_a_rejection(client, h):
    app_id = rejected_application(client, h)
    r = file_appeal(client, h, app_id)
    assert r.status_code == 201, r.text
    q = queue(client, h)
    assert q["total"] == 1 and q["open_count"] == 1
    assert q["items"][0]["application_id"] == app_id and q["items"][0]["appeal_status"] == "OPEN"


def test_appeal_only_once(client, h):
    app_id = rejected_application(client, h)
    assert file_appeal(client, h, app_id).status_code == 201
    assert file_appeal(client, h, app_id).status_code == 409


def test_cannot_appeal_an_application_that_is_not_rejected(client, h):
    app_id = submit(client, h["customer"])
    assert file_appeal(client, h, app_id).status_code == 409


def test_appeal_reason_must_be_long_enough(client, h):
    app_id = rejected_application(client, h)
    assert file_appeal(client, h, app_id, reason="too short").status_code == 422
    assert file_appeal(client, h, app_id, reason="          ").status_code == 422


def test_only_manager_sees_the_queue_and_only_customer_files(client, h):
    app_id = rejected_application(client, h)
    assert client.get(f"{API}/appeals", headers=h["customer"]).status_code == 403
    assert client.get(f"{API}/appeals", headers=h["analyst"]).status_code == 403
    r = client.post(f"{API}/appeals/{app_id}", headers=h["manager"], json={"appeal_reason": REASON})
    assert r.status_code == 403


def test_manager_approving_the_appeal_marks_it_upheld(client, h):
    app_id = rejected_application(client, h)
    file_appeal(client, h, app_id)
    r = decide(client, h["manager"], app_id, APPROVE)
    assert r.status_code == 200, r.text
    assert r.json()["result"] in ("APPROVED", "PENDING_SECOND_APPROVAL")
    if r.json()["result"] == "APPROVED":
        item = queue(client, h)["items"][0]
        assert item["appeal_status"] == "UPHELD" and item["resolved_at"] is not None
        assert queue(client, h)["open_count"] == 0


def test_manager_rejecting_again_marks_the_appeal_denied(client, h):
    app_id = rejected_application(client, h)
    file_appeal(client, h, app_id)
    r = decide(client, h["manager"], app_id, REJECT)
    assert r.status_code == 200, r.text
    item = queue(client, h)["items"][0]
    assert item["appeal_status"] == "DENIED" and item["resolved_at"] is not None
    assert queue(client, h, "DENIED")["total"] == 1 and queue(client, h, "OPEN")["total"] == 0


def test_analyst_cannot_decide_an_appeal(client, h):
    app_id = rejected_application(client, h)
    file_appeal(client, h, app_id)
    assert decide(client, h["analyst"], app_id, REJECT).status_code == 403