"""Staff review actions (FR-15, FR-17, FR-18, FR-22): claim, assign, notes, request info, reassess, recommend."""
import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.core.errors import AppError, conflict, forbidden
from app.db import get_db
from app.models import AccountStatus, AppStatus, Assignment, CreditApplication, ReviewNote, RoleName, User
from app.routers.applications import get_staff_application
from app.schemas.reviews import AssignIn, InfoRequestIn, NoteIn, RecommendIn
from app.services import audit
from app.services.notifications import notify
from app.services.views import serialize_application_staff
from app.services.workflow import change_state, run_assessment

router = APIRouter(prefix="/reviews", tags=["reviews"])
STAFF = require_roles(RoleName.ANALYST, RoleName.MANAGER)
REASSESSABLE = (AppStatus.SUBMITTED, AppStatus.UNDER_REVIEW, AppStatus.NEEDS_INFORMATION, AppStatus.UNDER_APPEAL)


def ensure_can_act(app: CreditApplication, user: User) -> None:
    """Analysts act only on unassigned cases or their own; managers on any."""
    if user.role_name == RoleName.ANALYST and app.assigned_analyst_id not in (None, user.user_id):
        raise forbidden("This application is assigned to another analyst.")


def _assign(db: Session, app: CreditApplication, analyst: User, by: User) -> None:
    for old in db.scalars(select(Assignment).where(Assignment.application_id == app.application_id,
                                                   Assignment.assignment_status == "ACTIVE")).all():
        old.assignment_status = "REASSIGNED"
    db.add(Assignment(application_id=app.application_id, analyst_user_id=analyst.user_id,
                      assigned_by_user_id=by.user_id))
    was = app.assigned_analyst_id
    app.assigned_analyst_id = analyst.user_id
    audit.log_event(db, "APPLICATION_ASSIGNED" if was is None else "APPLICATION_REASSIGNED",
                    f"Assigned to {analyst.full_name} by {by.full_name}", by.user_id, app.application_id)


def _done(db: Session, app: CreditApplication, user: User) -> dict:
    db.commit()
    return serialize_application_staff(db, app, user)


@router.post("/{application_id}/claim")
def claim(application_id: uuid.UUID, user: User = Depends(STAFF), db: Session = Depends(get_db)):
    app = get_staff_application(db, application_id)
    change_state(db, app, AppStatus.UNDER_REVIEW, user, "REVIEW_STARTED",
                 f"{user.full_name} ({user.role_name}) opened the case for review")
    if user.role_name == RoleName.ANALYST:
        _assign(db, app, user, user)
    return _done(db, app, user)


@router.post("/{application_id}/assign")
def assign(application_id: uuid.UUID, body: AssignIn, user: User = Depends(require_roles(RoleName.MANAGER)),
           db: Session = Depends(get_db)):
    app = get_staff_application(db, application_id)
    if app.application_status in AppStatus.CLOSED:
        raise conflict("APPLICATION_CLOSED", "Closed applications cannot be reassigned.")
    analyst = db.get(User, body.analyst_user_id)
    if analyst is None or analyst.role_name != RoleName.ANALYST or analyst.account_status != AccountStatus.ACTIVE:
        raise AppError(422, "INVALID_ANALYST", "Choose an active Credit Analyst.")
    if app.assigned_analyst_id == analyst.user_id:
        raise conflict("ALREADY_ASSIGNED", "The application is already assigned to this analyst.")
    _assign(db, app, analyst, user)
    if app.application_status == AppStatus.SUBMITTED:
        change_state(db, app, AppStatus.UNDER_REVIEW, user, "REVIEW_STARTED", "Routed to the analyst's queue")
    notify(db, analyst.user_id, app.application_id, "Case assigned to you", f"{user.full_name} assigned you a case.")
    return _done(db, app, user)


@router.post("/{application_id}/notes", status_code=201)
def add_note(application_id: uuid.UUID, body: NoteIn, user: User = Depends(STAFF), db: Session = Depends(get_db)):
    app = get_staff_application(db, application_id)
    ensure_can_act(app, user)
    db.add(ReviewNote(application_id=app.application_id, author_user_id=user.user_id, note_text=body.note_text))
    audit.log_event(db, "REVIEW_NOTE_ADDED", "Internal review note added", user.user_id, app.application_id)
    return _done(db, app, user)


@router.post("/{application_id}/request-info")
def request_info(application_id: uuid.UUID, body: InfoRequestIn, user: User = Depends(STAFF),
                 db: Session = Depends(get_db)):
    app = get_staff_application(db, application_id)
    ensure_can_act(app, user)
    change_state(db, app, AppStatus.NEEDS_INFORMATION, user, "INFO_REQUESTED",
                 f"{user.role_name.title()} asked the customer for more information")
    db.add(ReviewNote(application_id=app.application_id, author_user_id=user.user_id, note_text=body.message,
                      is_info_request=True))      # is_info_request=True -> the customer can see this one
    notify(db, app.customer_profile.user_id, app.application_id, "More information needed", body.message)
    return _done(db, app, user)


@router.post("/{application_id}/reassess")
def reassess(application_id: uuid.UUID, user: User = Depends(STAFF), db: Session = Depends(get_db)):
    """FR-15: fresh bureau pull + AI assessment under the CURRENT rule version. Old ones are kept (BR-08)."""
    app = get_staff_application(db, application_id)
    ensure_can_act(app, user)
    if app.application_status not in REASSESSABLE:
        raise conflict("INVALID_STATE_FOR_REASSESSMENT", "This application cannot be reassessed in its current state.")
    audit.log_event(db, "REASSESSMENT_REQUESTED", f"{user.full_name} requested a reassessment",
                    user.user_id, app.application_id)
    run_assessment(db, app, app.customer_profile, user, reason="reassessment")
    return _done(db, app, user)


@router.post("/{application_id}/recommend")
def recommend(application_id: uuid.UUID, body: RecommendIn, user: User = Depends(require_roles(RoleName.ANALYST)),
              db: Session = Depends(get_db)):
    """An analyst's advice to a manager. NOT a decision: no state change."""
    app = get_staff_application(db, application_id)
    ensure_can_act(app, user)
    if app.application_status != AppStatus.UNDER_REVIEW:
        raise conflict("INVALID_STATE", "Recommendations can be made only while the case is Under Review.")
    db.add(ReviewNote(application_id=app.application_id, author_user_id=user.user_id,
                      note_text=f"ANALYST RECOMMENDATION: {body.recommendation}. {body.note}"))
    audit.log_event(db, "ANALYST_RECOMMENDATION", f"Analyst recommended {body.recommendation}",
                    user.user_id, app.application_id)
    return _done(db, app, user)