from datetime import timedelta
from uuid import uuid4
import base64
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from unittest.mock import patch
from app.models.chat import ChatSettings,ChatRoom,ChatIdentity,ChatMessage,ChatModeration
from app.models.chat_push import ChatPushSubscription
from app.services.chat_service import utcnow,ChatError
from app.services.chat_push import validate_subscription,upsert_subscription,remove_subscription,send_to_room,public_config,endpoint_hash

def key(raw):return base64.urlsafe_b64encode(raw).decode().rstrip('=')
P=key(b'\x04'+b'X'*64);A=key(b'Y'*16)
URL='https://fcm.googleapis.com/fcm/send/device-private-1'
@pytest.fixture
def db():
    import app.models.chat as models
    engine=create_engine('sqlite://')
    for name in ('ChatSettings','ChatRoom','ChatIdentity','ChatMessage','ChatModeration','ChatMention'):
        model=getattr(models,name);model.__table__.create(engine)
    ChatPushSubscription.__table__.create(engine)
    with sessionmaker(bind=engine)() as s:
        s.add_all([ChatSettings(id=1,enabled=True,allow_guest_read=True),ChatRoom(id=1,slug='fixture',title='公开',is_public=True,is_active=True),ChatRoom(id=2,slug='private-fixture',title='私密',is_public=False,is_active=True)])
        for i in range(1,5):s.add(ChatIdentity(id=i,public_id=str(uuid4()),nickname=f'fixture-{i}',token_hash=str(i)*64,role='guest',expires_at=utcnow()+timedelta(days=1),is_active=True))
        s.add(ChatMessage(id=1,room_id=1,identity_id=1,client_id=str(uuid4()),text='private content must not leak'))
        s.commit();yield s
    engine.dispose()

def test_fixed_provider_and_keys_only():
    assert validate_subscription(URL,P,A)==URL
    for url in ['http://fcm.googleapis.com/a','https://127.0.0.1/a','https://fcm.googleapis.com.evil/a','https://evil@fcm.googleapis.com/a','https://fcm.googleapis.com:443/a','https://fcm.googleapis.com/a#secret','https://fcm.googleapis.com\\@evil/a']:
        with pytest.raises(ValueError):validate_subscription(url,P,A)
    with pytest.raises(ValueError):validate_subscription(URL,'bad',A)
    with patch.dict('os.environ',{'BLOG_CHAT_PUSH_ENABLED':'0'}):assert public_config()=={'enabled':False,'public_key':None}

def test_explicit_subscriptions_and_safe_mock_delivery(db):
    room=db.get(ChatRoom,1)
    for i,mode in [(1,'all'),(2,'all'),(3,'mentions'),(4,'all')]:
        identity=db.get(ChatIdentity,i);upsert_subscription(db,identity,room,URL+str(i),P,A,mode)
    with pytest.raises(ChatError):upsert_subscription(db,db.get(ChatIdentity,2),room,URL+'1',P,A,'all')
    seen=[]
    def deliver(row,payload,config):seen.append((row.identity_id,payload));return 201
    assert send_to_room(db,1,1,{4},{},deliver)==1
    assert seen==[(2,{'room_id':1,'message_id':1,'mention':False})]
    assert remove_subscription(db,db.get(ChatIdentity,2),1,endpoint_hash(URL+'2'))=={'subscribed':False}
    assert send_to_room(db,1,1,{4},{},deliver)==0
    assert send_to_room(db,2,1,set(),{},deliver)==0
    with pytest.raises(ChatError):upsert_subscription(db,db.get(ChatIdentity,2),db.get(ChatRoom,2),URL+'2',P,A,'all')
    assert send_to_room(db,1,1,set(),{},lambda *args:410)==0
    assert not db.query(ChatPushSubscription).filter_by(identity_id=4).first()

def test_mentions_and_expired_session_never_deliver(db):
    from app.models.chat import ChatMention
    room=db.get(ChatRoom,1);second=db.get(ChatIdentity,2);third=db.get(ChatIdentity,3)
    upsert_subscription(db,second,room,URL+'2',P,A,'mentions');upsert_subscription(db,third,room,URL+'3',P,A,'all')
    db.add(ChatMention(message_id=1,identity_id=2));third.expires_at=utcnow()-timedelta(seconds=1);db.commit()
    seen=[]
    assert send_to_room(db,1,1,set(),{},lambda row,payload,config:(seen.append((row.identity_id,payload)) or 202))==1
    assert seen==[(2,{'room_id':1,'message_id':1,'mention':True})]
