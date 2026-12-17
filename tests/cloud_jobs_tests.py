import sys,json,unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import jobs_ai as j

class JobProvider(unittest.TestCase):
    def setUp(self):j._jsearch_cache.clear()
    def test_direct_search_and_cache(self):
        listings={'data':[{'job_id':'test-job','job_title':'Python Developer','employer_name':'Test Employer','job_location':'India','job_publisher':'Indeed','job_apply_link':'https://in.indeed.com/viewjob?jk=test','job_description':'Python SQL','job_employment_types':['FULLTIME']}]}
        with patch.object(j,'_http_get',return_value=(200,json.dumps(listings).encode())) as h:
            a=j._fetch_jsearch('Python','India','job','fake-test-key',['Python'],direct=True)
            b=j._fetch_jsearch('Python','India','job','fake-test-key',['SQL'],direct=True)
            self.assertEqual(a[1][0]['portal'],'Indeed');self.assertEqual(len(b[1]),1)
            self.assertEqual(h.call_count,1)
            self.assertTrue(h.call_args.args[0].startswith('https://api.openwebninja.com/jsearch/search-v2?'))
            self.assertEqual(h.call_args.kwargs['headers'],{'X-API-Key':'fake-test-key'})
    def test_invalid_provider_response(self):
        with patch.object(j,'_http_get',return_value=(200,b'{"error":"quota"}')):
            with self.assertRaises(ValueError):j._fetch_jsearch('Python','India','all','fake-test-key',[],direct=True)
if __name__=='__main__':unittest.main()
