import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from flask import Flask
import auth_api
from auth_store import Store, academic_details

class AccountRegression(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.env = patch.dict(os.environ, {'PREPSMART_AUTH_REQUIRED':'1'})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.db = Store(database_url='', path=Path(self.temp.name)/'test.sqlite3')
        self.db.init()
        self.store_patch = patch.object(auth_api, '_store', self.db)
        self.store_patch.start()
        self.addCleanup(self.store_patch.stop)
        app = Flask(__name__)
        app.testing = True
        auth_api.init_auth(app)
        self.client = app.test_client()
        self.password = 'Test-only-password-123'
        self.admin = self.db.create('admin@example.test','Admin',self.password,role='admin')

    def login(self,email):
        return self.client.post('/api/auth/login',json={'email':email,'password':self.password})

    def register(self,email,age,education):
        return self.client.post('/api/auth/register',json={'email':email,'name':'Test User','password':self.password,'age':age,'education':education})

    def test_registration_and_logout(self):
        response = self.register('adult@example.test',18,'diploma')
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json['user']['access'],'full')
        self.assertEqual(self.client.get('/api/auth/session').status_code,200)
        self.assertEqual(self.client.post('/api/auth/logout',json={}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/session').status_code,401)
        self.assertEqual(self.login('adult@example.test').status_code,200)

    def test_restricted_access(self):
        for i,(age,level) in enumerate([(17,'undergraduate'),(18,'school')]):
            response=self.register(f'study{i}@example.test',age,level)
            self.assertEqual(response.status_code,200)
            self.assertEqual(response.json['user']['access'],'student')
            for path in ('/api/admin/users','/api/interview/next','/api/gd/turn','/api/speech/transcribe','/api/jobs/live'):
                self.assertEqual(self.client.get(path).status_code,403)
            self.assertEqual(self.client.get('/api/auth/announcements').status_code,200)

    def test_announcement_audiences(self):
        self.assertEqual(self.login('admin@example.test').status_code,200)
        for audience,published in [('all',True),('adult',True),('study',True),('all',False)]:
            result=self.client.post('/api/admin/announcements',json={'title':audience,'body':'Test notice','audience':audience,'published':published})
            self.assertEqual(result.status_code,200)
        self.assertEqual(len(self.client.get('/api/admin/announcements').json['announcements']),4)
        self.register('student@example.test',16,'school')
        notices=self.client.get('/api/auth/announcements').json['announcements']
        self.assertEqual(sorted(n['title'] for n in notices),['all','study'])
        self.assertEqual(self.client.post('/api/admin/announcements',json={}).status_code,403)
        self.register('eligible@example.test',19,'diploma')
        notices=self.client.get('/api/auth/announcements').json['announcements']
        self.assertEqual(sorted(n['title'] for n in notices),['adult','all'])

if __name__ == '__main__':
    unittest.main()
