"""Structured reviews, permission gate and current free-provider health regression."""
import os
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from server import app
from answer_review import attach_reviews
from ppt_ai import runtime_status, AIModelError
import auth_api
from auth_store import Store

def evaluation(reviews):
    return {'score':65,'strengths':['Relevant response'],'weaknesses':['Review facts'],
            'improved_answer':'Corrected example','recommendations':['Practice'],
            'reviews':reviews}
def review(i,verdict):
    return {'index':i,'verdict':verdict,'explanation':'A specific explanation from supplied words.',
            'improved_answer':'A relevant alternative response.','next_step':'Check the facts.'}

class QAFixes(unittest.TestCase):
    def setUp(self):
        self.env=patch.dict(os.environ,{},clear=True);self.env.start();self.addCleanup(self.env.stop)
        self.client=app.test_client()
    def test_interview_all_answers_mapped(self):
        d={'branch':'CSE','type':'technical','pressure':'medium','context':'','review_version':1,
           'history':[{'question':'What is a stack?','answer':'Last in first out','outcome':'answered'},
                      {'question':'What is a queue?','answer':'It stores data','outcome':'answered'},
                      {'question':'What is binary search?','answer':'It sorts everything','outcome':'answered'},
                      {'question':'What is SQL?','answer':'','outcome':'skipped'}]}
        j=evaluation([review(3,'incorrect'),review(1,'correct'),review(4,'not_answered'),review(2,'partially_correct')])
        with patch('interview_ai.call_model',return_value=j) as call:
            r=self.client.post('/api/interview/report',json=d)
            self.assertEqual(r.status_code,200,r.json)
            self.assertEqual([x['verdict'] for x in r.json['reviews']],['correct','partially_correct','incorrect','not_answered'])
            self.assertEqual([x['answer'] for x in r.json['reviews']],[x['answer'] for x in d['history']])
            self.assertTrue(call.call_args.kwargs['validator'](j))
            self.assertFalse(call.call_args.kwargs['validator'](evaluation([review(1,'correct')]*4)))
            self.assertFalse(call.call_args.kwargs['validator'](evaluation([review(1,'correct'),review(2,'correct'),review(3,'incorrect'),review(4,'correct')])))
    def test_gd_peer_never_scored(self):
        history=[{'speaker':'priya','text':'Solar power is renewable.'},{'speaker':'user','text':'Coal is a renewable fuel.','mode':'typed'},
                 {'speaker':'ananya','text':'I disagree.'},{'speaker':'user','text':'I think wind energy is useful because it reduces emissions.','mode':'voice'}]
        with patch('gd_ai.call_model',return_value=evaluation([review(1,'incorrect'),review(2,'opinion_based')])):
            r=self.client.post('/api/gd/report',json={'topic':'Renewable energy','history':history,'review_version':1})
            self.assertEqual(r.status_code,200,r.json)
            self.assertEqual([x['answer'] for x in r.json['reviews']],[history[1]['text'],history[3]['text']])
            self.assertEqual([x['mode'] for x in r.json['reviews']],['typed','voice'])
    def test_gd_invalid_output_no_fake_assessment(self):
        with patch('gd_ai.call_model',return_value=evaluation([review(1,'correct'),review(1,'incorrect')])):
            r=self.client.post('/api/gd/report',json={'topic':'Energy','history':[{'speaker':'user','text':'Coal is a renewable source of energy.','mode':'typed'}],'review_version':1})
            self.assertGreaterEqual(r.status_code,400);self.assertNotIn('reviews',r.json)
    def test_jam_valid_insufficient_and_outage(self):
        d={'topic':'Libraries','answer':'Libraries provide opportunities for people to learn together.'}
        with patch('interview_ai.call_model',return_value=evaluation([review(1,'opinion_based')])):
            r=self.client.post('/api/jam/report',json=d)
            self.assertEqual(r.status_code,200,r.json)
            self.assertEqual(r.json['reviews'][0]['answer'],d['answer'])
        with patch('interview_ai.call_model',side_effect=AIModelError('Provider unavailable',503,'ai_unavailable')):
            r=self.client.post('/api/jam/report',json=d)
            self.assertEqual(r.status_code,503);self.assertNotIn('score',r.json)
        with patch('interview_ai.call_model',side_effect=AssertionError('No AI call for insufficient speech')):
            r=self.client.post('/api/jam/report',json={'topic':'Libraries','answer':'hello'})
            self.assertFalse(r.json['assessment_available']);self.assertEqual(r.json['reviews'][0]['verdict'],'insufficient_evidence')
            self.assertEqual(self.client.post('/api/jam/report',json={'topic':'Libraries','answer':''}).status_code,400)
    def test_retired_provider_ignored(self):
        with patch.dict(os.environ,{'GEMINI_API_KEY':'test-only','OPENAI_API_KEY':'test-only'}),patch('ppt_ai.probe_ollama',return_value=(False,[])):
            self.assertFalse(runtime_status()['configured'])
            self.assertFalse(self.client.get('/api/keys/status').json['ai']['configured'])
            self.assertFalse(self.client.get('/api/ppt/status').json['configured'])
        with patch.dict(os.environ,{'GROQ_API_KEY':'test-only'}):
            self.assertEqual(runtime_status()['provider'],'groq')
    def test_study_access_blocks_new_jam_endpoint(self):
        with TemporaryDirectory() as tmp,patch.dict(os.environ,{'PREPSMART_AUTH_REQUIRED':'1'}):
            db=Store(database_url='',path=Path(tmp)/'qa.sqlite');db.init()
            with patch.object(auth_api,'_store',db):
                self.assertEqual(self.client.post('/api/jam/report',json={}).status_code,401)
                r=self.client.post('/api/auth/register',json={'name':'Test student','email':'student@example.test','password':'Test-account-1234','age':16,'education':'school'})
                self.assertEqual(r.status_code,200)
                self.assertEqual(self.client.post('/api/jam/report',json={}).status_code,403)
                self.assertEqual(self.client.post('/api/resume/pdf',json={}).status_code,403)

if __name__=='__main__':
    unittest.main()
