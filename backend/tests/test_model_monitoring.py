"""Step 14 tests: model monitoring (feature 12)."""
from tests.conftest import submit

API = "/api/v1"
URL = f"{API}/dashboard/model-monitoring"
REJECT = {"outcome": "REJECTED", "customer_explanation": "Debt is too high compared with income.",
          "decision_reason": "Debt-to-income too high for this applicant."}


def test_empty_when_nothing_assessed(client, h):
    r = client.get(URL, headers=h["manager"])
    assert r.status_code == 200 and r.json()["models"] == []


def test_counts_assessments_and_decisions_per_model_version(client, h):
    app_id = submit(client, h["customer"])
    assert client.post(f"{API}/reviews/{app_id}/claim", headers=h["manager"]).status_code == 200
    assert client.post(f"{API}/decisions/{app_id}/decide", headers=h["manager"], json=REJECT).status_code == 200
    models = client.get(URL, headers=h["manager"]).json()["models"]
    assert len(models) >= 1
    m = models[0]
    assert m["assessments"] >= 1 and m["model_version"]
    assert m["decided"] == 1 and m["rejected"] == 1 and m["approved"] == 0
    assert m["approval_rate_pct"] == 0.0
    assert m["daily_assessments"] and m["daily_assessments"][0]["count"] >= 1


def test_future_date_window_is_empty(client, h):
    submit(client, h["customer"])
    r = client.get(f"{URL}?date_from=2999-01-01", headers=h["manager"])
    assert r.status_code == 200 and r.json()["models"] == []


def test_only_managers_may_see_monitoring(client, h):
    assert client.get(URL, headers=h["analyst"]).status_code == 403
    assert client.get(URL, headers=h["customer"]).status_code == 403