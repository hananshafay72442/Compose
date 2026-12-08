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
                    from .rooms.member_access import expire_suspensions
                    expire_suspensions()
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
    click.echo('University worker started. Moodle checks run about every five minutes and calendars every fifteen minutes.')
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

def email_loop(app):
    from .auth.password_reset import dispatch_password_resets
    from .auth.mail import AUTH_MAIL_CONFIG
    from .support.mail import dispatch_support_email, dispatch_support_replies

    configured = all(app.config.get(key) for key in AUTH_MAIL_CONFIG)
    click.echo('Email worker started. Resend account sender ' + ('configured.' if configured else 'unavailable.'))
    while True:
        for dispatch, name in ((dispatch_password_resets, 'Password recovery'), (dispatch_support_email, 'Support email'), (dispatch_support_replies, 'Support replies')):
            with app.app_context():
                try:
                    dispatch()
                except Exception:
                    db.session.rollback()
                    app.logger.error('%s worker failed. Check email and database configuration.', name)
                finally:
                    db.session.remove()
        time.sleep(10)

def register_commands(app):
    @app.cli.command('email-worker')
    def mail_worker():
        """Send queued recovery and support email in a dedicated process."""
        email_loop(app)

    @app.cli.command('background-workers')
    def combined():
        """Run independent reminder and university loops in a single process."""
        threads=[Thread(target=fn,args=(app,),daemon=True,name=fn.__name__) for fn in (reminder_loop,university_loop,email_loop)]
        for thread in threads:thread.start()
        # Exit if a worker dies unexpectedly, allowing the process supervisor to recover.
        while all(thread.is_alive() for thread in threads):
            time.sleep(1)
        raise RuntimeError('Background worker stopped unexpectedly')
