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
        return self.client.post('/api/auth/register',json={'email':'a@example.test','name':'User','age':18,'education':'diploma','password':'Valid-password-123','role':'admin'})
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
    def study_account(self,age,education,email='student@example.test'):
        return self.client.post('/api/auth/register',json={
            'name':'Student','email':email,'password':'Safe-test-pass-1',
            'age':age,'education':education,'role':'admin','access':'full'})
    def admin(self):
        self.db.create('staff@example.test','Admin','Safe-test-pass-1',role='admin')
        admin=app.test_client()
        self.assertEqual(admin.post('/api/auth/login',json={'email':'staff@example.test','password':'Safe-test-pass-1'}).status_code,200)
        return admin
    def test_study_rules_and_untrusted_profile(self):
        for age,level in [(None,'school'),(12.3,'graduate'),(0,'school'),(True,'school'),(123,'school'),(21,None),(18,'invalid')]:
            self.assertEqual(self.study_account(age,level).status_code,400)
        for i,(age,level,expected) in enumerate([(17,'diploma','student'),(18,'school','student'),(18,'higher_secondary','full'),(32,'graduate','full')]):
            u=self.study_account(age,level,f'case{i}@example.test').json['user']
            self.assertNotIn('age',u)
            self.assertEqual(u['access'],expected)
            self.assertEqual(self.client.get('/api/auth/session').json['user']['access'],expected)
            self.assertEqual(self.client.post('/api/auth/academics',json={'age':20,'education':'graduate'}).status_code,400)
            r=self.client.post('/api/auth/profile',json={'name':'Updated','age':20,'education':'graduate','profile':{'education':'graduate','access':'full'}})
            self.assertEqual(r.json['user']['access'],expected)
            if expected=='student':
                for path in ['gd/turn','interview/next','jobs/live','resume/revise','speech/transcribe','avatar/talk','tts/elevenlabs','admin/module']:
                    self.assertEqual(self.client.post('/api/'+path,json={}).status_code,403,path)
                self.assertEqual(self.client.get('/api/jobs/live').status_code,403)
                with patch('doom_ai.model',return_value={'reply':'Study.'}) as llm:
                    self.assertEqual(self.client.post('/api/doom/chat',json={'message':'Study'}).status_code,200)
                    self.assertIn('school-friendly',llm.call_args.args[0])
            else:
                self.assertEqual(self.client.post('/api/ppt/evaluate',json={}).status_code,400)
    def test_legacy_account_and_admin_reset(self):
        user=self.db.create('old@example.test','Previous','Safe-test-pass-1')
        login={'email':user['email'],'password':'Safe-test-pass-1'}
        self.db.init()
        self.assertEqual(self.client.post('/api/auth/login',json=login).json['user']['access'],'pending')
        self.assertEqual(self.client.post('/api/gd/report',json={}).status_code,403)
        r=self.client.post('/api/auth/academics',json={'age':16,'education':'school'})
        self.assertEqual(r.json['user']['access'],'student')
        a=self.admin()
        self.assertEqual(a.post('/api/admin/users/action',json={'id':user['id'],'action':'reset_details'}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/session').status_code,401)
        self.assertEqual(self.client.post('/api/auth/login',json=login).json['user']['access'],'pending')
        self.assertEqual(a.post('/api/admin/users/action',json={'id':user['id'],'action':'sign_out'}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/session').status_code,401)
        self.assertEqual(a.post('/api/admin/users/action',json={'id':a.get('/api/auth/session').json['user']['id'],'action':'sign_out'}).status_code,400)
    def test_admin_feedback_and_availability(self):
        self.study_account(15,'school')
        admin=self.admin()
        self.assertEqual(self.client.post('/api/auth/feedback',json={'message':'   '}).status_code,400)
        self.assertEqual(self.client.post('/api/auth/feedback',json={'message':'More slides please'}).status_code,200)
        state=admin.get('/api/admin/users').json
        self.assertEqual(state['counts']['student'],1)
        item=state['feedback'][0]
        self.assertEqual(item['body'],'More slides please')
        self.assertEqual(self.client.post('/api/admin/feedback',json={'id':item['id'],'resolved':True}).status_code,403)
        self.assertEqual(admin.post('/api/admin/feedback',json={'id':item['id'],'resolved':True}).status_code,200)
        self.assertEqual(admin.post('/api/admin/module',json={'module':'auth','enabled':False}).status_code,400)
        for enabled in [False,True]:
            self.assertEqual(admin.post('/api/admin/module',json={'module':'ppt','enabled':enabled}).status_code,200)
            self.assertEqual(self.client.post('/api/ppt/prepare',json={}).status_code,400 if enabled else 503)
            self.assertEqual(self.client.post('/api/ppt/evaluate',json={}).status_code,400 if enabled else 503)
        state=admin.get('/api/admin/users').json
        self.assertEqual(state['feedback'][0]['resolved'],1)
        self.assertEqual({e['action'] for e in state['events']},{'resolve','pause_module','resume_module'})
    def test_legacy_binary_records(self):
        import struct
        from slides_ai import legacy_slides
        def rec(kind,raw,tag=0):
            return struct.pack('<HHI',tag,kind,len(raw))+raw
        def u(n): return struct.pack('<I',n)
        def paragraph(text):return rec(4000,text.encode('utf-16le'))
        def example():
            lst=rec(4080,rec(1011,u(2)+bytes(16))+paragraph('Lake levels')+rec(1011,u(3)+bytes(16))+rec(4008,b'Final slide'),15)
            doc=rec(1000,lst,15)
            first=rec(1006,rec(0xF00D,paragraph('Rainfall rose by 10%')),15)
            second=rec(1006,paragraph('Save water'),15)
            pos=len(doc+first+second)
            directory=rec(6002,u(3<<20|1)+u(0)+u(len(doc))+u(len(doc+first)))
            edit=rec(4085,bytes(12)+u(pos)+u(1)+bytes(8))
            current=rec(4086,u(20)+u(0xE391C05F)+u(pos+len(directory))+bytes(16))
            return (doc+first+second+directory+edit).ljust(4200,b'\0'),current
        self.assertEqual([s['lines'] for s in legacy_slides(*example())],
                         [['Lake levels','Rainfall rose by 10%'],['Final slide','Save water']])

    def test_upload_and_coach(self):
        self.study_account(16,'higher_secondary')
        path='/api/ppt/import-legacy'
        self.assertEqual(self.client.post(path,data=b'not ppt',content_type='application/octet-stream').status_code,400)
        self.assertEqual(self.client.post(path,data=bytes(4*1024*1024+1),content_type='application/octet-stream').status_code,413)
        payload={'title':'Solar power','notes':'Meter readings','file':'ignored','next_title':'Costs','age':16}
        with patch('slides_ai.model',return_value={'script':'missing'}) as model:
            self.assertEqual(self.client.post('/api/ppt/prepare',json=payload).status_code,502)
            model.return_value={k:'Simple cue.' for k in ('script','transition','question','answer','tip')}
            self.assertEqual(self.client.post('/api/ppt/prepare',json=payload).json,model.return_value)
            self.assertEqual(set(model.call_args.args[1]),{'title','text','notes','next_title'})
            self.assertEqual(self.client.post('/api/ppt/prepare',json={'title':'x'*301}).status_code,400)
            self.assertEqual(model.call_count,2)

if __name__=='__main__':unittest.main()
