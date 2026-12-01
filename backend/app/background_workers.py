"""Share one Flask process between two independent background loops."""
import time
from threading import Thread
import click
from .extensions import db

def reminder_loop(app):
    from .messaging.scheduled import dispatch_scheduled
    from .notifications.room_push import generate_offline_deadlines,deliver_room_push,push_configured
    with app.app_context():
        click.echo('Reminder worker started. Browser push '+('enabled.' if push_configured() else 'disabled.'))
    next_scan=0.0
    while True:
        # A fresh application context and session for every iteration, per thread.
        with app.app_context():
            try:
                dispatch_scheduled()
                if time.monotonic()>=next_scan:
                    next_scan=time.monotonic()+30
                    generate_offline_deadlines()
                    from .moellim.worker import generate_deadline_reminders, deliver_push
                    generate_deadline_reminders()
                    deliver_push()
                    from .notifications.services import generate_due, deliver_push as deliver_event_push
                    generate_due()
                    deliver_event_push()
                deliver_room_push()
            except Exception:
                db.session.rollback()
                app.logger.exception('Reminder worker iteration failed')
            finally:
                db.session.remove()
        time.sleep(10)

def university_loop(app):
    from .moellim.worker import synchronize_due,deliver_push
    click.echo('Moellim worker started. Synchronization interval is five minutes.')
    while True:
        with app.app_context():
            try:
                synchronize_due()
                deliver_push()
            except Exception:
                db.session.rollback()
                app.logger.error('Moellim worker iteration failed. Check database and encryption configuration.')
            finally:
                db.session.remove()
        time.sleep(10)

def recovery_loop(app):
    from .auth.password_reset import dispatch_password_resets
    while True:
        with app.app_context():
            try:
                dispatch_password_resets()
            except Exception:
                db.session.rollback()
                app.logger.error('Password recovery worker failed. Check email and database configuration.')
            finally:
                db.session.remove()
        time.sleep(10)

def register_commands(app):
    @app.cli.command('background-workers')
    def combined():
        """Run independent reminder and university loops in a single process."""
        threads=[Thread(target=fn,args=(app,),daemon=True,name=fn.__name__) for fn in (reminder_loop,university_loop,recovery_loop)]
        for thread in threads:thread.start()
        # Exit if a worker dies unexpectedly, allowing the process supervisor to recover.
        while all(thread.is_alive() for thread in threads):
            time.sleep(1)
        raise RuntimeError('Background worker stopped unexpectedly')
