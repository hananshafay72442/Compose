"""Local-only marketing fixtures; never connect to production or external accounts."""
import json, os, tempfile
from datetime import timedelta
from pathlib import Path
from uuid import uuid4
from app import create_app
from app.extensions import db,socketio
from app.models import *
from app.models.messaging import utc_now
from app.auth.services import hash_password
from flask import session

root=Path(tempfile.mkdtemp(prefix='compose-film-'))
class Config:
    SECRET_KEY='local-film-session-not-production'
    SQLALCHEMY_DATABASE_URI='sqlite:///'+str(root/'demo.db')
    SQLALCHEMY_TRACK_MODIFICATIONS=False
    PERFORMANCE_LIMITS_ENABLED=False
    PUBLIC_APP_URL='http://127.0.0.1:5173'
    MOODLE_URL='https://moellim.riphah.edu.pk'
    MOODLE_TOKEN_KEY=''
    MOODLE_SERVICE='moodle_mobile_app'
    COLLAB_INTERNAL_SECRET=os.environ['COLLAB_INTERNAL_SECRET']
app=create_app(Config)
with app.app_context():
    db.create_all()
    now=utc_now()
    users=[User(name=n,email=n.lower()+'@example.invalid',password_hash=hash_password('local-demo-only'),email_verified_at=now,avatar='portrait-'+str(i+1)) for i,n in enumerate(['Alex','Sam','Taylor'])]
    db.session.add_all(users);db.session.flush()
    a,b,c=[u.id for u in users]
    rooms=[Room(token='314159',room_name='Atlas Studio',description='Design a better campus experience.',preset='project',owner_id=a,whiteboard_enabled=True),
           Room(token='271828',room_name='Study Collective',description='Shared notes and weekly study sessions.',preset='university',owner_id=a),
           Room(token='161803',room_name='Launch Team',description='Plan, review, and deliver.',preset='project',owner_id=a,whiteboard_enabled=True)]
    db.session.add_all(rooms);db.session.flush()
    r=rooms[0].id
    for room in rooms:
        for uid in (a,b,c): db.session.add(RoomMember(room_id=room.id,user_id=uid,role='owner' if uid==a else 'member'))
    group=RoomGroup(room_id=r,name='General',messaging_mode='inherit')
    db.session.add_all([group,RoomGroup(room_id=r,name='Design',messaging_mode='inherit'),RoomGroup(room_id=r,name='Research',messaging_mode='inherit')]);db.session.flush()
    for i,(uid,body) in enumerate([(b,'The research notes are ready for review.'),(c,'I added the wireframes to our board.'),(a,'Great! Let’s finish the prototype before Friday.'),(b,'I’ll handle the usability checklist.'),(c,'The latest report is in the library.')]):
        db.session.add(RoomMessage(room_id=r,group_id=group.id,sender_id=uid,kind='text',body=body,client_id=str(uuid4()),created_at=now-timedelta(minutes=24-i*3)))
    db.session.add_all([Announcements(room_id=r,creator_id=a,title='Prototype review',announcement='Bring your latest design notes to our next session.'),
       Announcements(room_id=rooms[1].id,creator_id=a,title='Study session',announcement='Review the shared material before our discussion.')])
    for i,(title,status,priority) in enumerate([('Research summary','completed','medium'),('Design wireframes','completed','high'),('Build prototype','in_progress','high'),('Usability testing','todo','medium'),('Prepare final report','todo','low')]):
        db.session.add(RoomTask(room_id=r,creator_id=a,assignee_id=[a,b,c][i%3],title=title,description='Atlas project milestone',status=status,priority=priority,category='task',checklist=[],due_at=now+timedelta(days=i+1)))
    for i,title in enumerate(['Prototype review','Submit project report','Team presentation']):
        db.session.add(RoomDeadline(room_id=r,creator_id=a,title=title,description='Atlas Studio milestone',due_at=now+timedelta(days=i+1)))
    doc=RoomDocument(room_id=r,author_id=a,title='Atlas project brief',topic='Design',blocks=[{'id':str(uuid4()),'kind':k,'text':v,'version':1} for k,v in [('heading','A better campus experience'),('paragraph','We are designing a clear, accessible way to organize student projects.'),('heading','Our goals'),('list','Research student needs\nBuild a working prototype\nTest with our team')]],search_text='Atlas project brief',revision=1)
    db.session.add(doc)
    folder=ResourceFolder(room_id=r,creator_id=a,name='Research',description='Project references')
    db.session.add(folder);db.session.flush()
    for i,title in enumerate(['Interview findings','Design guidelines','Meeting notes','Testing checklist','Project scope']):
        db.session.add(Resource(room_id=r,author_id=[a,b,c][i%3],folder_id=folder.id,title=title,description='Shared Atlas reference',kind='note',content='Demo notes for the Atlas project.',tags=['design','research'],version='1',status='published',pinned=i==0))
    pins=[]
    for i,(title,body,x,y,color) in enumerate([('Research','Understand student needs',140,130,'lavender'),('Prototype','Turn ideas into screens',450,150,'paper'),('Test','Review the experience',760,280,'lavender'),('Launch','Share the final project',450,470,'paper')]):
        pin=VisualPin(room_id=r,creator_id=a,kind='note',lane='ideas',color=color,position=i,canvas_x=x,canvas_y=y,content={'title':title,'body':body})
        db.session.add(pin);pins.append(pin)
    db.session.flush()
    for i in (0,1): db.session.add(VisualThread(room_id=r,pin_a_id=pins[i].id,pin_b_id=pins[i+1].id,creator_id=a))
    for i,(tool,points,color,label) in enumerate([
      ('rectangle',[(150,160),(350,260)],'#6452eb',None),('text',[(190,205)],'#6452eb','Research'),
      ('arrow',[(350,210),(450,210)],'#6452eb',None),('rectangle',[(450,160),(650,260)],'#245be2',None),
      ('text',[(485,205)],'#245be2','Prototype'),('arrow',[(650,210),(750,210)],'#245be2',None),
      ('ellipse',[(750,155),(930,270)],'#23734f',None),('text',[(795,205)],'#23734f','Test')]):
        elem={'tool':tool,'points':[{'x':x,'y':y} for x,y in points],'color':color,'strokeWidth':4 if tool!='text' else 2.5}
        if label: elem['text']=label
        db.session.add(BoardElement(room_id=r,author_id=a,action_key=str(uuid4()),element=elem))
    db.session.flush()
    # Demo contribution records refer to actual demo work; no external commit claims.
    for i in range(18):
        db.session.add(Contribution(room_id=r,user_id=[a,b,c][i%3],credit_key='demo:'+str(i),kind='document',source_id=doc.id,title=doc.title,created_at=now-timedelta(days=i//2)))
    db.session.add(RoomAlert(room_id=r,user_id=a,event_key='demo-assignment',kind='assignment',group_key='task:3',title='Build prototype',source={'kind':'task','id':3}))
    db.session.commit()
    # Sign a session for the two isolated browser contexts only, without changing app routes.
    ser=app.session_interface.get_signing_serializer(app)
    Path('/tmp/compose-film.json').write_text(json.dumps({'cookie':ser.dumps({'user_id':a,'version':0}), 'second':ser.dumps({'user_id':b,'version':0}),'room':'314159','group':group.id,'document':doc.id,'folder':folder.id,'pins':[p.id for p in pins]}))
socketio.run(app,host='127.0.0.1',port=5000,allow_unsafe_werkzeug=True)
