from flask import Flask, request, jsonify
from ..extensions import db
from ..models.announcements import Announcements
from sqlalchemy import select


def create_announcement(title, announcement, room_id, creator_id):
    if isinstance(title, str) or isinstance(announcement, str):
        if title.strip() == "":
            return {"error":"Title is required"}, 400
        elif announcement.strip() == "":
            return {"error":"Announcement is required"}, 400

        record = Announcements(
            title=title.strip(),
            announcement=announcement.strip(),
            room_id=room_id,
            creator_id=creator_id,
        )

        db.session.add(record)
        db.session.commit()


        return {
            "id": record.id,
            "title": record.title,
            "announcement": record.announcement,
            "canDelete": True,
        }, 201


def get_announcements(room_id, user_id, role):
    records = db.session.scalars(
        select(Announcements)
        .where(Announcements.room_id == room_id)
        .order_by(Announcements.id.desc())
    ).all()

    return {
        "announcements": [
            {
                "id": record.id,
                "title": record.title,
                "announcement": record.announcement,
                "canDelete": (
                    record.creator_id == user_id
                    or role in ("owner", "admin")
                ),
            }
            for record in records
        ]
    }

def delete_announcement(room_id, announcement_id, user_id, role):
    record = db.session.scalar(
        select(Announcements).where(
            Announcements.id == announcement_id,
            Announcements.room_id == room_id,
        )
    )

    if record is None:
        return {"error": "Announcement not found."}, 404

    if record.creator_id != user_id and role not in ("owner", "admin"):
        return {"error": "You cannot delete this announcement."}, 403

    db.session.delete(record)
    db.session.commit()

    return {"ok": True}, 200
