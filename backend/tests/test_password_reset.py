"""Step 13 tests: password reset (feature 7) and the email outbox (feature 6)."""
import re

from sqlalchemy import select

from app.db import SessionLocal
from app.models.system import EmailOutbox
from app.services import mailer

API = "/api/v1"


def outbox():
    with SessionLocal() as db:
        return db.scalars(select(EmailOutbox).order_by(EmailOutbox.created_at)).all()


def forgot(client, email="analyst@finora.dev"):
    return client.post(f"{API}/auth/forgot-password", json={"email": email})


def token_from_outbox():
    return re.search(r"token=([\w\-]+)", outbox()[-1].body).group(1)


def login(client, password, email="analyst@finora.dev"):
    return client.post(f"{API}/auth/login", json={"email": email, "password": password})


def test_reset_flow_changes_the_password(client, h):
    assert forgot(client).status_code == 200
    token = token_from_outbox()
    r = client.post(f"{API}/auth/reset-password", json={"token": token, "new_password": "Brandnew123"})
    assert r.status_code == 200, r.text
    assert login(client, "Brandnew123").status_code == 200
    assert login(client, "Analyst@123").status_code == 401


def test_token_is_single_use(client, h):
    forgot(client)
    token = token_from_outbox()
    assert client.post(f"{API}/auth/reset-password", json={"token": token, "new_password": "Brandnew123"}).status_code == 200
    r = client.post(f"{API}/auth/reset-password", json={"token": token, "new_password": "Another1234"})
    assert r.status_code == 400 and r.json()["error_code"] == "INVALID_RESET_TOKEN"


def test_unknown_email_gets_the_same_answer_and_no_email(client, h):
    known, unknown = forgot(client), forgot(client, "nobody@finora.dev")
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert len(outbox()) == 1


def test_garbage_and_weak_passwords_are_rejected(client, h):
    assert client.post(f"{API}/auth/reset-password",
                       json={"token": "x" * 30, "new_password": "Brandnew123"}).status_code == 400
    forgot(client)
    assert client.post(f"{API}/auth/reset-password",
                       json={"token": token_from_outbox(), "new_password": "onlyletters"}).status_code == 422


def test_reset_clears_a_lockout(client, h):
    for _ in range(5):
        login(client, "bad")
    assert login(client, "Analyst@123").status_code == 403
    forgot(client)
    client.post(f"{API}/auth/reset-password", json={"token": token_from_outbox(), "new_password": "Brandnew123"})
    assert login(client, "Brandnew123").status_code == 200


class FakeSMTP:
    sent = []

    def __init__(self, *a, **k): pass
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def send_message(self, msg): FakeSMTP.sent.append(msg)


def test_worker_sends_queued_email(client, h, monkeypatch):
    FakeSMTP.sent = []
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)
    forgot(client)
    with SessionLocal() as db:
        assert mailer.send_pending_emails(db) == 1
    assert len(FakeSMTP.sent) == 1 and FakeSMTP.sent[0]["To"] == "analyst@finora.dev"
    assert outbox()[0].email_status == "SENT" and outbox()[0].sent_at is not None


def test_mail_server_down_keeps_the_email_for_retry(client, h, monkeypatch):
    def boom(*a, **k):
        raise ConnectionRefusedError("mail server down")
    monkeypatch.setattr(mailer.smtplib, "SMTP", boom)
    forgot(client)
    with SessionLocal() as db:
        assert mailer.send_pending_emails(db) == 0
    row = outbox()[0]
    assert row.email_status == "PENDING" and row.attempts == 1 and "down" in row.last_error