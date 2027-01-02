"""Read-only database readiness and an explicit local migration/start command."""
from functools import lru_cache
from pathlib import Path

import click
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from flask import current_app
from flask.cli import with_appcontext
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from .extensions import db


class PendingMigrations(RuntimeError):
    pass


def migrations_directory():
    return str(Path(current_app.root_path).parent / 'migrations')


@lru_cache(maxsize=8)
def expected_heads(directory):
    return frozenset(ScriptDirectory(directory).get_heads())


def check_database():
    """Check the real database without applying DDL or reading student records."""
    from .moellim.models import MoodleActivity, MoodleConnection, UniversityRoomLink

    with db.engine.connect() as connection:
        heads = frozenset(MigrationContext.configure(connection).get_current_heads())
        if heads != expected_heads(migrations_directory()):
            raise PendingMigrations('Run flask --app wsgi db upgrade from backend before starting the server.')
        # Also detect a manually stamped or partially changed university schema.
        connection.execute(select(MoodleActivity.due_date).limit(0))
        connection.execute(select(MoodleConnection.details_json, MoodleConnection.sync_failures).limit(0))
        connection.execute(select(UniversityRoomLink.announce_uploads).limit(0))


def register(app):
    @app.get('/api/health')
    def health():
        try:
            check_database()
        except PendingMigrations:
            return {'status': 'unavailable', 'code': 'database_migration_required'}, 503
        except SQLAlchemyError:
            current_app.logger.exception('Database readiness check failed')
            return {'status': 'unavailable'}, 503
        return {'status': 'ok'}

    @app.cli.command('check-db')
    @with_appcontext
    def check_db():
        """Verify connectivity, migration revision and university schema."""
        try:
            check_database()
        except PendingMigrations as error:
            raise click.ClickException(str(error)) from None
        except SQLAlchemyError:
            raise click.ClickException('Database unavailable or schema incomplete. Check database configuration and run flask --app wsgi db upgrade.') from None
        click.echo('Database is ready; migrations and university columns are current.')

    @app.cli.command('start-dev')
    @click.option('--host', default='127.0.0.1', show_default=True)
    @click.option('--port', default=5000, type=click.IntRange(1, 65535), show_default=True)
    @with_appcontext
    def start_dev(host, port):
        """Apply pending migrations, verify the schema, then serve locally."""
        from flask_migrate import upgrade
        from werkzeug.serving import run_simple

        upgrade(directory=migrations_directory())
        check_database()
        # Flask suppresses app.run() inside a custom CLI command. Serve the
        # already installed Socket.IO WSGI middleware directly instead.
        run_simple(host, port, app, threaded=True)
