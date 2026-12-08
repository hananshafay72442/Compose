"""Trusted Hocuspocus bridge. Browser clients use short-lived document tickets."""
import base64,hmac,re
from flask import Blueprint,current_app,request,abort
from itsdangerous import URLSafeTimedSerializer,BadSignature
from sqlalchemy import select
from .extensions import db,csrf
from .models import Room,RoomMember,RoomDocument,User
from .models.messaging import utc_now
from .rooms.moderation_services import record_action
from .models.room_permissions import MemberAccess
from .contributions import credit

collaboration_bp=Blueprint('collaboration_bridge',__name__,url_prefix='/internal/collaboration')

def serializer():
    return URLSafeTimedSerializer(current_app.secret_key,salt='compose-hocuspocus-ticket-v1')

@collaboration_bp.before_request
def trusted():
    secret=current_app.config.get('COLLAB_INTERNAL_SECRET','')
    supplied=request.headers.get('X-Collaboration-Secret','')
    if not isinstance(secret,str) or len(secret)<32 or not hmac.compare_digest(secret.encode(),supplied.encode()): abort(404)
    request.max_content_length=4*1024*1024

def data():
    value=request.get_json(silent=True)
    if not isinstance(value,dict): abort(400)
    return value

def document(name,lock=False):
    if not isinstance(name,str) or not re.fullmatch(r'doc-[1-9][0-9]{0,9}',name): abort(404)
    did=int(name[4:])
    if did>2147483647: abort(404)
    row=db.session.get(RoomDocument,did)
    if not row: abort(404)
    room=db.session.get(Room,row.room_id,with_for_update=lock,populate_existing=lock)
    if not room: abort(404)
    if lock: row=db.session.get(RoomDocument,did,with_for_update=True,populate_existing=True)
    if not row: abort(404)
    return row,room

def valid_identity(uid,version):
    return type(uid) is int and 0<uid<=2147483647 and type(version) is int and 0<=version<=2147483647

def identity(room,uid,version):
    if not valid_identity(uid,version): abort(403)
    user=db.session.get(User,uid)
    if not user or user.session_version!=version or not db.session.get(RoomMember,(room.id,uid)): abort(403)
    access=db.session.get(MemberAccess,(room.id,uid))
    return {'uid':uid,'version':version,'name':user.name,'readOnly':bool(room.archived_at or (uid!=room.owner_id and access and access.suspended_until and access.suspended_until>utc_now()))}

@collaboration_bp.post('/authenticate')
@csrf.exempt
def authenticate():
    value=data()
    token=value.get('token')
    if not isinstance(token,str) or not 1<=len(token)<=4096: abort(403)
    try: claims=serializer().loads(token,max_age=120)
    except (BadSignature,TypeError,ValueError): abort(403)
    if not isinstance(claims,dict) or claims.get('document')!=value.get('document'): abort(403)
    _,room=document(value['document'])
    return identity(room,claims.get('uid'),claims.get('version'))

@collaboration_bp.post('/authorize')
@csrf.exempt
def authorize():
    value=data()
    name,uid,version=value.get('document'),value.get('uid'),value.get('version')
    if not isinstance(name,str) or not re.fullmatch(r'doc-[1-9][0-9]{0,9}',name): abort(404)
    did=int(name[4:])
    if did>2147483647 or not valid_identity(uid,version): abort(403)
    # Hot path: a single narrow authorization query; never fetch Yjs state or document text.
    row=db.session.execute(select(User.name,Room.archived_at,MemberAccess.suspended_until,Room.owner_id).select_from(RoomDocument)
        .join(Room,Room.id==RoomDocument.room_id)
        .join(RoomMember,(RoomMember.room_id==Room.id)&(RoomMember.user_id==uid))
         .join(User,User.id==RoomMember.user_id)
        .outerjoin(MemberAccess,(MemberAccess.room_id==Room.id)&(MemberAccess.user_id==uid))
        .where(RoomDocument.id==did,User.session_version==version)).first()
    if not row: abort(403)
    return {'uid':uid,'version':version,'name':row[0],'readOnly':bool(row[1] or (uid!=row[3] and row[2] and row[2]>utc_now()))}

@collaboration_bp.post('/load')
@csrf.exempt
def load():
    value=data()
    row,room=document(value.get('document'))
    identity(room,value.get('uid'),value.get('version'))
    return {'state':base64.b64encode(row.y_state).decode() if row.y_state else None,'blocks':row.blocks}

@collaboration_bp.post('/store')
@csrf.exempt
def store():
    value=data()
    row,room=document(value.get('document'),lock=True)
    try: state=base64.b64decode(value.get('state',''),validate=True)
    except (TypeError,ValueError): abort(400)
    if not state or len(state)>2*1024*1024: abort(413)
    blocks=value.get('blocks')
    if not isinstance(blocks,list) or len(blocks)>200: abort(400)
    seen=set()
    clean=[]
    for b in blocks:
        if not isinstance(b,dict): abort(400)
        bid,kind,text=b.get('id'),b.get('kind'),b.get('text')
        if not isinstance(bid,str) or not re.fullmatch(r'[0-9a-f-]{36}',bid) or bid in seen or kind not in ('paragraph','heading','list','table','link') or not isinstance(text,str) or len(text)>12000: abort(400)
        seen.add(bid)
        block={'id':bid,'kind':kind,'text':text}
        align=b.get('align','left')
        if align not in ('left','center','right','justify'): abort(400)
        if align!='left': block['align']=align
        if 'runs' in b:
            runs=b['runs']
            marks=('bold','italic','underline','fontSize','color','highlight')
            def valid_mark(key, value):
                if key in ('bold','italic','underline'): return value is True
                if key == 'fontSize': return type(value) is int and 8 <= value <= 72
                if key == 'color': return isinstance(value,str) and re.fullmatch(r'#[0-9a-f]{6}',value) is not None
                if key == 'highlight': return value in ('#ffff00','#00ff00','#00ffff','#ff00ff','#ff0000','#c0c0c0')
                return False
            if not isinstance(runs,list) or len(runs)>12000: abort(400)
            for run in runs:
                if not isinstance(run,dict) or not isinstance(run.get('text'),str) or not run['text'] or any(k!='text' and not valid_mark(k,v) for k,v in run.items()): abort(400)
            if ''.join(run['text'] for run in runs)!=text: abort(400)
            if any(any(run.get(m) for m in marks) for run in runs): block['runs']=runs
        clean.append(block)
    search='\n'.join(b['text'] for b in clean)
    if len(search.encode('utf-8'))>60000: abort(413)
    if value.get('seed') is True:
        if row.y_state is None:
            row.y_state=state
            db.session.commit()
        return {'ok':True}
    if row.y_state==state: return {'ok':True}
    if room.archived_at: abort(403)
    row.y_state=state
    before=[{k:b[k] for k in ('id','kind','text','runs','align') if k in b} for b in row.blocks]
    if before!=clean:
        row.revision+=1
        row.blocks=[{**b,'version':row.revision} for b in clean]
        row.search_text=search
        row.updated_at=utc_now()
        contributors=value.get('contributors',[])
        if isinstance(contributors,list):
            for uid in set(x for x in contributors[:100] if type(x) is int):
                if credit(room.id,uid,'document',row.id,row.title,daily=True):
                    record_action(room.id,uid,'document.edit','document',row.id,'Collaborative editing session saved.')
    db.session.commit()
    return {'ok':True}
