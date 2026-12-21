from http.server import BaseHTTPRequestHandler
import json

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        response = {
            "status": "online",
            "app": "PrepSmart AI - Autonomous Career & Communication Suite",
            "version": "2.2.0-free",
            "platform": "Vercel Serverless Function",
            "features": [
                "AI PPT Generation & Slide Coach (PowerPoint .pptx)",
                "Browser-animated Mock Interview (device speech, approximate lip-sync)",
                "AI Group Discussion (GD) Multi-Agent Simulator",
                "JAM 60-Second Speech Challenge",
                "ATS Resume Detector & AI-Free Humanizer",
                "Free-source Job Matcher & Internships"
            ]
        }
        self.wfile.write(json.dumps(response).encode('utf-8'))

