"""Input validation for appeals (feature 9)."""
from pydantic import BaseModel, ConfigDict, Field


class AppealIn(BaseModel):
    """The customer's reason. Spaces at the ends are trimmed BEFORE the length check, so '          ' is rejected."""
    model_config = ConfigDict(str_strip_whitespace=True)
    appeal_reason: str = Field(min_length=10, max_length=2000)