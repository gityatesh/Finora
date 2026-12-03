"""Input validation for review actions, customer replies and decisions."""
import uuid
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.applications import MAX_LIMIT, MIN_LIMIT


class NoteIn(BaseModel):
    note_text: str = Field(min_length=1, max_length=4000)


class InfoRequestIn(BaseModel):
    message: str = Field(min_length=5, max_length=2000)


class SubmitInfoIn(BaseModel):
    customer_response_note: str = Field(min_length=3, max_length=2000)
    requested_credit_limit: float | None = Field(default=None, ge=MIN_LIMIT, le=MAX_LIMIT)


class AssignIn(BaseModel):
    analyst_user_id: uuid.UUID


class RecommendIn(BaseModel):
    recommendation: Literal["APPROVE", "REJECT"]
    note: str = Field(min_length=3, max_length=2000)


class DecisionIn(BaseModel):
    outcome: Literal["APPROVED", "REJECTED"]
    approved_credit_limit: float | None = Field(default=None, ge=0, le=MAX_LIMIT)
    decision_reason: str | None = Field(default=None, max_length=4000)        # internal
    customer_explanation: str = Field(min_length=5, max_length=2000)         # customer sees this


class SecondApprovalIn(BaseModel):
    confirm: bool
    review_note: str | None = Field(default=None, max_length=2000)