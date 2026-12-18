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

INSTRUCTIONS = """Draw a recognizable whiteboard sketch of the user's request. Output only JSON {"shapes":[...]}.
Use rows [tool,x1,y1,x2,y2,"#RRGGBB"]: line and arrow use endpoints, rectangle and ellipse use opposite corners.
The arrowhead is at (x2,y2). Shapes have outlines only. Use ["text",x,y,"label","#RRGGBB"] for a short label
with a top-left anchor. Canvas is 600x400, with x increasing right and y down. Keep a 30px margin.

Objects: Center the subject and make it fill most of the canvas. Draw its silhouette and 2–4 features
that make it recognizable. Join line segments at shared endpoints. Use ellipses for round details.
Use a dark outline and up to two accent colors. Add text only when it helps explain the sketch.
Diagrams: Arrange nodes in reading order with consistent spacing. Connect nodes at their borders and keep
arrows out of labels. Use short labels under 24 characters and leave roughly 11px per character.
For multi-object scenes, honor the requested positions and keep each object readable.

Example for a sailboat:
{"shapes":[["line",160,258,440,258,"#20304A"],["line",440,258,400,305,"#20304A"],
["line",400,305,200,305,"#20304A"],["line",200,305,160,258,"#20304A"],
["line",285,258,285,74,"#20304A"],["line",285,74,392,235,"#236CBA"],
["line",392,235,285,235,"#236CBA"],["line",285,105,198,235,"#236CBA"],
["line",198,235,285,235,"#236CBA"]]}

Aim for 6–18 shapes for a simple sketch. Use at most 32. Before returning, check that the key features
are present, related parts connect correctly, and every coordinate and label fits on the canvas."""
TOOLS = ("line", "arrow", "rectangle", "ellipse", "text")
budget = TokenBudget()


def checked_shapes(data):
    shapes = data.get("shapes") if isinstance(data, dict) else None
    if not isinstance(shapes, list) or not 1 <= len(shapes) <= 32:
        raise ValueError
    for row in shapes:
        if not isinstance(row, list) or not row or row[0] not in TOOLS:
            raise ValueError
        label = row[0] == "text"
        if len(row) != (5 if label else 6):
            raise ValueError
        if not isinstance(row[-1], str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", row[-1]):
            raise ValueError
        if label and (not isinstance(row[3], str) or not 1 <= len(row[3].strip()) <= 32
                      or len(row[3]) > 32 or not row[3].isprintable()):
            raise ValueError
        coords = row[1:3] if label else row[1:5]
        for i, value in enumerate(coords):
            if type(value) not in (float, int) or not 0 <= value <= (600 if i % 2 == 0 else 400):
                raise ValueError
    return shapes


def generate(prompt, key):
    try:
        result = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={"model": "openai/gpt-oss-20b", "reasoning_effort": "low",
                  "max_completion_tokens": 1200, "response_format": {"type": "json_object"},
                  "messages": [{"role": "system", "content": INSTRUCTIONS},
                               {"role": "user", "content": prompt}]},
            timeout=(3, 18), allow_redirects=False,
        )
        if result.status_code == 429:
            raise RoomAccessError("Groq reached its limit. Try a built-in drawing or wait a while.", 429)
        if result.status_code in (401, 403):
            raise RoomAccessError("Groq access failed. Check the server API key.", 503)
        result.raise_for_status()
        return checked_shapes(json.loads(result.json()["choices"][0]["message"]["content"]))
    except requests.RequestException:
        raise RoomAccessError("Groq is unavailable. Try again later.", 502) from None
    except (KeyError, IndexError, TypeError, ValueError, RecursionError):
        raise RoomAccessError("Couldn’t draw that. Try a simpler description.", 502) from None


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
