"""Management-only pagination and ownership; all DB operations are isolated in SQLite."""
from datetime import datetime
import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.api.v1.diaries import router
from app.api.deps import get_current_active_user, get_current_user_optional, get_db
from app.core.database import engine as actual_engine
from app.models.diary import Diary, DiaryImage
from app.models.user import User

class MomentsPaginationTest(unittest.TestCase):
    def setUp(self):
        guard = patch.object(actual_engine, 'connect', side_effect=AssertionError('actual DB forbidden'))
        guard.start()
        self.addCleanup(guard.stop)
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread':False}, poolclass=StaticPool)
        self.addCleanup(self.engine.dispose)
        for model in (User, Diary, DiaryImage): model.__table__.create(self.engine)
        self.stamp = datetime(2026, 1, 1)
        with Session(self.engine) as db:
            for i in (1, 2): db.add(User(id=i, username=f'fixture{i}', email=f'f{i}@test.invalid', hashed_password='fixture', is_active=True, is_superuser=i==1))
            for i in range(1, 87):
                db.add(Diary(id=i, title=f'Moment {i}', content=f'fixture {i}', user_id=1, created_at=self.stamp, updated_at=self.stamp, pinned=i in (1,2), is_public=i%2==0, location='fixture location', gallery_images=[{'src':'/fixture.png'}], tags=['fixture']))
            db.add(Diary(id=1000, title='other public',content='other',user_id=2,created_at=self.stamp,updated_at=self.stamp,is_public=True))
            db.add(Diary(id=1001, title='other private',content='other',user_id=2,created_at=self.stamp,updated_at=self.stamp,is_public=False))
            db.commit()
        self.app=FastAPI();self.app.include_router(router,prefix='/diaries')
        def isolated():
            with Session(self.engine) as db: yield db
        self.app.dependency_overrides[get_db]=isolated
        self.app.dependency_overrides[get_current_user_optional]=lambda:None
        self.client=TestClient(self.app)
        self.addCleanup(self.client.close)
        self.app.dependency_overrides[get_current_active_user]=lambda:User(id=1,username='fixture1',is_active=True,is_superuser=True)

    def get(self, query=''):
        r=self.client.get('/diaries/manage'+query)
        self.assertEqual(r.status_code,200,r.text)
        self.assertIn('no-store',r.headers.get('cache-control',''))
        return r.json()

    def test_all_pages_and_stable_global_pin_rank(self):
        a=self.get('?limit=20');self.assertEqual(a['total'],86);self.assertEqual(a['counts'],{'all':86,'public':43,'private':43})
        self.assertEqual([x['id'] for x in a['diaries'][:4]],[2,1,86,85]);self.assertTrue(a['diaries'][0]['pinned']);self.assertEqual(a['diaries'][0]['location'],'fixture location');self.assertEqual(a['diaries'][0]['gallery_images'],[{'src':'/fixture.png'}])
        pages=[x['id'] for skip in range(0,86,20) for x in self.get(f'?limit=20&skip={skip}')['diaries']]
        self.assertEqual(len(set(pages)),86);self.assertEqual(set(pages),set(range(1,87)))
        self.assertEqual(self.get('?skip=80')['page'],5)
    def test_visibility_filter_and_counts_are_owned(self):
        a=self.get('?visibility=private&skip=40&limit=20');self.assertEqual(a['total'],43);self.assertEqual(len(a['diaries']),3);self.assertTrue(all(not x['is_public'] and x['user_id']==1 for x in a['diaries']))
        b=self.get('?visibility=public');self.assertEqual(b['total'],43);self.assertTrue(all(x['is_public'] and x['user_id']==1 for x in b['diaries']))
        self.app.dependency_overrides[get_current_active_user]=lambda:User(id=2,username='fixture2',is_active=True,is_superuser=False)
        c=self.get();self.assertEqual(c['counts'],{'all':2,'public':1,'private':1});self.assertEqual({x['id'] for x in c['diaries']},{1000,1001})
    def test_auth_required_and_legacy_public_unchanged(self):
        del self.app.dependency_overrides[get_current_active_user]
        self.assertEqual(self.client.get('/diaries/manage').status_code,401)
        r=self.client.get('/diaries/?limit=100');self.assertEqual(r.status_code,200);self.assertEqual(r.json()['total'],44);self.assertNotIn('counts',r.json());self.assertTrue(all(x['is_public'] for x in r.json()['diaries']))
        self.assertEqual(self.client.get('/diaries/manage?visibility=invalid').status_code,401)