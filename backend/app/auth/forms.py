from wtforms import Form, StringField, PasswordField
from wtforms.validators import (
    DataRequired,
    Email,
    Length,
    EqualTo
)

class VerificationEmailForm(Form):
    email = StringField(
        validators=[
            DataRequired(),
            Email(),
            Length(max=254),
        ]
    )

class AccountDetailsForm(VerificationEmailForm):
    name = StringField(
        validators=[
            DataRequired(),
            Length(min=1, max=100),
        ]
    )

class RegistrationForm(AccountDetailsForm):
    password = PasswordField(
        validators=[
            DataRequired(),
            Length(min=15, max=128),
        ]
    )

    confirm_password = PasswordField(
        validators=[
            DataRequired(),
            EqualTo("password", message="Passwords must match."),
        ]
    )

class LoginForm(Form):
    email = StringField(
        validators=[
            DataRequired(),
            Email(),
            Length(max=254),
        ]
    )

    password = PasswordField(
        validators=[
            DataRequired(),
            Length(max=128),
        ]
    )

class ResetPasswordForm(Form):
    password = PasswordField(validators=[DataRequired(), Length(min=15, max=128)])
    confirm_password = PasswordField(validators=[DataRequired(), EqualTo('password', message='Passwords must match.')])
