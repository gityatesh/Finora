"""Email outbox (feature 6): requests QUEUE emails, the worker SENDS them (to Mailpit in dev)."""
import smtplib
from datetime import datetime, timezone
from email.message import EmailMessage

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.system import EmailOutbox

MAX_ATTEMPTS = 5


def queue_email(db: Session, to_address: str, subject: str, body: str) -> EmailOutbox:
    """Adds to the current transaction; the caller commits."""
    row = EmailOutbox(to_address=to_address, subject=subject, body=body)
    db.add(row)
    return row


def send_pending_emails(db: Session, limit: int = 20) -> int:
    rows = db.scalars(select(EmailOutbox).where(EmailOutbox.email_status == "PENDING")
                      .order_by(EmailOutbox.created_at).limit(limit)).all()
    sent = 0
    for row in rows:
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = settings.mail_from, row.to_address, row.subject
        msg.set_content(row.body)
        row.attempts += 1
        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=5) as smtp:
                smtp.send_message(msg)
            row.email_status, row.sent_at, row.last_error = "SENT", datetime.now(timezone.utc), None
            sent += 1
        except Exception as exc:                       # mail server down: retry later, give up after 5 tries
            row.last_error = str(exc)[:500]
            if row.attempts >= MAX_ATTEMPTS:
                row.email_status = "FAILED"
    db.commit()
    return sent