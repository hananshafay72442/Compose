from sqlalchemy import select
from ..extensions import db
from ..models import Resource, ResourceFile, ResourceChunk


def collect_unused_files(room_id):
    used = select(Resource.file_id).where(Resource.file_id.is_not(None))
    ids = list(db.session.scalars(select(ResourceFile.id).where(ResourceFile.room_id == room_id, ResourceFile.id.not_in(used))))
    if ids:
        db.session.execute(db.delete(ResourceChunk).where(ResourceChunk.file_id.in_(ids)))
        db.session.execute(db.delete(ResourceFile).where(ResourceFile.id.in_(ids)))
