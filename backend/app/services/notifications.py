"""In-app notifications (FR-31). Step 11 extends this to also queue an email."""
import uuid

from sqlalchemy.orm import Session

from app.models import Notification


def notify(db: Session, user_id: uuid.UUID, application_id: uuid.UUID | None, title: str, message: str) -> Notification:
    n = Notification(user_id=user_id, application_id=application_id, title=title, message=message)
    db.add(n)
    return n