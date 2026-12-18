"""Translate a single prompt into inert drawing instructions. Never write to the board."""
import json
import re

import requests
from flask import current_app

from ..extensions import db
from ..performance_limits import TokenBudget
from ..rooms import rooms_bp
from ..rooms.permissions import RoomAccessError, require_room
from ..rooms.whiteboards import find_board, require_boards
from ..rooms.workspace_routes import payload

INSTRUCTIONS = """Draw a whiteboard sketch on a 600×400 canvas. The origin is top left. Keep a 25px margin.
Return a JSON object with shapes in back-to-front drawing order. Each shape has tool, xy, ink, fill, and text.
Use whole-number coordinates. Coordinates are pairs of x then y.
- rectangle, ellipse: xy contains two opposite bounding corners. Use rectangles for square corners and ellipses for circles.
- line, arrow: xy contains the start and end. An arrow points toward its end.
- polygon: xy contains 3–16 vertices in order. The last vertex connects to the first. Use for triangles, diamonds, roofs, and silhouettes.
- polyline: xy contains 2–16 vertices in order with straight segments between them. Use for graphs or open outlines.
- text: xy contains one top-left point. Put a short label (up to 32 characters) in text. For other tools, text is null.
Ink is a #RRGGBB stroke or label color. Fill is null for a hollow shape, or a #RRGGBB interior color for rectangle, ellipse, and polygon. For all other tools, fill is null.

Use the fewest shapes that show the requested ideas, at most 24. Use a recognizable silhouette for objects.
For layouts, align boxes on a grid, leave gaps, and use contrasting text on colored sections. For a website,
use a narrow top navbar, wider hero area, aligned content rows and a footer as requested. Paint the section fills
before their text. Keep labels clear of the edges. Use arrows between boxes for flowcharts.
Example of a filled navbar and label:
{"shapes":[{"tool":"rectangle","xy":[40,40,560,88],"ink":"#263966","fill":"#DCE7FF","text":null},
{"tool":"text","xy":[55,53],"ink":"#263966","fill":null,"text":"Home     About     Contact"}]}"""
TOOLS = ("line", "arrow", "rectangle", "ellipse", "polygon", "polyline", "text")
MAX_SHAPES = 24
SHAPE_PROPERTIES = {
    "tool": {"type": "string", "enum": list(TOOLS)},
    "xy": {"type": "array", "items": {"type": "integer"}},
    "ink": {"type": "string"},
    "fill": {"type": ["string", "null"]},
    "text": {"type": ["string", "null"]},
}
DRAWING_FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "whiteboard_drawing",
        "strict": True,
        "schema": {
            "type": "object",
            "properties": {
                "shapes": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": SHAPE_PROPERTIES,
                        "required": list(SHAPE_PROPERTIES),
                        "additionalProperties": False,
                    },
                },
            },
            "required": ["shapes"],
            "additionalProperties": False,
        },
    },
}
budget = TokenBudget()


def checked_shapes(data):
    from .events import FILLABLE_TOOLS, normalize

    shapes = data.get("shapes") if isinstance(data, dict) else None
    if not isinstance(shapes, list) or not 1 <= len(shapes) <= MAX_SHAPES:
        raise ValueError("Invalid shape count")
    marks = []
    for shape in shapes:
        if not isinstance(shape, dict) or shape.get("tool") not in TOOLS:
            raise ValueError("Unknown drawing tool")
        coords = shape.get("xy")
        if not isinstance(coords, list) or not 2 <= len(coords) <= 32 or len(coords) % 2:
            raise ValueError("Invalid coordinates")
        for i, value in enumerate(coords):
            if type(value) is not int or not 0 <= value <= (600 if i % 2 == 0 else 400):
                raise ValueError("Coordinate outside canvas")
        tool = shape["tool"]
        mark = {
            "tool": tool,
            "color": shape.get("ink"),
            "strokeWidth": 3,
            "points": [{"x": x, "y": y} for x, y in zip(coords[::2], coords[1::2])],
        }
        if tool in FILLABLE_TOOLS and shape.get("fill") is not None:
            mark["fill"] = shape["fill"]
        if tool == "text":
            label = shape.get("text")
            if not isinstance(label, str) or not label.isprintable() or not 1 <= len(label.strip()) <= 32:
                raise ValueError("Invalid drawing label")
            mark["text"] = label.strip()
        try:
            marks.append(normalize(mark))
        except RoomAccessError as error:
            raise ValueError("Invalid drawing geometry or color") from error
    return marks


def generate(prompt, key):
    try:
        result = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={"model": "openai/gpt-oss-20b", "reasoning_effort": "low",
                  "max_completion_tokens": 2000, "response_format": DRAWING_FORMAT,
                  "messages": [{"role": "system", "content": INSTRUCTIONS},
                               {"role": "user", "content": prompt}]},
            timeout=(3, 18), allow_redirects=False,
        )
        if result.status_code == 429:
            raise RoomAccessError("Groq reached its limit. Try a built-in drawing or wait a while.", 429)
        if result.status_code in (401, 403):
            raise RoomAccessError("Groq access failed. Check the server API key.", 503)
        result.raise_for_status()
        choice = result.json()["choices"][0]
        if choice.get("finish_reason") == "length":
            raise RoomAccessError("Groq ran out of space. Try asking for fewer sections or details.", 502)
        return checked_shapes(json.loads(choice["message"]["content"]))
    except requests.RequestException:
        raise RoomAccessError("Groq is unavailable. Try again later.", 502) from None
    except (KeyError, IndexError, TypeError, ValueError, RecursionError) as error:
        current_app.logger.warning("Groq whiteboard drawing could not be parsed or validated (%s)", type(error).__name__)
        raise RoomAccessError("Groq returned drawing instructions the board couldn’t use. Try again.", 502) from None


@rooms_bp.post("/<token>/whiteboards/<scope>/suggest")
def suggest_drawing(token, scope):
    if scope == "meeting":
        from ..rooms.meetings import connections, now, state_lock
        room, member, _ = require_room(token=token, writing=True, lock=False)
        with state_lock:
            if not any(call.room_id == room.id and call.expires_at > now()
                       and not call.people[sid].interrupted and call.people[sid].user_id == member.user_id
                       for sid, call in connections.items()):
                raise RoomAccessError("Join the meeting to draw.", 403)
    else:
        room, member, _ = require_boards(token, writing=True)
        if not re.fullmatch(r"[0-9]{1,10}", scope):
            raise RoomAccessError("Board not found.", 404)
        find_board(room, int(scope))
    user_id = member.user_id
    db.session.rollback()  # Release room locks and the connection before waiting on Groq.
    prompt = payload().get("prompt")
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 480:
        raise RoomAccessError("Describe a drawing in 1–480 characters.")
    key = current_app.config.get("GROQ_API_KEY", "").strip()
    if not key:
        raise RoomAccessError("Groq isn’t configured. Try a built-in drawing like a tree.", 503)
    if not budget.take(user_id, 3, 3) or not budget.take("shared", 5, 8):
        raise RoomAccessError("Too many AI requests. Try again in a minute.", 429)
    return {"shapes": generate(prompt.strip(), key)}
