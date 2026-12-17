"""Run in the project venv: python tests/release_api.py. No paid API calls."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import app

class ReleaseAPI(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_greeting_only_gd_does_not_call_ai(self):
        with patch('gd_ai.call_model', side_effect=AssertionError('must not call AI')):
            r = self.client.post('/api/gd/report', json={'topic':'Local languages in education','history':[{'speaker':'priya','text':'Local languages improve understanding.'},{'speaker':'user','text':'hello hello','mode':'voice'}]})
            self.assertEqual(r.status_code,200)
            self.assertEqual(r.json['score'],0)
            self.assertIn('No substantive', r.json['feedback'])

    def test_resume_field_validation(self):
        self.assertEqual(self.client.post('/api/resume/draft-fields',json={'kind':'summary','role':''}).status_code,400)
        with patch('resume_ai.model',return_value={'text':'Seeking a software developer role using Python skills.'}) as call:
            r=self.client.post('/api/resume/draft-fields',json={'role':'Software Developer','kind':'summary','facts':{'skills':'Python','email':'private@example.test'}})
            self.assertEqual(r.status_code,200)
            self.assertNotIn('email',call.call_args.args[1]['facts'])

    def test_no_default_static_source_route(self):
        self.assertEqual(self.client.get('/.env').status_code,404)
        self.assertEqual(self.client.get('/server.py').status_code,404)

if __name__=='__main__':
    unittest.main()
