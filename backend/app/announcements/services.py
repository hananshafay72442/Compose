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
            "announcement": record.announcement
        }, 201


def get_announcements(room_id):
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
            }
            for record in records
        ]
    }
