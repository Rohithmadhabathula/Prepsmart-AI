"""Run in Flask-capable project venv. Local temp account DB only."""
import sys,tempfile,unittest,os
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import auth_api
from auth_store import Store
from server import app

class API(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.env=patch.dict(os.environ,{'PREPSMART_AUTH_REQUIRED':'1'});self.env.start()
        self.db=Store(database_url='',path=Path(self.tmp.name)/'test.sqlite3');self.db.init()
        self.old=auth_api._store;auth_api._store=self.db
        self.client=app.test_client()
    def tearDown(self):
        auth_api._store=self.old;self.env.stop();self.tmp.cleanup()
    def register(self):
        return self.client.post('/api/auth/register',json={'email':'a@example.test','name':'User','password':'Valid-password-123','role':'admin'})
    def test_unauthenticated_and_unprivileged(self):
        self.assertEqual(self.client.get('/api/auth/status').json['mode'],'server')
        self.assertEqual(self.client.get('/api/admin/users').status_code,401)
        self.assertEqual(self.client.post('/api/doom/chat',json={}).status_code,401)
        r=self.register();self.assertEqual(r.status_code,200);self.assertIn('HttpOnly',r.headers['Set-Cookie'])
        self.assertEqual(r.json['user']['role'],'user')
        self.assertEqual(self.client.get('/api/admin/users').status_code,403)
        self.assertEqual(self.client.post('/api/auth/profile',json={'name':'New','domain':'Data','role':'admin'}).json['user']['role'],'user')
        self.assertEqual(self.client.post('/api/auth/logout',json={}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/session').status_code,401)
    def test_cross_origin_and_admin_disable(self):
        r=self.client.post('/api/auth/login',json={},headers={'Origin':'https://unexpected.example'})
        self.assertEqual(r.status_code,403)
        u=self.register().json['user']
        self.db.create('admin@example.test','Admin','Admin-password-123',role='admin')
        admin=app.test_client()
        self.assertEqual(admin.post('/api/auth/login',json={'email':'admin@example.test','password':'Admin-password-123'}).status_code,200)
        self.assertEqual(admin.get('/api/admin/users').status_code,200)
        self.assertEqual(admin.post('/api/admin/users/status',json={'id':u['id'],'active':False}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/session').status_code,401)
if __name__=='__main__':unittest.main()
