import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path

from flask_migrate import upgrade
from sqlalchemy import inspect, text

from app import create_app
from app.extensions import db
from app.models import User
from app.models.meetings import RoomMeeting
from app.moellim.models import MoodleActivity, MoodleConnection
from app.rooms.services import create_room


class UniversityMeetingsMigrationTest(unittest.TestCase):
    migrations = str(Path(__file__).resolve().parents[1] / 'migrations')

    def test_upgrade_from_either_deployed_revision(self):
        for original in ('e18b3c41f902', '6cc9b33e8821'):
            with self.subTest(original=original), tempfile.TemporaryDirectory() as temporary:
                class Settings:
                    TESTING = True
                    SECRET_KEY = 'university-meetings-migration-test'
                    SQLALCHEMY_DATABASE_URI = f'sqlite:///{Path(temporary) / "migration.db"}'

                app = create_app(Settings)
                with app.app_context():
                    upgrade(directory=self.migrations, revision=original)
                    user = User(name='Student', email='student@example.com', password_hash='unused')
                    db.session.add(user)
                    db.session.flush()
                    if original == 'e18b3c41f902':
                        db.session.add(MoodleConnection(user_id=user.id, token_ciphertext='fixture',
                                                        remote_user_id=10, display_name='Student',
                                                        details_json='{"source":"calendar"}', sync_failures=2))
                        db.session.add(MoodleActivity(user_id=user.id, source_key='event:1', kind='event',
                                                      title='Registration', course='Calendar', description='',
                                                      url='', due_date=date(2026, 12, 9)))
                    else:
                        room = create_room(user.id, 'Meeting room', '', 'project')
                        db.session.add(RoomMeeting(room_id=room.id, code='existing-meeting', host_id=user.id,
                                                   expires_at=datetime.now(timezone.utc).replace(tzinfo=None)))
                    db.session.commit()

                    upgrade(directory=self.migrations)
                    self.assertEqual(db.session.scalars(text('SELECT version_num FROM alembic_version')).all(),
                                     ['54a90c12fe31'])
                    self.assertIn('room_meetings', inspect(db.engine).get_table_names())
                    if original == 'e18b3c41f902':
                        connection = db.session.get(MoodleConnection, user.id)
                        self.assertEqual(connection.details_json, '{"source":"calendar"}')
                        self.assertEqual(connection.sync_failures, 2)
                        self.assertEqual(db.session.get(MoodleActivity, 1).due_date, date(2026, 12, 9))
                    else:
                        self.assertEqual(db.session.scalar(text('SELECT code FROM room_meetings')),
                                         'existing-meeting')
                        columns = {column['name'] for column in inspect(db.engine).get_columns('moodle_connections')}
                        self.assertTrue({'details_json', 'sync_failures'} <= columns)


if __name__ == '__main__':
    unittest.main()
