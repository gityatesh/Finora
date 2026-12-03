"""Data masking (feature 11): staff see partial personal data unless they need the full value."""


def mask_email(email: str | None) -> str | None:
    """priyanka@gmail.com -> pri***@gmail.com   (a@x.com -> a***@x.com)"""
    if not email or "@" not in email:
        return email
    local, domain = email.rsplit("@", 1)
    return f"{local[:3] if len(local) > 3 else local[:1]}***@{domain}"