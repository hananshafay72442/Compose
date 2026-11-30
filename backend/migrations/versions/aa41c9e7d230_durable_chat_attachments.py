"""Store new chat attachments in bounded database chunks."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision = 'aa41c9e7d230'
down_revision = '4cf1ad728e60'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('message_attachment_chunks',
        sa.Column('attachment_id', sa.Integer(), sa.ForeignKey('message_attachments.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('number', sa.Integer(), primary_key=True),
        sa.Column('data', sa.LargeBinary().with_variant(mysql.MEDIUMBLOB(), 'mysql'), nullable=False))


def downgrade():
    # Restore the old filesystem representation before dropping durable bytes.
    # Any failed export aborts the downgrade; back up exported files on ephemeral hosts.
    from pathlib import Path
    from flask import current_app
    bind = op.get_bind()
    directory = Path(current_app.config.get('MESSAGING_UPLOAD_DIR', Path(current_app.instance_path) / 'uploads'))
    directory.mkdir(parents=True, exist_ok=True)
    attachments = bind.execute(sa.text('SELECT id, stored_name, size_bytes FROM message_attachments WHERE id IN (SELECT attachment_id FROM message_attachment_chunks)')).all()
    for ident, name, size in attachments:
        if Path(name).name != name:
            raise RuntimeError('Invalid attachment path; aborting downgrade.')
        temporary = directory / (name + '.migration-tmp')
        try:
            written = 0
            with temporary.open('wb') as output:
                rows = bind.execute(sa.text('SELECT data FROM message_attachment_chunks WHERE attachment_id=:id ORDER BY number'), {'id': ident})
                for (chunk,) in rows:
                    output.write(chunk)
                    written += len(chunk)
                rows.close()
            if written != size:
                raise RuntimeError('Incomplete attachment; aborting downgrade.')
            temporary.replace(directory / name)
        finally:
            temporary.unlink(missing_ok=True)
    op.drop_table('message_attachment_chunks')
