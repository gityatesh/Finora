"""Step 12 tests: data masking (feature 11)."""
import uuid
from types import SimpleNamespace

from app.core.masking import mask_email
from app.services.serializers import user_brief


def test_mask_email_hides_most_of_the_name():
    assert mask_email("priyanka@gmail.com") == "pri***@gmail.com"
    assert mask_email("yatesh.s@thapar.edu") == "yat***@thapar.edu"


def test_mask_email_short_names_and_bad_input():
    assert mask_email("a@x.com") == "a***@x.com"
    assert mask_email("abc@x.com") == "a***@x.com"
    assert mask_email(None) is None
    assert mask_email("not-an-email") == "not-an-email"


def test_user_brief_never_exposes_the_full_email():
    u = SimpleNamespace(user_id=uuid.uuid4(), full_name="Demo Manager", email="manager@finora.dev",
                        role_name="MANAGER")
    out = user_brief(u)
    assert out["email"] == "man***@finora.dev"
    assert "manager@finora.dev" not in str(out)