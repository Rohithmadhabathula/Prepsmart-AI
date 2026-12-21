"""Real-time multi-portal Job & Internship aggregator.

Fetches live active postings from:
- JSearch (OpenWeb Ninja or RapidAPI; publisher coverage varies)
- Adzuna (India / Global) when ADZUNA_APP_ID + ADZUNA_APP_KEY are set
- LinkedIn Public Guest Jobs search (keyless HTML fragment parser)
- Indeed RSS feeds (keyless XML when reachable)
- The Muse, Remotive, Arbeitnow, and Jobicy public live job APIs (keyless)
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from html import unescape
from html.parser import HTMLParser
import json
import hashlib
import time
import threading
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from flask import Blueprint, jsonify, request

jobs_api = Blueprint('jobs_api', __name__)

_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) PrepSmart-AI/2.1'

_SKILL_VOCAB = [
    'Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'Go', 'Rust', 'SQL',
    'React', 'Next.js', 'Node.js', 'Express', 'Flask', 'Django', 'FastAPI',
    'PostgreSQL', 'MongoDB', 'Redis', 'MySQL', 'Docker', 'Kubernetes', 'AWS',
    'Azure', 'GCP', 'Git', 'Linux', 'REST APIs', 'GraphQL', 'Microservices',
    'System Design', 'Machine Learning', 'Deep Learning', 'PyTorch', 'TensorFlow',
    'NLP', 'LLM', 'Generative AI', 'Data Structures', 'Algorithms', 'Figma',
    'UI/UX', 'Design Thinking', 'HTML', 'CSS', 'Tailwind', 'Angular', 'Vue',
    'Spring Boot', 'Spark', 'Kafka', 'CI/CD', 'DevOps', 'QA Testing', 'Cybersecurity',
]

_PORTAL_KEYWORDS = {
    'linkedin': 'LinkedIn',
    'naukri': 'Naukri',
    'indeed': 'Indeed',
    'glassdoor': 'Glassdoor',
    'internshala': 'Internshala',
    'foundit': 'Foundit',
}


def _clean_text(raw: str) -> str:
    txt = unescape(re.sub(r'<[^>]+>', ' ', raw or ''))
    return re.sub(r'\s+', ' ', txt).strip()


def _safe_http_url(url: str) -> str:
    u = str(url or '').strip()
    if u.startswith(('https://', 'http://')) and not re.search(r'[\s\x00-\x1f]', u):
        return u
    return ''


def _http_get(url: str, headers: dict | None = None, timeout: int = 8) -> tuple[int, bytes]:
    hdrs = {'User-Agent': _UA, 'Accept': 'application/json, text/html, application/xml;q=0.9'}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return getattr(resp, 'status', 200), resp.read(2 * 1024 * 1024)


def _detect_type(title: str, raw_type: str = '', level: str = '') -> str:
    blob = f'{title} {raw_type} {level}'.lower()
    if re.search(r'\b(intern|internship|trainee|apprentice|co-op|summer analyst)\b', blob):
        return 'internship'
    return 'job'


def _normalize_portal(raw_portal: str, fallback_url: str = '') -> str:
    blob = f'{raw_portal} {fallback_url}'.lower()
    for key, label in _PORTAL_KEYWORDS.items():
        if key in blob:
            return label
    clean = (raw_portal or '').strip()
    return clean or 'Direct Portal'


def _relative_date(raw_date) -> str:
    if raw_date is None or raw_date == '':
        return 'Recently posted'
    try:
        if isinstance(raw_date, (int, float)) or (isinstance(raw_date, str) and raw_date.isdigit()):
            ts = int(raw_date)
            dt = datetime.fromtimestamp(ts, tz=timezone.utc)
        else:
            s = str(raw_date).strip().replace('Z', '+00:00')
            dt = datetime.fromisoformat(s[:25]) if len(s) >= 10 else None
        if dt:
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            days = max(0, (datetime.now(timezone.utc) - dt).days)
            if days == 0:
                return 'Today'
            if days == 1:
                return '1 day ago'
            if days < 30:
                return f'{days} days ago'
            return dt.strftime('%Y-%m-%d')
    except Exception:
        pass
    return str(raw_date).strip()[:40] or 'Recently posted'


def _extract_skills(title: str, desc: str, tags: list[str] | None, user_skills: list[str]) -> tuple[list[str], list[str], int]:
    hay = f'{title} {desc} ' + ' '.join(tags or [])
    hay_l = hay.lower()
    detected = []
    for sk in _SKILL_VOCAB:
        pat = r'(?<![A-Za-z0-9])' + re.escape(sk.lower()) + r'(?![A-Za-z0-9])'
        if re.search(pat, hay_l):
            detected.append(sk)
    for t in (tags or [])[:6]:
        clean_t = str(t).strip()
        if clean_t and len(clean_t) <= 28 and clean_t.lower() not in {x.lower() for x in detected}:
            detected.append(clean_t)
    if not detected:
        detected = ['Software Development', 'Problem Solving']

    user_norm = {s.strip().lower() for s in user_skills if s and s.strip()}
    matched = [s for s in detected if s.lower() in user_norm or any(u in s.lower() or s.lower() in u for u in user_norm)]
    missing = [s for s in detected if s not in matched]

    if not user_norm:
        score = 82 if len(detected) >= 3 else 75
    else:
        overlap = len(matched) / max(1, min(len(detected), 6))
        score = min(98, max(58, round(58 + overlap * 40)))

    return (matched or detected[:4])[:6], missing[:4], score


def _build_item(
    *,
    job_id: str,
    title: str,
    company: str,
    location: str,
    portal: str,
    url: str,
    opp_type: str,
    salary: str,
    posted: str,
    desc: str,
    tags: list[str] | None,
    user_skills: list[str],
    live_verified: bool = True,
) -> dict | None:
    safe_url = _safe_http_url(url)
    clean_title = _clean_text(title)
    clean_company = _clean_text(company)
    if not safe_url or not clean_title or not clean_company:
        return None
    clean_desc = _clean_text(desc)[:340]
    matched, missing, score = _extract_skills(clean_title, clean_desc, tags, user_skills)
    return {
        'id': re.sub(r'[^A-Za-z0-9_-]', '', job_id)[:60] or f'live-{abs(hash(safe_url)) % 100000}',
        'type': opp_type,
        'title': clean_title[:160],
        'company': clean_company[:120],
        'location': (_clean_text(location) or 'Remote / Flexible')[:100],
        'portal': portal,
        'url': safe_url,
        'matchScore': score,
        'salary': (_clean_text(salary) or ('Stipend / Salary listed on portal' if opp_type == 'internship' else 'Compensation on portal'))[:80],
        'exp': f'Posted: {posted}',
        'postedAt': posted,
        'summary': clean_desc,
        'skills': matched,
        'missing': missing,
        'isLive': live_verified,
    }


class _LinkedInCardParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.cards = []
        self._in_li = False
        self._cur = None
        self._field = None

    def handle_starttag(self, tag, attrs):
        attr_map = dict(attrs)
        cls = attr_map.get('class', '')
        if tag == 'li':
            self._in_li = True
            self._cur = {'title': '', 'company': '', 'location': '', 'url': '', 'posted': '', 'urn': ''}
            return
        if not self._in_li or self._cur is None:
            return
        if 'base-card' in cls and attr_map.get('data-entity-urn'):
            self._cur['urn'] = attr_map['data-entity-urn']
        if tag == 'a' and ('base-card__full-link' in cls or 'base-card' in cls) and attr_map.get('href') and not self._cur['url']:
            self._cur['url'] = attr_map['href'].split('?')[0]
        elif tag == 'h3' and 'base-search-card__title' in cls:
            self._field = 'title'
        elif tag == 'h4' and 'base-search-card__subtitle' in cls:
            self._field = 'company'
        elif 'job-search-card__location' in cls:
            self._field = 'location'
        elif tag == 'time':
            self._field = 'posted'
            if attr_map.get('datetime') and not self._cur['posted']:
                self._cur['posted'] = attr_map['datetime']

    def handle_endtag(self, tag):
        if tag == 'li' and self._in_li:
            if self._cur and self._cur['title'] and self._cur['url']:
                self.cards.append(self._cur)
            self._in_li = False
            self._cur = None
            self._field = None
        elif tag in ('h3', 'h4', 'span', 'time'):
            self._field = None

    def handle_data(self, data):
        if self._in_li and self._cur is not None and self._field:
            if self._field == 'posted' and len(self._cur['posted']) >= 10:
                return
            self._cur[self._field] += data


def _fetch_linkedin_guest(query: str, location: str, opp_type: str, user_skills: list[str]) -> tuple[str, list[dict]]:
    kw = query.strip() or 'Software Engineer'
    if opp_type == 'internship' and 'intern' not in kw.lower():
        kw = f'{kw} internship'
    params = {'keywords': kw, 'location': location or 'India', 'start': '0'}
    if opp_type == 'internship':
        params['f_E'] = '1'
    url = 'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?' + urllib.parse.urlencode(params)
    _, raw = _http_get(url, headers={'Accept': 'text/html'}, timeout=8)
    parser = _LinkedInCardParser()
    parser.feed(raw.decode('utf-8', errors='replace'))
    items = []
    for idx, c in enumerate(parser.cards[:15]):
        t = _detect_type(c['title'], opp_type if opp_type == 'internship' else '')
        if opp_type != 'all' and t != opp_type:
            continue
        urn_id = (c['urn'].split(':')[-1] if c['urn'] else str(idx))
        it = _build_item(
            job_id=f'li-{urn_id}',
            title=c['title'],
            company=c['company'],
            location=c['location'] or (location or 'India'),
            portal='LinkedIn',
            url=c['url'],
            opp_type=t,
            salary='',
            posted=_relative_date(c['posted']),
            desc=f"{c['title']} at {c['company']} ({c['location']})",
            tags=[],
            user_skills=user_skills,
        )
        if it:
            items.append(it)
    return 'LinkedIn', items


_jsearch_cache = {}
_jsearch_lock = threading.Lock()

def _fetch_jsearch(query: str, location: str, opp_type: str, api_key: str, user_skills: list[str], direct=False) -> tuple[str, list[dict]]:
    q = f'{query or "software engineer"} {"internship" if opp_type == "internship" else ""} in {location or "India"}'.strip()
    params = {'query': q, 'page': '1', 'num_pages': '1', 'date_posted': 'month'}
    if opp_type == 'internship':
        params['employment_types'] = 'INTERN'
    elif opp_type == 'job':
        params['employment_types'] = 'FULLTIME'
    if direct:
        base = 'https://api.openwebninja.com/jsearch/search-v2'
        headers = {'X-API-Key': api_key}
    else:
        base = 'https://jsearch.p.rapidapi.com/search-v2'
        headers = {'X-RapidAPI-Key': api_key, 'X-RapidAPI-Host': 'jsearch.p.rapidapi.com'}
    url = base + '?' + urllib.parse.urlencode(params)
    # Cache raw listings, not candidate-specific matching scores or credentials.
    cache_key = (url, hashlib.sha256(api_key.encode()).hexdigest())
    with _jsearch_lock:
        cached = _jsearch_cache.get(cache_key)
    if cached and time.monotonic() < cached[0]:
        data = cached[1]
    else:
        _, raw = _http_get(url, headers=headers, timeout=12)
        result = json.loads(raw.decode('utf-8'))
        data = result.get('data')
        if not isinstance(data, list):
            raise ValueError('Unexpected job search provider response.')
        with _jsearch_lock:
            if len(_jsearch_cache) >= 64:
                _jsearch_cache.pop(next(iter(_jsearch_cache)), None)
            _jsearch_cache[cache_key] = (time.monotonic() + 300, data)
    items = []
    for j in data[:20]:
        if not isinstance(j, dict):
            continue
        emp_types = ' '.join(j.get('job_employment_types') or [])
        t = _detect_type(j.get('job_title', ''), (j.get('job_employment_type') or '') + ' ' + emp_types)
        if opp_type != 'all' and t != opp_type:
            continue
        portal = _normalize_portal(j.get('job_publisher', ''), j.get('job_apply_link', ''))
        loc = j.get('job_location') or ', '.join(x for x in (j.get('job_city'), j.get('job_state'), j.get('job_country')) if x)
        sal = j.get('job_salary_string') or ''
        if not sal and j.get('job_min_salary'):
            sal = f"{j.get('job_min_salary')} - {j.get('job_max_salary') or j.get('job_min_salary')} / {j.get('job_salary_period') or 'yr'}"
        it = _build_item(
            job_id=f"js-{j.get('job_id', '')}",
            title=j.get('job_title', ''),
            company=j.get('employer_name', ''),
            location=loc,
            portal=portal,
            url=j.get('job_apply_link', ''),
            opp_type=t,
            salary=sal,
            posted=_relative_date(j.get('job_posted_at_datetime_utc') or j.get('job_posted_at_timestamp')),
            desc=j.get('job_description', ''),
            tags=[],
            user_skills=user_skills,
        )
        if it:
            items.append(it)
    return 'JSearch (OpenWeb Ninja)' if direct else 'JSearch (RapidAPI)', items


def _fetch_adzuna(query: str, location: str, opp_type: str, app_id: str, app_key: str, user_skills: list[str]) -> tuple[str, list[dict]]:
    country = 'in' if not location or any(k in location.lower() for k in ('india', 'hyderabad', 'bangalore', 'bengaluru', 'mumbai', 'delhi', 'pune', 'chennai')) else 'us'
    what = f'{query or "software developer"} {"intern" if opp_type == "internship" else ""}'.strip()
    params = {'app_id': app_id, 'app_key': app_key, 'what': what, 'results_per_page': 15}
    if location and country == 'in' and 'india' not in location.lower():
        params['where'] = location
    url = f'https://api.adzuna.com/v1/api/jobs/{country}/search/1?' + urllib.parse.urlencode(params)
    _, raw = _http_get(url, timeout=8)
    results = json.loads(raw.decode('utf-8')).get('results') or []
    items = []
    for r in results[:15]:
        t = _detect_type(r.get('title', ''), r.get('contract_type', ''))
        if opp_type != 'all' and t != opp_type:
            continue
        sal = ''
        if r.get('salary_min'):
            prefix = '₹' if country == 'in' else '$'
            sal = f"{prefix}{int(r['salary_min']):,} - {prefix}{int(r.get('salary_max') or r['salary_min']):,}"
        it = _build_item(
            job_id=f"az-{r.get('id', '')}",
            title=r.get('title', ''),
            company=(r.get('company') or {}).get('display_name', ''),
            location=(r.get('location') or {}).get('display_name', ''),
            portal='Adzuna Partner Portal',
            url=r.get('redirect_url', ''),
            opp_type=t,
            salary=sal,
            posted=_relative_date(r.get('created')),
            desc=r.get('description', ''),
            tags=[],
            user_skills=user_skills,
        )
        if it:
            items.append(it)
    return 'Adzuna', items


def _fetch_indeed_rss(query: str, location: str, opp_type: str, user_skills: list[str]) -> tuple[str, list[dict]]:
    q = f'{query or "software engineer"} {"internship" if opp_type == "internship" else ""}'.strip()
    url = 'https://in.indeed.com/rss?' + urllib.parse.urlencode({'q': q, 'l': location or 'India'})
    _, raw = _http_get(url, headers={'Accept': 'application/rss+xml, application/xml'}, timeout=7)
    root = ET.fromstring(raw.decode('utf-8', errors='replace'))
    items = []
    for item in root.findall('.//item')[:12]:
        title = item.findtext('title') or ''
        link = item.findtext('link') or ''
        pub = item.findtext('pubDate') or ''
        desc = item.findtext('description') or ''
        source = item.findtext('source') or ''
        parts = [p.strip() for p in title.rsplit(' - ', 2)]
        job_title = parts[0] if parts else title
        company = source or (parts[1] if len(parts) >= 2 else 'Employer on Indeed')
        loc = parts[2] if len(parts) >= 3 else (location or 'India')
        t = _detect_type(job_title, desc[:120])
        if opp_type != 'all' and t != opp_type:
            continue
        it = _build_item(
            job_id=f'in-{abs(hash(link)) % 1000000}',
            title=job_title,
            company=company,
            location=loc,
            portal='Indeed',
            url=link,
            opp_type=t,
            salary='',
            posted=pub[:22] or 'Recently',
            desc=desc,
            tags=[],
            user_skills=user_skills,
        )
        if it:
            items.append(it)
    return 'Indeed', items


def _fetch_themuse(query: str, opp_type: str, user_skills: list[str]) -> tuple[str, list[dict]]:
    params = {'page': '1'}
    if opp_type == 'internship':
        params['level'] = 'Internship'
    url = 'https://www.themuse.com/api/public/jobs?' + urllib.parse.urlencode(params)
    _, raw = _http_get(url, timeout=8)
    results = json.loads(raw.decode('utf-8')).get('results') or []
    q_terms = [w for w in (query or '').lower().split() if len(w) >= 2]
    items = []
    for r in results:
        title = r.get('name', '')
        levels = ' '.join(lv.get('name', '') for lv in (r.get('levels') or []))
        cats = ' '.join(c.get('name', '') for c in (r.get('categories') or []))
        contents = r.get('contents', '')
        if q_terms and not any(w in f'{title} {cats} {contents[:500]}'.lower() for w in q_terms):
            continue
        t = _detect_type(title, '', levels)
        if opp_type != 'all' and t != opp_type:
            continue
        locs = ', '.join(l.get('name', '') for l in (r.get('locations') or [])[:2])
        it = _build_item(
            job_id=f"muse-{r.get('id', '')}",
            title=title,
            company=(r.get('company') or {}).get('name', ''),
            location=locs,
            portal='The Muse',
            url=(r.get('refs') or {}).get('landing_page', ''),
            opp_type=t,
            salary='',
            posted=_relative_date(r.get('publication_date')),
            desc=contents,
            tags=[c.get('name', '') for c in (r.get('categories') or [])],
            user_skills=user_skills,
        )
        if it:
            items.append(it)
        if len(items) >= 12:
            break
    return 'The Muse', items


def _fetch_remotive(query: str, opp_type: str, user_skills: list[str]) -> tuple[str, list[dict]]:
    q = f'{query or ""} {"intern" if opp_type == "internship" else ""}'.strip()
    url = 'https://remotive.com/api/remote-jobs?' + urllib.parse.urlencode({'search': q, 'limit': 15})
    _, raw = _http_get(url, timeout=8)
    jobs = json.loads(raw.decode('utf-8')).get('jobs') or []
    items = []
    for j in jobs[:15]:
        t = _detect_type(j.get('title', ''), j.get('job_type', ''))
        if opp_type != 'all' and t != opp_type:
            continue
        it = _build_item(
            job_id=f"rem-{j.get('id', '')}",
            title=j.get('title', ''),
            company=j.get('company_name', ''),
            location=j.get('candidate_required_location', 'Remote'),
            portal='Remotive',
            url=j.get('url', ''),
            opp_type=t,
            salary=j.get('salary', ''),
            posted=_relative_date(j.get('publication_date')),
            desc=j.get('description', ''),
            tags=j.get('tags') or [],
            user_skills=user_skills,
        )
        if it:
            items.append(it)
    return 'Remotive', items


def _fetch_arbeitnow(query: str, opp_type: str, user_skills: list[str]) -> tuple[str, list[dict]]:
    _, raw = _http_get('https://www.arbeitnow.com/api/job-board-api', timeout=8)
    jobs = json.loads(raw.decode('utf-8')).get('data') or []
    q_terms = [w for w in (query or '').lower().split() if len(w) >= 2]
    items = []
    for j in jobs[:60]:
        title = j.get('title', '')
        tags = j.get('tags') or []
        desc = j.get('description', '')
        if q_terms and not any(w in f'{title} {" ".join(tags)} {desc[:400]}'.lower() for w in q_terms):
            continue
        t = _detect_type(title, ' '.join(j.get('job_types') or []))
        if opp_type != 'all' and t != opp_type:
            continue
        it = _build_item(
            job_id=f"arb-{j.get('slug', '')}",
            title=title,
            company=j.get('company_name', ''),
            location=j.get('location') or ('Remote' if j.get('remote') else 'Global'),
            portal='Arbeitnow',
            url=j.get('url', ''),
            opp_type=t,
            salary='',
            posted=_relative_date(j.get('created_at')),
            desc=desc,
            tags=tags,
            user_skills=user_skills,
        )
        if it:
            items.append(it)
        if len(items) >= 12:
            break
    return 'Arbeitnow', items


def _fetch_jobicy(query: str, opp_type: str, user_skills: list[str]) -> tuple[str, list[dict]]:
    tag = (query or 'python').split()[0]
    url = 'https://jobicy.com/api/v2/remote-jobs?' + urllib.parse.urlencode({'count': 15, 'tag': tag})
    _, raw = _http_get(url, timeout=8)
    jobs = json.loads(raw.decode('utf-8')).get('jobs') or []
    items = []
    for j in jobs[:15]:
        t = _detect_type(j.get('jobTitle', ''), str(j.get('jobType', '')), str(j.get('jobLevel', '')))
        if opp_type != 'all' and t != opp_type:
            continue
        sal = ''
        if j.get('annualSalaryMin'):
            cur = j.get('salaryCurrency') or 'USD'
            sal = f"{cur} {j['annualSalaryMin']} - {j.get('annualSalaryMax') or j['annualSalaryMin']} / yr"
        it = _build_item(
            job_id=f"jbc-{j.get('id', '')}",
            title=j.get('jobTitle', ''),
            company=j.get('companyName', ''),
            location=j.get('jobGeo', 'Remote'),
            portal='Jobicy',
            url=j.get('url', ''),
            opp_type=t,
            salary=sal,
            posted=_relative_date(j.get('pubDate')),
            desc=j.get('jobExcerpt') or j.get('jobDescription', ''),
            tags=[str(j.get('jobIndustry') or '')],
            user_skills=user_skills,
        )
        if it:
            items.append(it)
    return 'Jobicy', items


def _portal_search_links(query: str, location: str, opp_type: str) -> dict:
    q = f'{query or "software engineer"} {"internship" if opp_type == "internship" else ""}'.strip()
    loc = (location or 'India').strip()
    naukri_slug = re.sub(r'[^a-z0-9]+', '-', q.lower()).strip('-') or 'software-engineer'
    return {
        'LinkedIn': 'https://www.linkedin.com/jobs/search/?' + urllib.parse.urlencode({'keywords': q, 'location': loc}),
        'Naukri': f'https://www.naukri.com/{naukri_slug}-jobs',
        'Indeed': 'https://in.indeed.com/jobs?' + urllib.parse.urlencode({'q': q, 'l': loc}),
    }


@jobs_api.route('/api/jobs/live', methods=['GET', 'POST'])
def live_jobs():
    d = (request.get_json(silent=True) or {}) if request.method == 'POST' else request.args.to_dict()
    query = str(d.get('query') or '').strip()[:150]
    location = str(d.get('location') or 'India').strip()[:100]
    portal = str(d.get('portal') or 'all').strip().lower()
    opp_type = str(d.get('opp_type') or 'all').strip().lower()
    if opp_type not in ('all', 'job', 'internship'):
        opp_type = 'all'

    raw_skills = d.get('skills') or []
    if isinstance(raw_skills, str):
        raw_skills = [x.strip() for x in raw_skills.split(',') if x.strip()]
    user_skills = [str(s).strip() for s in raw_skills[:30] if str(s).strip()]

    from auth_store import secure_mode
    if secure_mode():
        d = {k:v for k,v in d.items() if k not in ('jsearch_key','adzuna_app_id','adzuna_app_key')}
    direct_key = os.environ.get('OPENWEBNINJA_API_KEY', '').strip()
    jsearch_key = str(d.get('jsearch_key') or os.environ.get('JSEARCH_API_KEY') or os.environ.get('RAPIDAPI_KEY') or '').strip()
    adzuna_id = str(d.get('adzuna_app_id') or os.environ.get('ADZUNA_APP_ID') or '').strip()
    adzuna_key = str(d.get('adzuna_app_key') or os.environ.get('ADZUNA_APP_KEY') or '').strip()

    tasks = []
    if direct_key:
        tasks.append(lambda: _fetch_jsearch(query, location, opp_type, direct_key, user_skills, direct=True))
    elif jsearch_key:
        tasks.append(lambda: _fetch_jsearch(query, location, opp_type, jsearch_key, user_skills))
    if adzuna_id and adzuna_key:
        tasks.append(lambda: _fetch_adzuna(query, location, opp_type, adzuna_id, adzuna_key, user_skills))

    if portal in ('all', 'linkedin'):
        tasks.append(lambda: _fetch_linkedin_guest(query or 'Software Engineer', location, opp_type, user_skills))
        if opp_type in ('all', 'internship'):
            tasks.append(lambda: _fetch_linkedin_guest(f'{query or "Software"} Intern', location, 'internship', user_skills))
    if portal in ('all', 'indeed'):
        tasks.append(lambda: _fetch_indeed_rss(query or 'Software Engineer', location, opp_type, user_skills))
    if portal in ('all', 'remote', 'direct', 'themuse', 'remotive'):
        tasks.append(lambda: _fetch_themuse(query, opp_type, user_skills))
        tasks.append(lambda: _fetch_remotive(query, opp_type, user_skills))
        tasks.append(lambda: _fetch_arbeitnow(query, opp_type, user_skills))
        tasks.append(lambda: _fetch_jobicy(query, opp_type, user_skills))

    all_items = []
    sources_ok = []
    seen = set()

    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(fn) for fn in tasks]
        for fut in as_completed(futs):
            try:
                src_name, items = fut.result()
                if items and src_name not in sources_ok:
                    sources_ok.append(src_name)
                for it in items:
                    sig = (it['title'].casefold(), it['company'].casefold())
                    if sig in seen:
                        continue
                    seen.add(sig)
                    all_items.append(it)
            except Exception:
                pass

    all_items.sort(key=lambda x: (-x['matchScore'], 0 if x['postedAt'] in ('Today', '1 day ago') else 1))

    return jsonify({
        'jobs': all_items[:45],
        'sources': sources_ok,
        'syncedAt': datetime.now(timezone.utc).isoformat(),
        'jsearchConfigured': bool(direct_key or jsearch_key),
        'adzunaConfigured': bool(adzuna_id and adzuna_key),
        'portalLinks': _portal_search_links(query, location, opp_type),
    })
