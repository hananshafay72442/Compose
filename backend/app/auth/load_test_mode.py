"""Explicit, reversible test-only authentication policy."""
import re
from flask import current_app

def enabled():
    # Flask's from_prefixed_env supports FLASK_LOAD_TEST_AUTH=true.
    # Keep normal Google and verification behavior unless explicitly enabled.
    return current_app.config.get("LOAD_TEST_AUTH") is True

def is_test_email(email):
    # Reserved example.com namespace, never a real user's mailbox.
    return isinstance(email,str) and re.fullmatch(r"loadtest-[a-z0-9][a-z0-9-]{0,47}@example\.com",email) is not None
