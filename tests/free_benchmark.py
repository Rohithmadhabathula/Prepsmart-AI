"""Deterministic skill overlap benchmark; not a hiring probability."""
import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from jobs_ai import _extract_skills
class SkillBenchmark(unittest.TestCase):
    def test_labeled_fixtures(self):
        cases=[
            ('Python JavaScript', ['Python'], {'Python'}, 50),
            ('JavaScript', ['Java'], set(), 0),
            ('React Node.js', ['reactjs','nodejs'], {'React','Node.js'}, 100),
            ('PostgreSQL', ['SQL'], set(), 0),
            ('Python', [], set(), None),
            ('Unspecified duties', ['Python'], set(), None),
            ('x '*500+'Python', ['Python'], {'Python'},100),
        ]
        tp=fp=fn=0
        for text,skills,expected,score in cases:
            matches,_,actual=_extract_skills('',text,['Full time'],skills)
            got=set(matches);tp+=len(got&expected);fp+=len(got-expected);fn+=len(expected-got)
            self.assertEqual(got,expected);self.assertEqual(actual,score)
        print(f'Skill fixtures: {len(cases)}; precision={tp/(tp+fp):.1%}; recall={tp/(tp+fn):.1%}')
if __name__=='__main__':unittest.main()
