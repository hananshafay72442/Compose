"""Small shared helpers for API validation and text handling."""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any

from flask import request

from ..rooms.permissions import RoomAccessError as ApiError

MENTION_RE = re.compile(r"(?<![\w@])@([A-Za-z0-9_.-]{1,60})")


# UnicodeMath uses @ for a new matrix or equation-array row. It is not a
# notification, even if the next cell happens to contain a member's name.
EQUATION_RE = re.compile(
    r"⁅⁅[^\r\n⁅⁆]{1,2048}⁆⁆|⁅[^\r\n⁅⁆]{1,2048}⁆"
    r"|\\\([^\r\n]{1,2048}?\\\)|\\\[[^\r\n]{1,2048}?\\\]"
)


def json_body() -> dict[str, Any]:
    """Return a JSON object body or raise a 400 ApiError."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("Request body must be a JSON object.")
    from flask import g
    data["author"] = g.video_user.name
    data["author_id"] = g.video_user.id
    data["resolved_by"] = g.video_user.name
    return data


def clean_text(value: Any, field: str, *, max_length: int, required: bool = False) -> str | None:
    if value is None:
        if required:
            raise ApiError(f"'{field}' is required.")
        return None
    if not isinstance(value, str):
        raise ApiError(f"'{field}' must be a string.")
    value = value.strip()
    if required and not value:
        raise ApiError(f"'{field}' cannot be empty.")
    if len(value) > max_length:
        raise ApiError(f"'{field}' cannot be longer than {max_length} characters.")
    return value


def as_int(value: Any, field: str, *, minimum: int | None = None, default: int | None = None) -> int:
    if value is None or value == "":
        if default is not None:
            return default
        raise ApiError(f"'{field}' is required.")
    if isinstance(value, bool):
        raise ApiError(f"'{field}' must be a whole number.")
    try:
        number = int(value)
    except (TypeError, ValueError, OverflowError):
        raise ApiError(f"'{field}' must be a whole number.") from None
    if isinstance(value, float) and value != number:
        raise ApiError(f"'{field}' must be a whole number.")
    if not 0 <= number <= 2147483647:
        raise ApiError(f"'{field}' is outside the supported range.")
    if minimum is not None and number < minimum:
        raise ApiError(f"'{field}' must be at least {minimum}.")
    return number


def as_optional_int(value: Any, field: str, *, minimum: int | None = None) -> int | None:
    if value is None or value == "":
        return None
    return as_int(value, field, minimum=minimum)


def as_bool(value: Any, field: str, *, default: bool = False) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    if isinstance(value, str) and value.lower() in {"true", "1", "yes", "on"}:
        return True
    if isinstance(value, str) and value.lower() in {"false", "0", "no", "off"}:
        return False
    raise ApiError(f"'{field}' must be true or false.")


def parse_due_date(value: Any) -> date | None:
    if value is None or value == "":
        return None
    if not isinstance(value, str):
        raise ApiError("'due_date' must use YYYY-MM-DD format.")
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        raise ApiError("'due_date' must use YYYY-MM-DD format.") from None


def extract_mentions(text: str, extra: Any = None) -> list[str]:
    """Collect unique @mentions from text plus an optional supplied list."""
    names: list[str] = []

    if isinstance(extra, str):
        extra = [extra]
    if isinstance(extra, list):
        for item in extra:
            if not isinstance(item, str):
                continue
            for part in item.replace(",", " ").split():
                name = part.strip()
                if name.startswith("@"):
                    name = name[1:]
                if name and name not in names:
                    names.append(name)

    for match in MENTION_RE.finditer(EQUATION_RE.sub(" ", text or "")):
        name = match.group(1)
        if name not in names:
            names.append(name)
    return names[:50]
