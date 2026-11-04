import os
from flask import Flask, send_from_directory, jsonify, request
from flask_cors import CORS

app = Flask(__name__, static_folder='.')
CORS(app)

@app.route('/')
def serve_index():
    return send_from_directory('.', 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    if os.path.exists(path):
        return send_from_directory('.', path)
    return send_from_directory('.', 'index.html')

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
