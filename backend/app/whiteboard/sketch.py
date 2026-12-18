"""A sketch is one undoable object made of ordinary, non-destructive marks."""
from ..rooms.permissions import RoomAccessError


def normalize_sketch(element, normalize):
    parts = element.get("parts")
    if not isinstance(parts, list) or not 1 <= len(parts) <= 64:
        raise RoomAccessError("Invalid sketch size.")
    marks = []
    count = 0
    for part in parts:
        if not isinstance(part, dict) or part.get("tool") not in (
                "pen", "ellipse", "rectangle", "line", "arrow", "text"):
            raise RoomAccessError("Invalid sketch tool.")
        mark = normalize(part)
        count += len(mark["points"])
        if count > 512:
            raise RoomAccessError("Sketch is too large.")
        marks.append(mark)
    return {"tool": "sketch", "parts": marks, "points": []}
