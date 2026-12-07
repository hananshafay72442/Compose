"""Exercise an existing database through the university schema upgrade."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from flask_migrate import upgrade
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app import create_app
from app.extensions import db
from app.readiness import check_database, expected_heads, migrations_directory


class DatabaseReadinessTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        class Config:
            TESTING = True
            SECRET_KEY = 'schema-upgrade-test'
            SQLALCHEMY_DATABASE_URI = 'sqlite:///' + str(Path(self.temp.name) / 'legacy.db')
            SQLALCHEMY_TRACK_MODIFICATIONS = False
        self.app = create_app(Config)
        self.context = self.app.app_context()
        self.context.push()
        self.client = self.app.test_client()
        self.runner = self.app.test_cli_runner()
        upgrade(directory=migrations_directory(), revision='3c71e9b04a62')

    def tearDown(self):
        db.session.remove()
        db.engine.dispose()
        self.context.pop()
        self.temp.cleanup()

    def test_old_database_is_unready_then_recovers_after_upgrade(self):
        response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json['code'], 'database_migration_required')
        result = self.runner.invoke(args=['check-db'])
        self.assertNotEqual(result.exit_code, 0)
        self.assertIn('flask --app wsgi db upgrade', result.output)
        upgrade(directory=migrations_directory())
        self.assertEqual(self.client.get('/api/health').json, {'status': 'ok'})
        self.assertEqual(self.runner.invoke(args=['check-db']).exit_code, 0)

    def test_existing_activity_survives_and_failing_notification_query_recovers(self):
        # Seed using the previous schema, rather than building a fresh current DB.
        from app.models import User
        db.session.add(User(id=1, name='Student', email='student@example.com', password_hash='unused'))
        db.session.flush()
        db.session.execute(text("""INSERT INTO moodle_activities
            (user_id, source_key, kind, title, course, description, url, created_at, notified)
            VALUES (1, 'assign:legacy', 'assignment', 'Existing report', 'CS101', '',
                'https://example.edu/assignment', CURRENT_TIMESTAMP, 1)"""))
        db.session.commit()
        with self.client.session_transaction() as session:
            session['user_id'] = 1
        with self.assertRaises(OperationalError):
            self.client.get('/api/moellim/notifications')
        db.session.remove()
        upgrade(directory=migrations_directory())
        response = self.client.get('/api/moellim/notifications')
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(response.json['notifications'][0]['title'], 'Existing report')
        self.assertEqual(response.json['unread'], 1)
        self.assertEqual(self.client.get('/api/moellim').status_code, 200)
        # Re-running the upgrade is safe for the existing data.
        upgrade(directory=migrations_directory())
        self.assertEqual(self.client.get('/api/moellim/notifications').json['unread'], 1)

    def test_stamping_without_ddl_does_not_pass_readiness(self):
        # Stamp the current graph without DDL, even after another feature adds a head.
        db.session.execute(text('DELETE FROM alembic_version'))
        for revision in expected_heads(migrations_directory()):
            db.session.execute(text('INSERT INTO alembic_version (version_num) VALUES (:revision)'),
                               {'revision': revision})
        db.session.commit()
        with self.assertRaises(OperationalError):
            check_database()
        self.assertNotEqual(self.runner.invoke(args=['check-db']).exit_code, 0)

    def test_development_start_migrates_before_serving(self):
        def serve(host, port, app, **options):
            check_database()
            self.assertEqual(port, 5001)
            self.assertEqual(host, '127.0.0.1')
        with patch('werkzeug.serving.run_simple', side_effect=serve) as server:
            result = self.runner.invoke(args=['start-dev', '--port', '5001'])
        self.assertEqual(result.exit_code, 0, result.output)
        server.assert_called_once()

    def test_development_start_does_not_serve_when_migration_fails(self):
        with patch('flask_migrate.upgrade', side_effect=RuntimeError('migration failed')), \
                patch('werkzeug.serving.run_simple') as server:
            result = self.runner.invoke(args=['start-dev'])
        self.assertNotEqual(result.exit_code, 0)
        server.assert_not_called()
