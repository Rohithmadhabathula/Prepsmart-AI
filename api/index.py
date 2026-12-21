"""Vercel WSGI entry point for the existing PrepSmart API."""
import os
import sys
from urllib.parse import parse_qs, urlencode

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from server import app as flask_app

def app(environ, start_response):
    # Vercel can forward either the original path or the rewrite destination.
    query = parse_qs(environ.get("QUERY_STRING", ""), keep_blank_values=True)
    path = environ.get("PATH_INFO", "")
    route = query.pop("__prep_route", [None])[0]
    if path in ("/api/index", "/api/index.py", "/") and route:
        path = "/api/" + route.lstrip("/")
    if not path.startswith("/api/"):
        start_response("404 Not Found", [("Content-Type", "application/json")])
        return [b'{"error":"API route not found"}']
    environ["PATH_INFO"] = path
    environ["QUERY_STRING"] = urlencode(query, doseq=True)
    return flask_app(environ, start_response)

# Vercel Python runtime recognizes a WSGI callable named app.
