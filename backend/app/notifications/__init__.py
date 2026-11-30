import time
import click
from flask import Blueprint

notifications_bp = Blueprint('notifications', __name__, url_prefix='/api/notifications')
from . import routes


def register_commands(app):
    @app.cli.command('generate-push-keys')
    def keys():
        """Print a new VAPID key pair. Store it in environment secrets, never Git."""
        import base64
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
        private = ec.generate_private_key(ec.SECP256R1())
        encode = lambda value: base64.urlsafe_b64encode(value).decode().rstrip('=')
        click.echo('VAPID_PRIVATE_KEY=' + encode(private.private_numbers().private_value.to_bytes(32, 'big')))
        click.echo('VAPID_PUBLIC_KEY=' + encode(private.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)))

    @app.cli.command('dispatch-reminders')
    def dispatch():
        """Dispatch due event reminders once (for a minutely cron job)."""
        from .room_push import generate_offline_deadlines, deliver_room_push
        from ..messaging.scheduled import dispatch_scheduled
        generate_offline_deadlines()
        from ..moellim.worker import generate_deadline_reminders, deliver_push
        generate_deadline_reminders()
        deliver_push()
        click.echo(f'Sent {dispatch_scheduled()} scheduled messages.')
        click.echo(f'Sent {deliver_room_push()} room pushes.')

    @app.cli.command('reminders-worker')
    def worker():
        """Keep dispatching reminders in a dedicated background process."""
        from ..background_workers import reminder_loop
        reminder_loop(app)
