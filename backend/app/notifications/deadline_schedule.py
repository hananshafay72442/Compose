"""Independent deadline stages; matching custom/15-minute reminders collapse."""
from datetime import timedelta
from ..models.notifications import DEFAULT_DEADLINE_REMINDER_MINUTES


def stages(settings):
    minutes = settings.deadline_reminder_minutes if settings else DEFAULT_DEADLINE_REMINDER_MINUTES
    result = [('due', minutes)] if minutes else []
    if (settings is None or settings.deadline_fifteen_enabled) and minutes != 15:
        result.append(('due15', 15))
    if settings is None or settings.deadline_due_enabled:
        result.append(('due_now', 0))
    return result


def window(kind, due_at, settings):
    stage = dict(stages(settings))
    if kind not in stage:
        return None
    lead = stage[kind]
    return due_at - timedelta(minutes=lead), due_at + timedelta(hours=24) if kind == 'due_now' else due_at
