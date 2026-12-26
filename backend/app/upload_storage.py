"""Write validated files using the caller's transaction and existing TiDB chunk tables."""
from itertools import batched

from .extensions import db

CHUNK_BYTES = 512 * 1024


def store_chunks(stream, model, **owner):
    # Keep both individual TiDB rows and the driver's pending writes small.
    blocks = iter(lambda: stream.read(CHUNK_BYTES), b'')
    rows = (dict(owner, number=number, data=data) for number, data in enumerate(blocks))
    for batch in batched(rows, 4):
        db.session.execute(model.__table__.insert(), list(batch))
