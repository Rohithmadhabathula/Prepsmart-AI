"""Regression tests for provider failover, structured output, and truthful degradation.
All provider calls are simulated; no external calls or credentials required.
"""
import io
import json
import os
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import ppt_ai as ai
from server import app

class Reliability(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {'VERCEL': '1', 'GROQ_API_KEY': 'unit-test-only'}, clear=True)
        self.env.start()
        self.addCleanup(self.env.stop)
        self.addCleanup(ai._groq_model_cache.clear)

    def test_supported_default_and_strict_schema(self):
        self.assertEqual(ai._env_config()['model'], 'openai/gpt-oss-120b')
        schema = ai.object_schema({'reply': ai.STRING})
        response = io.BytesIO(json.dumps({'choices': [{'message': {'content': '{"reply":"Hello"}'}}]}).encode())
        with patch('urllib.request.urlopen', return_value=response) as network:
            with app.test_request_context():
                self.assertEqual(ai.model('Respond in JSON', {}, schema=schema), {'reply': 'Hello'})
                body = json.loads(network.call_args.args[0].data)
                self.assertEqual(body['model'], 'openai/gpt-oss-120b')
                self.assertEqual(body['response_format']['json_schema']['schema'], schema)
                self.assertTrue(body['response_format']['json_schema']['strict'])
                self.assertEqual(ai.g.ai_used_model, body['model'])

    def test_rate_limit_uses_backup_model(self):
        quota = urllib.error.HTTPError('https://api.groq.com/openai/v1/chat/completions',429,'quota',{},io.BytesIO(b'{}'))
        success = io.BytesIO(b'{"choices":[{"message":{"content":"{\\"reply\\":\\"ok\\"}"}}]}')
        with patch('urllib.request.urlopen', side_effect=[quota, success]) as network:
            with app.test_request_context():
                self.assertEqual(ai.model('JSON', {}), {'reply':'ok'})
                self.assertEqual(ai.g.ai_used_model, 'openai/gpt-oss-20b')
                bodies = [json.loads(c.args[0].data) for c in network.call_args_list]
                self.assertEqual([b['model'] for b in bodies], ['openai/gpt-oss-120b','openai/gpt-oss-20b'])

    def test_bad_schema_retries(self):
        with patch.object(ai, '_call_provider', side_effect=[{'edits':'bad'}, {'edits':[]}]) as call:
            self.assertEqual(ai.model('JSON', {}, validator=lambda v: isinstance(v.get('edits'),list)), {'edits':[]})
            self.assertEqual(call.call_count,2)

    def test_no_unconfigured_provider_or_user_key_reuse(self):
        candidates = list(ai._provider_candidates(ai._env_config()))
        self.assertEqual({c['provider'] for c in candidates}, {'groq'})
        primary = {'provider':'groq','base_url':ai.PROVIDERS['groq'][0],'model':'manual','api_key':'user-key','source':'ui'}
        self.assertEqual(list(ai._provider_candidates(primary)), [primary])

    def test_independent_provider_fallback_uses_own_key(self):
        with patch.dict(os.environ, {'GEMINI_API_KEY':'separate-test-key'}):
            def call(prompt,data,cfg,**kwargs):
                if cfg['provider']=='gemini':
                    self.assertEqual(cfg['api_key'],'separate-test-key')
                    raise ai.AIModelError('quota',503,'ai_rate_limit')
                self.assertEqual(cfg['api_key'],'unit-test-only')
                return {'reply':'ok'}
            with patch.object(ai,'_call_provider',side_effect=call):
                self.assertEqual(ai.model('JSON',{}),{'reply':'ok'})

    def test_all_providers_unavailable_is_not_fake_success(self):
        with patch.object(ai,'_call_provider',side_effect=ai.AIModelError('quota',503,'ai_rate_limit')):
            with self.assertRaises(ai.AIModelError):
                ai.model('JSON',{})

    def test_invalid_json_shapes_return_400(self):
        with patch.dict(os.environ,{},clear=True):
            client=app.test_client()
            for route in ('ppt/generate','ppt/evaluate','resume/revise','resume/pdf','avatar/talk','tts/elevenlabs','jobs/live'):
                self.assertEqual(client.post('/api/'+route,json=['invalid']).status_code,400,route)

    def test_uploaded_slide_coach_route_is_unique(self):
        self.assertEqual(len([r for r in app.url_map.iter_rules() if r.rule=='/api/ppt/prepare']),1)

    def test_interview_fallback_labeled_on_provider_quota(self):
        with patch.dict(os.environ,{},clear=True):
            from interview_ai import BRANCHES
            branch=next(iter(BRANCHES))
            payload={'branch':branch,'type':BRANCHES[branch][0],'pressure':'medium','context':'','history':[]}
            with patch('interview_ai.call_model',side_effect=ai.AIModelError('quota',503,'ai_rate_limit')):
                response=app.test_client().post('/api/interview/next',json=payload)
                self.assertEqual(response.status_code,200)
                self.assertTrue(response.json['fallback'])

if __name__ == '__main__':
    unittest.main()
