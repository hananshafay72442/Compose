"""Independent deadline stages; matching custom/15-minute reminders collapse."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from ..models.notifications import DEFAULT_DEADLINE_REMINDER_MINUTES


def stages(settings):
    minutes = settings.deadline_reminder_minutes if settings else DEFAULT_DEADLINE_REMINDER_MINUTES
    result = [('due', minutes)] if minutes else []
    if (settings is None or settings.deadline_fifteen_enabled) and minutes != 15:
        result.append(('due15', 15))
    if settings is None or settings.deadline_due_enabled:
        result.append(('due_now', 0))
    return result


def window(kind, due_at, settings, *, due_date=None, due_timezone=None):
    if due_date:
        if kind != 'due_now' or (settings and not settings.deadline_due_enabled):
            return None
        zone = ZoneInfo(due_timezone or 'UTC')
        start = datetime.combine(due_date, datetime.min.time(), zone) + timedelta(hours=9)
        end = datetime.combine(due_date + timedelta(days=1), datetime.min.time(), zone)
        return tuple(value.astimezone(timezone.utc).replace(tzinfo=None) for value in (start, end))

    stage = dict(stages(settings))
    if kind not in stage:
        return None
    lead = stage[kind]
    return due_at - timedelta(minutes=lead), due_at + timedelta(hours=24) if kind == 'due_now' else due_at
