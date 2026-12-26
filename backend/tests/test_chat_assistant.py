"""Chat assistant tests; no real provider, no operator DB."""
import unittest
from datetime import datetime, timedelta
from unittest.mock import AsyncMock, patch
from uuid import uuid4
from fastapi import FastAPI, Depends
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.api.deps import get_current_active_superuser
from app.core.database import get_db, engine as application_engine
from app.models.chat import ChatSettings, ChatRoom, ChatIdentity, ChatModeration
from app.services.chat_service import TOKEN_PREFIX
from app.models.chat_assistant import ChatAssistantConfig, ChatAssistantTask
from app.api.v1 import chat_assistant
from app.schemas.ai import AIChatResponse, AIMessage, AIProvider, MessageRole
import hashlib

class ChatAssistantTest(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
        for model in (ChatSettings,ChatRoom,ChatIdentity,ChatModeration,ChatAssistantConfig,ChatAssistantTask):
            model.__table__.create(self.engine)
        self.Session=sessionmaker(bind=self.engine)
        self.token=TOKEN_PREFIX+"a"*43
        self.other=TOKEN_PREFIX+"b"*43
        with self.Session.begin() as db:
            db.add_all([ChatSettings(id=1),ChatRoom(id=1,slug="test",title="测试大厅"),ChatRoom(id=2,slug="private",title="私密",is_public=False)])
            for i,t in enumerate((self.token,self.other),1):
                db.add(ChatIdentity(id=i,public_id=str(uuid4()),nickname=f"guest{i}",token_hash=hashlib.sha256(t.encode()).hexdigest(),expires_at=datetime.utcnow()+timedelta(days=1)))
        self.app=FastAPI()
        self.app.include_router(chat_assistant.router)
        self.app.include_router(chat_assistant.admin_router,prefix="/api/v1/chat-admin",dependencies=[Depends(get_current_active_superuser)])
        def isolated():
            with self.Session() as db: yield db
        self.app.dependency_overrides[get_db]=isolated
        self.app.dependency_overrides[get_current_active_superuser]=lambda: object()
        self.client=TestClient(self.app)
        self.block=patch.object(application_engine,"connect",side_effect=AssertionError("operator DB forbidden"))
        self.block.start()
        self.provider=AsyncMock(return_value=AIChatResponse(provider=AIProvider.GLM,model="fixture-model",message=AIMessage(role=MessageRole.ASSISTANT,content="fixture answer"),usage={"prompt_tokens":3,"completion_tokens":4}))
        self.patch=patch.object(chat_assistant,"run_provider",self.provider)
        self.patch.start()
        self.available=patch.object(chat_assistant,"available_provider",return_value=True);self.available.start()
        self.admin="/api/v1/chat-admin/assistant"
        self.public="/public/chat/assistant"
    def tearDown(self):
        self.available.stop();self.patch.stop();self.block.stop();self.client.close();self.engine.dispose()
    def headers(self,token=None):
        return {"Authorization":"Bearer "+(token or self.token)}
    def cfg(self, **extra):
        return self.client.patch(self.admin+"/settings",json={"enabled":True,"allow_guests":True,"room_ids":[1],"daily_limit":3,**extra})
    def test_disabled_and_explicit_consent(self):
        self.assertFalse(self.client.get(self.public+"/status",params={"room_id":1}).json()["enabled"])
        self.assertEqual(self.client.post(self.public+"/ask",headers=self.headers(),json={"room_id":1,"prompt":"test","consent":True}).status_code,403)
        self.assertEqual(self.cfg().status_code,200)
        self.assertEqual(self.client.post(self.public+"/ask",headers=self.headers(),json={"room_id":1,"prompt":"test","consent":False}).status_code,422)
        self.provider.assert_not_called()
    def test_room_scope_and_result_privacy(self):
        self.assertEqual(self.cfg().status_code,200)
        self.assertEqual(self.client.post(self.public+"/ask",headers=self.headers(),json={"room_id":2,"prompt":"test","consent":True}).status_code,403)
        res=self.client.post(self.public+"/ask",headers=self.headers(),json={"room_id":1,"prompt":"hello","consent":True})
        self.assertEqual(res.status_code,200,res.text)
        task=res.json()
        self.assertEqual(task["answer"],"fixture answer")
        self.assertEqual(self.client.get(self.public+"/tasks/"+str(task["id"]),headers=self.headers(self.other)).status_code,404)
        self.assertEqual(self.client.get(self.public+"/tasks/"+str(task["id"]),headers=self.headers()).json()["answer"],"fixture answer")
    def test_budget_and_audit(self):
        self.cfg(daily_limit=1)
        self.assertEqual(self.client.post(self.public+"/ask",headers=self.headers(),json={"room_id":1,"prompt":"hi","consent":True}).status_code,200)
        self.assertEqual(self.client.post(self.public+"/ask",headers=self.headers(self.other),json={"room_id":1,"prompt":"hi","consent":True}).status_code,429)
        data=self.client.get(self.admin+"/tasks").json()
        self.assertEqual(data["daily_requests"],1)
        self.assertEqual(data["output_tokens"],4)
        self.assertNotIn("fixture answer",str(data))
    def test_invalid_provider_and_private_room_configuration(self):
        self.assertEqual(self.cfg(provider="unknown").status_code,422)
        self.assertEqual(self.cfg(room_ids=[2]).status_code,422)
        self.provider.assert_not_called()

if __name__=="__main__": unittest.main()



