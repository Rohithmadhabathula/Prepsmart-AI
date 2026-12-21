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


@app.route('/api/avatar/config', methods=['GET'])
def avatar_config():
    response = jsonify(mode='browser', freeOnly=True, clientKey='', agents={},
                       hasDidApiKey=False, hasHeygenKey=False, heygenAvatars={})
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
    res = jsonify({
        'ai': {
            'configured': ai_ready,
            'provider': cfg['provider'] if ai_ready else 'none',
            'model': active_model,
            'env_configured': cfg['source'] == 'env',
            'ollama_running': ollama_running,
            'ollama_models': ollama_models,
        },
        'elevenlabs': {'configured': False},
        'did': {'configured': False, 'agents': [], 'api_key_configured': False},
        'heygen': {'configured': False},
        'avatar': {'mode': 'browser', 'freeOnly': True},
        'jobs': {'jsearch': False, 'adzuna': False},
        'images': {'google': False, 'stock': False},
    })
    res.headers['Cache-Control'] = 'no-store'
    return res


# Retired paid providers: keep the HTTP contract explicit for old clients.
@app.route('/api/tts/elevenlabs', methods=['POST'])
@app.route('/api/avatar/talk', methods=['POST'])
@app.route('/api/avatar/heygen-token', methods=['POST'])
def paid_media_disabled():
    return jsonify(error='Cloud media service is disabled in free-only mode. Use the browser voice and animated avatar.',
                   code='free_only', mode='browser'), 410


@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({
        "status": "online",
        "app": "PrepSmart AI - Autonomous Career & Communication Suite",
        "version": "2.2.0-free",
        "features": [
            "AI PPT Generation & Slide Coach (PowerPoint .pptx)",
            "Animated Browser Avatar Mock Interview (browser speech)",
            "AI Group Discussion (GD) Multi-Agent Simulator",
            "JAM 60-Second Speech Challenge",
            "ATS Resume Detector & AI-Free Humanizer",
            "Free-source Job Matcher & Internships"
        ]
    })

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5050))
    print("\n" + "="*60)
    print(">> PREPSMART AI - AUTONOMOUS CAREER & COMMUNICATION SUITE")
    print(f">> Local Web Server running at: http://127.0.0.1:{port}")
    print("="*60 + "\n")
    app.run(host='127.0.0.1', port=port, debug=False)
