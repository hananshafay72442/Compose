from wtforms import Form, SelectField, StringField, TextAreaField
from wtforms.validators import DataRequired, Length, Regexp


class CreateRoomForm(Form):
    roomName = StringField(validators=[DataRequired(), Length(max=60)])
    description = TextAreaField(validators=[Length(max=200)])
    preset = SelectField(choices=[("university", "University"), ("project", "Project")])


class JoinRoomForm(Form):
    token = StringField(validators=[
        DataRequired(), Regexp(r"^[0-9]{6}$", message="Enter a 6-digit room token.")
    ])
