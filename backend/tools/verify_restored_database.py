"""Read-only consistency checks for an independently restored Compose database.

Run with COMPOSE_RESTORE_DATABASE_URL set to an isolated, read-only database
connection, and --isolated-copy. Never put credentials on the command line.
Only aggregate results are printed; no user content or connection URL.
"""
import argparse
import json
import os
import sys
from sqlalchemy import create_engine, inspect, text


def verify(connection):
    required = {'users', 'rooms', 'room_members', 'room_documents', 'document_checkpoints',
                'resource_files', 'resource_chunks', 'room_resources', 'room_messages',
                'message_attachments', 'message_attachment_chunks', 'alembic_version'}
    missing = sorted(required - set(inspect(connection).get_table_names()))
    if missing:
        return {'ok': False, 'missing_tables': missing}
    def scalar(sql):
        return int(connection.execute(text(sql)).scalar_one())
    counts = {name: scalar(f'SELECT COUNT(*) FROM {name}') for name in sorted(required)}
    checks = {}
    for parent, chunks, fk in (
        ('resource_files', 'resource_chunks', 'file_id'),
        ('message_attachments', 'message_attachment_chunks', 'attachment_id'),
    ):
        # A legacy chat attachment may have no database chunks; report separately.
        group = f'SELECT {fk} AS parent_id, COUNT(*) AS pieces, MIN(number) AS first_piece, MAX(number) AS last_piece, SUM(LENGTH(data)) AS bytes FROM {chunks} GROUP BY {fk}'
        joined = f'{parent} p LEFT JOIN ({group}) c ON c.parent_id=p.id'
        checks[parent + '_missing_chunks'] = scalar(f'SELECT COUNT(*) FROM {joined} WHERE c.parent_id IS NULL AND p.size_bytes>0')
        checks[parent + '_invalid_chunks'] = scalar(f'SELECT COUNT(*) FROM {joined} WHERE c.parent_id IS NOT NULL AND (c.bytes<>p.size_bytes OR c.first_piece<>0 OR c.last_piece<>c.pieces-1)')
        checks[chunks + '_orphaned'] = scalar(f'SELECT COUNT(*) FROM {chunks} c LEFT JOIN {parent} p ON p.id=c.{fk} WHERE p.id IS NULL')
    checks['resources_missing_file'] = scalar("SELECT COUNT(*) FROM room_resources r LEFT JOIN resource_files f ON f.id=r.file_id WHERE r.kind='file' AND (f.id IS NULL OR f.room_id<>r.room_id)")
    checks['documents_missing_room'] = scalar('SELECT COUNT(*) FROM room_documents d LEFT JOIN rooms r ON r.id=d.room_id WHERE r.id IS NULL')
    checks['checkpoints_missing_document'] = scalar('SELECT COUNT(*) FROM document_checkpoints c LEFT JOIN room_documents d ON d.id=c.document_id WHERE d.id IS NULL')
    checks['invalid_document_state_size'] = scalar('SELECT COUNT(*) FROM room_documents WHERE y_state IS NOT NULL AND (LENGTH(y_state)=0 OR LENGTH(y_state)>2097152)')
    return {'ok': not any(checks.values()), 'counts': counts, 'issues': checks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--isolated-copy', action='store_true', help='Confirm the target is an isolated restored database.')
    args = parser.parse_args()
    url = os.getenv('COMPOSE_RESTORE_DATABASE_URL')
    if not args.isolated_copy or not url:
        parser.error('Supply the isolated-copy confirmation and COMPOSE_RESTORE_DATABASE_URL.')
    try:
        engine = create_engine(url)
        try:
            with engine.connect() as connection:
                result = verify(connection)
        finally:
            engine.dispose()
    except Exception:
        print('Restore verification failed; check connectivity, schema and read permissions.', file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0 if result['ok'] else 1


if __name__ == '__main__':
    sys.exit(main())
