import base64
import hashlib
import io
import json
import os
import re
import time
import urllib.error
import urllib.request
import uuid
from flask import Flask, Response, send_from_directory, jsonify, request
from flask_cors import CORS


def _load_local_env():
    """Load .env / .env.local into os.environ without overriding existing env vars."""
    root = os.path.dirname(os.path.abspath(__file__))
    for name in ('.env', '.env.local'):
        env_path = os.path.join(root, name)
        if not os.path.isfile(env_path):
            continue
        try:
            with open(env_path, 'r', encoding='utf-8') as f:
                for raw in f:
                    line = raw.strip()
                    if not line or line.startswith('#'):
                        continue
                    if line.startswith('export '):
                        line = line[7:].strip()
                    if '=' not in line:
                        continue
                    key, val = line.split('=', 1)
                    key = key.strip()
                    val = val.strip()
                    if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
                        val = val[1:-1]
                    if key:
                        os.environ.setdefault(key, val)
        except OSError:
            pass


_load_local_env()

app = Flask(__name__, static_folder=None)
from auth_store import secure_mode
if not secure_mode():
    CORS(app)
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024
from ppt_ai import ppt_api
import slides_ai  # Register PowerPoint preparation routes before mounting ppt_api.
app.register_blueprint(ppt_api)
from interview_ai import iv_api
app.register_blueprint(iv_api)
from gd_ai import gd_api
app.register_blueprint(gd_api)
from resume_ai import resume_api
app.register_blueprint(resume_api)
from jobs_ai import jobs_api
app.register_blueprint(jobs_api)
from doom_ai import doom_api
app.register_blueprint(doom_api)

@app.route('/')
def serve_index():
    return send_from_directory('.', 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    parts = [p for p in path.replace('\\', '/').split('/') if p]
    if any(p.startswith('.') for p in parts) or path.lower().endswith('.py'):
        return jsonify({'error': 'Not found'}), 404
    if path.startswith('api/'):
        return jsonify(error='API route not found'), 404
    if os.path.isfile(path) and (path.endswith(('.js', '.css', '.html', '.png', '.jpg', '.jpeg', '.svg', '.webp', '.ico')) and not path.startswith('docs/')):
        return send_from_directory('.', path)
    return send_from_directory('.', 'index.html')

def _is_allowed_local_origin():
    if os.environ.get('VERCEL'):
        origin = request.headers.get('Origin', '')
        return request.headers.get('Sec-Fetch-Site') != 'cross-site' and (not origin or origin == 'https://' + request.host)
    allowed = {f'http://127.0.0.1:{os.environ.get("PORT", "5050")}', f'http://localhost:{os.environ.get("PORT", "5050")}'}
    if request.headers.get('Origin') and request.headers['Origin'] not in allowed:
        return False
    if request.headers.get('Sec-Fetch-Site') == 'cross-site':
        return False
    return True


@app.before_request
def hosted_guard():
    if secure_mode() and request.path.startswith('/api/') and not _is_allowed_local_origin():
        return jsonify(error='Cross-origin API request rejected.'), 403
    if request.path.startswith('/api/') and request.is_json and not isinstance(request.get_json(silent=True), dict):
        return jsonify(error='Send a valid JSON object.'), 400

from auth_api import init_auth
init_auth(app)

@app.post('/api/speech/transcribe')
def transcribe_speech():
    # Account gate applies before this handler. Audio is forwarded only on explicit upload.
    key = os.environ.get('GROQ_API_KEY', '').strip()
    if not key:
        return jsonify(error='Speech transcription provider is not configured.'), 503
    audio = request.files.get('audio')
    if audio is None:
        return jsonify(error='Audio recording required.'), 400
    formats = {'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/wav': 'wav',
               'audio/mp4': 'm4a', 'audio/mpeg': 'mp3'}
    mime = (audio.mimetype or '').lower()
    if mime not in formats:
        return jsonify(error='Unsupported audio format.'), 415
    content = audio.stream.read(3 * 1024 * 1024 + 1)
    if not content or len(content) > 3 * 1024 * 1024:
        return jsonify(error='Audio must be nonempty and at most 3 MB.'), 400
    boundary = 'PrepSpeech' + uuid.uuid4().hex
    fields = {'model': 'whisper-large-v3-turbo', 'language': 'en', 'response_format': 'json'}
    body = b''
    for name, value in fields.items():
        body += (f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n').encode()
    body += (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="speech.{formats[mime]}"\r\nContent-Type: {mime}\r\n\r\n').encode() + content + f'\r\n--{boundary}--\r\n'.encode()
    req = urllib.request.Request('https://api.groq.com/openai/v1/audio/transcriptions',
        data=body, headers={'Authorization': 'Bearer ' + key,
        'Content-Type': 'multipart/form-data; boundary=' + boundary}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            result = json.loads(response.read().decode('utf-8'))
        if not isinstance(result.get('text'), str):
            return jsonify(error='Invalid transcription response.'), 502
        return jsonify(text=result['text'].strip())
    except urllib.error.HTTPError as exc:
        return jsonify(error='Speech provider request failed.', provider_status=exc.code), 502
    except (OSError, ValueError):
        return jsonify(error='Speech provider unavailable.'), 503


_PERSONA_MEDIA = {
    'aarav': {'voice_id': 'pNInz6obpgDQGcFmaJgB', 'ms_voice': 'en-IN-PrabhatNeural', 'crop': (190, 45, 834, 465)},
    'priya': {'voice_id': '21m00Tcm4TlvDq8ikWAM', 'ms_voice': 'en-IN-NeerjaNeural', 'crop': (230, 85, 850, 490)},
    'vikram': {'voice_id': 'AZnzlk1XvdvUeBnXmlld', 'ms_voice': 'en-IN-PrabhatNeural', 'crop': (205, 165, 845, 575)},
    'ananya': {'voice_id': 'ThT5KcBeYPX3keUQqHPh', 'ms_voice': 'en-IN-NeerjaNeural', 'crop': None},
    'rahul': {'voice_id': 'VR6AewLTigWG4xSOukaG', 'ms_voice': 'en-IN-PrabhatNeural', 'crop': None},
    'kavita': {'voice_id': 'EXAVITQu4vr4xnSDxMaL', 'ms_voice': 'en-IN-NeerjaNeural', 'crop': None},
}
_DID_IMAGE_CACHE = {}
_HEYGEN_AVATAR_CACHE = {}


def _did_auth_header(raw_key: str) -> str:
    key = (raw_key or '').strip()
    if not key:
        return ''
    if key.lower().startswith('basic '):
        return 'Basic ' + key[6:].strip()
    if ':' in key:
        return 'Basic ' + base64.b64encode(key.encode('utf-8')).decode('ascii')
    return 'Basic ' + key


def _multipart_post(url: str, field_name: str, filename: str, content: bytes, content_type: str, auth_header: str, timeout: int = 20):
    boundary = f'----PrepSmartBoundary{uuid.uuid4().hex}'
    body = (
        f'--{boundary}\r\n'
        f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'
        f'Content-Type: {content_type}\r\n\r\n'
    ).encode('utf-8') + content + f'\r\n--{boundary}--\r\n'.encode('utf-8')
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            'Accept': 'application/json',
            'Authorization': auth_header,
            'Content-Type': f'multipart/form-data; boundary={boundary}',
            'User-Agent': 'PrepSmart-AI/1.0',
        },
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode('utf-8'))


def _fetch_elevenlabs_audio(text: str, voice_id: str, api_key: str) -> bytes:
    payload = {
        'text': text,
        'model_id': 'eleven_multilingual_v2',
        'voice_settings': {'stability': 0.55, 'similarity_boost': 0.78},
    }
    req = urllib.request.Request(
        f'https://api.elevenlabs.io/v1/text-to-speech/{voice_id}',
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': api_key,
            'User-Agent': 'PrepSmart-AI/1.0',
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read(5 * 1024 * 1024)


def _portrait_jpeg_bytes(persona: str) -> bytes:
    root = os.path.dirname(os.path.abspath(__file__))
    img_path = os.path.join(root, 'assets', 'moderator.jpg' if persona == 'rahul' else f'{persona}.jpg')
    if not os.path.isfile(img_path):
        raise FileNotFoundError(f'Portrait missing for {persona}')
    crop_box = _PERSONA_MEDIA[persona].get('crop')
    if crop_box:
        try:
            from PIL import Image
            with Image.open(img_path) as im:
                cropped = im.convert('RGB').crop(crop_box).resize((720, 468), Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                cropped.save(buf, format='JPEG', quality=92)
                return buf.getvalue()
        except Exception:
            pass
    with open(img_path, 'rb') as f:
        return f.read()


def _did_source_url(persona: str, auth_header: str) -> str:
    env_url = os.environ.get('DID_SOURCE_URL_' + persona.upper(), '').strip()
    if env_url.startswith(('http://', 'https://', 's3://')):
        return env_url
    key_hash = hashlib.sha256(auth_header.encode('utf-8')).hexdigest()[:12]
    cache_key = (key_hash, persona)
    if cache_key in _DID_IMAGE_CACHE:
        return _DID_IMAGE_CACHE[cache_key]
    data = _portrait_jpeg_bytes(persona)
    uploaded = _multipart_post('https://api.d-id.com/images', 'image', f'{persona}.jpg', data, 'image/jpeg', auth_header)
    url = uploaded.get('url') or ''
    if not url:
        raise ValueError('D-ID image upload did not return URL')
    _DID_IMAGE_CACHE[cache_key] = url
    return url


@app.route('/api/avatar/config', methods=['GET'])
def avatar_config():
    # Origin-restricted config exposing ONLY public client keys and provider capability booleans.
    if not _is_allowed_local_origin():
        return jsonify({'error': 'Origin not allowed'}), 403
    raw_client = os.environ.get('DID_CLIENT_KEY', '').strip()
    disabled = os.environ.get('PREPSMART_AVATAR_ENABLED', '').strip() == '0'
    key = raw_client if (raw_client and not disabled) else ''
    agents = {n: os.environ.get('DID_AGENT_' + n.upper(), '').strip() for n in _PERSONA_MEDIA} if key else {}
    has_did_api = bool(os.environ.get('DID_API_KEY', '').strip() and not disabled)
    has_heygen = bool(os.environ.get('HEYGEN_API_KEY', '').strip() and not disabled)
    heygen_avatars = {n: os.environ.get('HEYGEN_AVATAR_' + n.upper(), '').strip() for n in _PERSONA_MEDIA} if has_heygen else {}
    response = jsonify({
        'clientKey': key,
        'agents': agents,
        'hasDidApiKey': has_did_api,
        'hasHeygenKey': has_heygen,
        'heygenAvatars': heygen_avatars,
    })
    response.headers['Cache-Control'] = 'no-store'
    return response


@app.route('/api/keys/status', methods=['GET'])
def keys_status():
    from ppt_ai import _env_config, _is_local_ollama, _pick_ollama_model, probe_ollama
    cfg = _env_config()
    ollama_running, ollama_models = (False, [])
    if _is_local_ollama(cfg['base_url']) and not os.environ.get('VERCEL'):
        ollama_running, ollama_models = probe_ollama(cfg['base_url'])
    ai_ready = bool(cfg['api_key']) or (ollama_running and bool(ollama_models))
    active_model = _pick_ollama_model(cfg['model'], ollama_models) if ollama_running and ollama_models else cfg['model']
    elevenlabs_ready = bool(os.environ.get('ELEVENLABS_API_KEY', '').strip())
    did_client = os.environ.get('DID_CLIENT_KEY', '').strip()
    did_api = os.environ.get('DID_API_KEY', '').strip()
    did_disabled = os.environ.get('PREPSMART_AVATAR_ENABLED', '').strip() == '0'
    did_agents = [n for n in _PERSONA_MEDIA if os.environ.get('DID_AGENT_' + n.upper(), '').strip()]
    did_ready = (not did_disabled) and (bool(did_api) or bool(did_client and did_agents))
    heygen_ready = (not did_disabled) and bool(os.environ.get('HEYGEN_API_KEY', '').strip())
    jsearch_ready = bool((os.environ.get('OPENWEBNINJA_API_KEY') or os.environ.get('JSEARCH_API_KEY') or os.environ.get('RAPIDAPI_KEY') or '').strip())
    adzuna_ready = bool(os.environ.get('ADZUNA_APP_ID', '').strip() and os.environ.get('ADZUNA_APP_KEY', '').strip())
    google_img_ready = bool(
        (os.environ.get('GOOGLE_CSE_KEY', '').strip() and os.environ.get('GOOGLE_CSE_CX', '').strip())
        or os.environ.get('SERPAPI_KEY', '').strip()
    )
    stock_img_ready = bool(any(os.environ.get(k, '').strip() for k in ('PEXELS_API_KEY', 'UNSPLASH_ACCESS_KEY', 'PIXABAY_API_KEY')))
    res = jsonify({
        'ai': {
            'configured': ai_ready,
            'provider': cfg['provider'] if ai_ready else 'none',
            'model': active_model,
            'env_configured': cfg['source'] == 'env',
            'ollama_running': ollama_running,
            'ollama_models': ollama_models,
        },
        'elevenlabs': {'configured': elevenlabs_ready},
        'did': {'configured': did_ready, 'agents': did_agents, 'api_key_configured': bool(did_api and not did_disabled)},
        'heygen': {'configured': heygen_ready},
        'jobs': {'jsearch': jsearch_ready, 'adzuna': adzuna_ready},
        'images': {'google': google_img_ready, 'stock': stock_img_ready},
    })
    res.headers['Cache-Control'] = 'no-store'
    return res


@app.route('/api/tts/elevenlabs', methods=['POST'])
def elevenlabs_tts():
    if not _is_allowed_local_origin():
        return jsonify({'error': 'Origin not allowed'}), 403
    d = request.get_json(silent=True) or {}
    text = str(d.get('text') or '').strip()
    voice_id = str(d.get('voice_id') or os.environ.get('ELEVENLABS_VOICE_ID') or 'pNInz6obpgDQGcFmaJgB').strip()
    api_key = str((None if secure_mode() else d.get('api_key')) or os.environ.get('ELEVENLABS_API_KEY') or '').strip()
    if not text or len(text) > 3000:
        return jsonify({'error': 'Invalid speech text (1-3000 chars).'}), 400
    if not re.fullmatch(r'[A-Za-z0-9_-]{6,64}', voice_id):
        return jsonify({'error': 'Invalid ElevenLabs voice ID.'}), 400
    if not api_key:
        return jsonify({'error': 'ElevenLabs API key not configured.'}), 400
    try:
        audio = _fetch_elevenlabs_audio(text, voice_id, api_key)
        return Response(audio, mimetype='audio/mpeg', headers={'Cache-Control': 'no-store'})
    except urllib.error.HTTPError as exc:
        return jsonify({'error': f'ElevenLabs returned HTTP {exc.code}. Check your API key or quota.'}), 502
    except Exception:
        return jsonify({'error': 'ElevenLabs speech service unreachable.'}), 503


@app.route('/api/avatar/talk', methods=['POST'])
def avatar_talk():
    """Generate a photorealistic lip-synced talking video via D-ID Talks REST API."""
    if not _is_allowed_local_origin():
        return jsonify({'error': 'Origin not allowed'}), 403
    if os.environ.get('PREPSMART_AVATAR_ENABLED', '').strip() == '0':
        return jsonify({'error': 'Avatar video generation disabled by PREPSMART_AVATAR_ENABLED=0.'}), 400

    d = request.get_json(silent=True) or {}
    text = str(d.get('text') or '').strip()
    persona = str(d.get('persona') or 'aarav').strip().lower()
    if persona not in _PERSONA_MEDIA:
        persona = 'aarav'
    if secure_mode() and len(text)>800:
        return jsonify({'error':'Avatar speech is limited to 800 characters in the hosted pilot; using audio fallback.'}), 400
    if not text or len(text) > 2500:
        return jsonify({'error': 'Invalid speech text (1-2500 chars).'}), 400

    raw_did_key = str((None if secure_mode() else d.get('api_key')) or os.environ.get('DID_API_KEY') or '').strip()
    auth_header = _did_auth_header(raw_did_key)
    if not auth_header:
        return jsonify({'error': 'D-ID REST API key (DID_API_KEY) not configured.'}), 400

    try:
        source_url = _did_source_url(persona, auth_header)
        el_key = str((None if secure_mode() else d.get('elevenlabs_key')) or os.environ.get('ELEVENLABS_API_KEY') or '').strip()
        script = None
        if el_key:
            try:
                voice_id = str((None if secure_mode() else d.get('voice_id')) or _PERSONA_MEDIA[persona]['voice_id']).strip()
                if not re.fullmatch(r'[A-Za-z0-9_-]{6,64}', voice_id):
                    raise ValueError('Invalid voice ID')
                mp3 = _fetch_elevenlabs_audio(text, voice_id, el_key)
                uploaded_audio = _multipart_post('https://api.d-id.com/audios', 'audio', f'{persona}.mp3', mp3, 'audio/mpeg', auth_header)
                if uploaded_audio.get('url'):
                    script = {'type': 'audio', 'audio_url': uploaded_audio['url']}
            except Exception:
                script = None

        if not script:
            script = {
                'type': 'text',
                'input': text,
                'provider': {'type': 'microsoft', 'voice_id': _PERSONA_MEDIA[persona]['ms_voice']},
            }

        talk_payload = json.dumps({
            'source_url': source_url,
            'script': script,
            'config': {'fluent': True, 'pad_audio': 0.0, 'stitch': True},
        }).encode('utf-8')
        create_req = urllib.request.Request(
            'https://api.d-id.com/talks',
            data=talk_payload,
            headers={
                'Accept': 'application/json',
                'Content-Type': 'application/json',
                'Authorization': auth_header,
                'User-Agent': 'PrepSmart-AI/1.0',
            },
            method='POST',
        )
        with urllib.request.urlopen(create_req, timeout=15) as resp:
            created = json.loads(resp.read().decode('utf-8'))
        talk_id = created.get('id')
        if not talk_id:
            return jsonify({'error': 'D-ID did not return a talk job ID.'}), 502

        poll_req = urllib.request.Request(
            f'https://api.d-id.com/talks/{talk_id}',
            headers={'Accept': 'application/json', 'Authorization': auth_header, 'User-Agent': 'PrepSmart-AI/1.0'},
        )
        deadline = time.time() + 34
        while time.time() < deadline:
            with urllib.request.urlopen(poll_req, timeout=10) as p_resp:
                job = json.loads(p_resp.read().decode('utf-8'))
            status = job.get('status')
            if status == 'done' and job.get('result_url'):
                return jsonify({'video_url': job['result_url'], 'engine': 'did-talks', 'duration': job.get('duration')})
            if status in ('error', 'rejected'):
                msg = (job.get('error') or {}).get('description') or 'D-ID video generation failed.'
                return jsonify({'error': msg}), 502
            time.sleep(0.65)
        return jsonify({'error': 'D-ID video generation timed out.'}), 504
    except urllib.error.HTTPError as exc:
        return jsonify({'error': f'D-ID API returned HTTP {exc.code}. Check DID_API_KEY and credits.'}), 502
    except Exception:
        return jsonify({'error': 'D-ID video avatar service unreachable.'}), 503


@app.route('/api/avatar/heygen-token', methods=['POST'])
def avatar_heygen_token():
    """Mint a short-lived HeyGen Streaming Avatar session token."""
    if not _is_allowed_local_origin():
        return jsonify({'error': 'Origin not allowed'}), 403
    if os.environ.get('PREPSMART_AVATAR_ENABLED', '').strip() == '0':
        return jsonify({'error': 'Avatar streaming disabled by PREPSMART_AVATAR_ENABLED=0.'}), 400

    d = request.get_json(silent=True) or {}
    persona = str(d.get('persona') or 'aarav').strip().lower()
    if persona not in _PERSONA_MEDIA:
        persona = 'aarav'
    api_key = str((None if secure_mode() else d.get('api_key')) or os.environ.get('HEYGEN_API_KEY') or '').strip()
    if not api_key:
        return jsonify({'error': 'HeyGen API key (HEYGEN_API_KEY) not configured.'}), 400

    try:
        tok_req = urllib.request.Request(
            'https://api.heygen.com/v1/streaming.create_token',
            data=b'{}',
            headers={'Accept': 'application/json', 'Content-Type': 'application/json', 'x-api-key': api_key, 'User-Agent': 'PrepSmart-AI/1.0'},
            method='POST',
        )
        with urllib.request.urlopen(tok_req, timeout=12) as resp:
            tok_data = json.loads(resp.read().decode('utf-8'))
        token = (tok_data.get('data') or {}).get('token')
        if not token:
            return jsonify({'error': 'HeyGen did not return a streaming token.'}), 502

        avatar_id = str(
            d.get('avatar_id')
            or os.environ.get('HEYGEN_AVATAR_' + persona.upper())
            or os.environ.get('HEYGEN_AVATAR_ID')
            or _HEYGEN_AVATAR_CACHE.get(persona)
            or ''
        ).strip()
        if not avatar_id:
            try:
                list_req = urllib.request.Request(
                    'https://api.heygen.com/v1/streaming/avatar.list',
                    headers={'Accept': 'application/json', 'x-api-key': api_key, 'User-Agent': 'PrepSmart-AI/1.0'},
                )
                with urllib.request.urlopen(list_req, timeout=10) as l_resp:
                    l_data = json.loads(l_resp.read().decode('utf-8'))
                items = l_data.get('data') or []
                active_ids = [x.get('avatar_id') for x in items if isinstance(x, dict) and x.get('avatar_id')]
                if active_ids:
                    idx = list(_PERSONA_MEDIA.keys()).index(persona) % len(active_ids)
                    avatar_id = active_ids[idx]
                    _HEYGEN_AVATAR_CACHE[persona] = avatar_id
            except Exception:
                pass

        return jsonify({'token': token, 'avatar_id': avatar_id or 'Wayne_20240711'})
    except urllib.error.HTTPError as exc:
        return jsonify({'error': f'HeyGen returned HTTP {exc.code}. Check HEYGEN_API_KEY and credits.'}), 502
    except Exception:
        return jsonify({'error': 'HeyGen streaming service unreachable.'}), 503

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({
        "status": "online",
        "app": "PrepSmart AI - Autonomous Career & Communication Suite",
        "version": "2.1.0",
        "features": [
            "AI PPT Generation & Slide Coach (PowerPoint .pptx)",
            "Realistic Video Mock Interview (Indian Accent & ElevenLabs)",
            "AI Group Discussion (GD) Multi-Agent Simulator",
            "JAM 60-Second Speech Challenge",
            "ATS Resume Detector & AI-Free Humanizer",
            "Job Matcher (LinkedIn, Naukri, Indeed) & Auto-Fill & Internships"
        ]
    })

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5050))
    print("\n" + "="*60)
    print(">> PREPSMART AI - AUTONOMOUS CAREER & COMMUNICATION SUITE")
    print(f">> Local Web Server running at: http://127.0.0.1:{port}")
    print("="*60 + "\n")
    app.run(host='127.0.0.1', port=port, debug=False)
