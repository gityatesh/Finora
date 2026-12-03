"""In-app notifications (FR-31). Every signed-in user sees ONLY their own."""
import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.errors import not_found
from app.db import get_db
from app.models import Notification, User
from app.services.serializers import iso

router = APIRouter(prefix="/notifications", tags=["notifications"])


def serialize_notification(n: Notification) -> dict:
    """Turns one notification row into a JSON-safe dict."""
    return {"notification_id": str(n.notification_id),
            "application_id": str(n.application_id) if n.application_id else None,
            "title": n.title, "message": n.message, "is_read": n.is_read, "created_at": iso(n.created_at)}


def _unread_count(db: Session, user: User) -> int:
    """How many unread notifications this user has (for the bell badge)."""
    return db.scalar(select(func.count()).select_from(Notification)
                     .where(Notification.user_id == user.user_id, Notification.is_read.is_(False))) or 0


@router.get("")
def list_notifications(unread_only: bool = False, page: int = Query(1, ge=1),
                       page_size: int = Query(25, ge=1, le=100),
                       user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Newest first, paginated; the response also carries the unread count for the bell badge."""
    q = select(Notification).where(Notification.user_id == user.user_id)
    if unread_only:
        q = q.where(Notification.is_read.is_(False))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(Notification.created_at.desc(), Notification.notification_id)
                      .limit(page_size).offset((page - 1) * page_size)).all()
    return {"items": [serialize_notification(n) for n in rows], "total": total,
            "unread_count": _unread_count(db, user), "page": page, "page_size": page_size}


@router.patch("/{notification_id}/read")
def mark_read(notification_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Marks one of YOUR notifications as read. Someone else's id gives 404 (cannot be probed)."""
    n = db.get(Notification, notification_id)
    if n is None or n.user_id != user.user_id:
        raise not_found("Notification")
    if not n.is_read:
        n.is_read = True
        db.commit()
    return serialize_notification(n)


@router.post("/read-all")
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Marks every unread notification of yours as read in one go."""
    result = db.execute(update(Notification)
                        .where(Notification.user_id == user.user_id, Notification.is_read.is_(False))
                        .values(is_read=True))
    db.commit()
    return {"marked_read": result.rowcount, "unread_count": 0}