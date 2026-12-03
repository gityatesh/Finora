"""FR-01: register, login (with lockout + rate limit), logout, me."""
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.core.deps import get_current_user
from app.core.errors import AppError
from app.core.rate_limit import rate_limit
from app.core.security import create_access_token, hash_password, hash_token, new_secret_token, verify_password
from app.db import get_db
from app.models import AccountStatus, CustomerProfile, PasswordResetToken, Role, RoleName, User
from app.schemas.auth import ForgotPasswordIn, LoginIn, RegisterIn, ResetPasswordIn
from app.services import audit
from app.services.serializers import serialize_user
from app.services.mailer import queue_email

router = APIRouter(prefix="/auth", tags=["auth"])

GENERIC_LOGIN_ERROR = "Invalid email or password."


def new_customer_reference() -> str:
    return f"CUST-{secrets.token_hex(4).upper()}"


def _set_cookie(response: Response, token: str) -> None:
    response.set_cookie(settings.cookie_name, token, httponly=True, secure=settings.cookie_secure,
                        samesite="lax", max_age=settings.jwt_expire_minutes * 60, path="/")


def _login_response(response: Response, user: User) -> dict:
    token = create_access_token(str(user.user_id), user.role_name)
    _set_cookie(response, token)
    return {"user": serialize_user(user), "access_token": token, "token_type": "bearer"}


@router.post("/register", status_code=201)
def register(body: RegisterIn, response: Response, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalars(select(User).where(User.email == email)).first():
        raise AppError(409, "EMAIL_IN_USE", "An account with this email already exists.")
    role = db.scalars(select(Role).where(Role.role_name == RoleName.CUSTOMER)).one()
    user = User(full_name=body.full_name, email=email, password_hash=hash_password(body.password),
                role_id=role.role_id)
    db.add(user)
    db.flush()
    db.add(CustomerProfile(user_id=user.user_id, customer_reference=new_customer_reference()))
    audit.log_event(db, "USER_REGISTERED", f"Customer account registered ({email})", actor_user_id=user.user_id)
    db.commit()
    db.refresh(user)
    return _login_response(response, user)


@router.post("/login", dependencies=[Depends(rate_limit(limit=10))])
def login(body: LoginIn, response: Response, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    user = db.scalars(select(User).where(User.email == body.email.lower())).first()

    # 1. Unknown email: same message as a wrong password, so attackers can't discover accounts
    if user is None:
        audit.log_event(db, "LOGIN_FAILED", "Failed sign-in attempt (unknown account)")
        db.commit()
        raise AppError(401, "INVALID_CREDENTIALS", GENERIC_LOGIN_ERROR)

    # 2. Currently locked out
    if user.locked_until and user.locked_until > now:
        minutes = max(1, int((user.locked_until - now).total_seconds() // 60) + 1)
        raise AppError(403, "ACCOUNT_LOCKED", f"Too many failed attempts. Try again in {minutes} minute(s).")

    # 3. Wrong password: count it, lock on the 5th
    if not verify_password(body.password, user.password_hash):
        user.failed_login_count += 1
        if user.failed_login_count >= settings.max_failed_logins:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
            user.failed_login_count = 0
            audit.log_event(db, "ACCOUNT_LOCKED",
                            f"Locked for {settings.lockout_minutes} min after {settings.max_failed_logins} failed attempts",
                            actor_user_id=user.user_id)
        else:
            audit.log_event(db, "LOGIN_FAILED", "Failed sign-in attempt (wrong password)", actor_user_id=user.user_id)
        db.commit()
        raise AppError(401, "INVALID_CREDENTIALS", GENERIC_LOGIN_ERROR)

    # 4. Right password but disabled by an admin
    if user.account_status != AccountStatus.ACTIVE:
        audit.log_event(db, "LOGIN_BLOCKED", "Sign-in blocked: account disabled", actor_user_id=user.user_id)
        db.commit()
        raise AppError(403, "ACCOUNT_DISABLED", "This account has been disabled. Contact an administrator.")

    # 5. Success
    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    audit.log_event(db, "LOGIN_SUCCESS", "User signed in", actor_user_id=user.user_id)
    db.commit()
    return _login_response(response, user)


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(settings.cookie_name, path="/")
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return serialize_user(user)



RESET_MINUTES = 30
GENERIC_RESET_MESSAGE = "If an account exists for this email, a reset link has been sent."


@router.post("/forgot-password", dependencies=[Depends(rate_limit(limit=5))])
def forgot_password(body: ForgotPasswordIn, db: Session = Depends(get_db)):
    """Same answer whether or not the email exists, so nobody can probe for accounts."""
    user = db.scalars(select(User).where(User.email == body.email.lower())).first()
    if user and user.account_status == AccountStatus.ACTIVE:
        raw, hashed = new_secret_token()
        db.add(PasswordResetToken(user_id=user.user_id, token_hash=hashed,
                                  expires_at=datetime.now(timezone.utc) + timedelta(minutes=RESET_MINUTES)))
        link = f"{settings.frontend_url}/reset-password?token={raw}"
        queue_email(db, user.email, "Reset your Finora password",
                    f"Hello {user.full_name},\n\nUse this link to set a new password:\n{link}\n\n"
                    f"It works once and expires in {RESET_MINUTES} minutes. If this was not you, ignore this email.")
        audit.log_event(db, "PASSWORD_RESET_REQUESTED", f"Password reset requested for {user.email}",
                        actor_user_id=user.user_id)
    db.commit()
    return {"message": GENERIC_RESET_MESSAGE}


@router.post("/reset-password", dependencies=[Depends(rate_limit(limit=10))])
def reset_password(body: ResetPasswordIn, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    row = db.scalars(select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_token(body.token))).first()
    if row is None or row.used_at is not None or row.expires_at < now:
        raise AppError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or has expired.")
    user = db.get(User, row.user_id)
    user.password_hash = hash_password(body.new_password)
    user.failed_login_count, user.locked_until = 0, None                 # a reset also clears a lockout
    for t in db.scalars(select(PasswordResetToken).where(PasswordResetToken.user_id == user.user_id,
                                                         PasswordResetToken.used_at.is_(None))).all():
        t.used_at = now                                                  # single use: kills every open link
    audit.log_event(db, "PASSWORD_RESET_DONE", f"Password reset completed for {user.email}",
                    actor_user_id=user.user_id)
    db.commit()
    return {"message": "Password updated. You can log in now."}