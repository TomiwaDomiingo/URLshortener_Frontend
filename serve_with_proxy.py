import os
import re
from flask import Flask, send_from_directory, request, Response
import requests

FRONTEND_ROOT = os.path.abspath(".")
BACKEND_BASE = "http://localhost:5000"
PORT = 5500

app = Flask(__name__, static_folder=None)

TEMPLATE_DIR = os.path.join(FRONTEND_ROOT, "template")
SCRIPTS_DIR = os.path.join(FRONTEND_ROOT, "scripts")
STATIC_DIR = os.path.join(FRONTEND_ROOT, "static")

SHORT_CODE_RE = re.compile(r"^[A-Za-z0-9]{4,32}$")  # e.g., abc123

def _proxy(method, path):
    url = f"{BACKEND_BASE}{path}"
    headers = {k: v for k, v in request.headers.items() if k.lower() != "host"}
    r = requests.request(
        method=method,
        url=url,
        headers=headers,
        params=request.args,
        data=request.get_data(),
        cookies=request.cookies,
        allow_redirects=False,
    )
    excluded = {"content-encoding", "content-length", "transfer-encoding", "connection"}
    resp_headers = [(k, v) for k, v in r.headers.items() if k.lower() not in excluded]
    return Response(r.content, status=r.status_code, headers=resp_headers)


@app.route("/api/<path:subpath>", methods=["GET","POST","PUT","PATCH","DELETE","OPTIONS"])
def proxy_api(subpath):
    return _proxy(request.method, f"/api/{subpath}")


@app.route("/static/<path:filename>")
def static_files(filename):
    return send_from_directory(STATIC_DIR, filename)

@app.route("/scripts/<path:filename>")
def script_files(filename):
    return send_from_directory(SCRIPTS_DIR, filename)


@app.route("/")
def root():
    return send_from_directory(TEMPLATE_DIR, "welcome.html")

@app.route("/<path:filename>")
def pages_or_shortcodes(filename):

    if filename.endswith(".html"):
        full_path = os.path.join(TEMPLATE_DIR, filename)
        if os.path.exists(full_path):
            return send_from_directory(TEMPLATE_DIR, filename)
        # fallback to welcome if missing
        return send_from_directory(TEMPLATE_DIR, "welcome.html")


    if "." not in filename and SHORT_CODE_RE.match(filename):
        return _proxy("GET", f"/{filename}")


    full_path = os.path.join(FRONTEND_ROOT, filename)
    if os.path.exists(full_path):
        return send_from_directory(os.path.dirname(full_path) or ".", os.path.basename(full_path))


    return send_from_directory(TEMPLATE_DIR, "welcome.html")

if __name__ == "__main__":
    print(f"Serving frontend with proxy at http://localhost:{PORT}/ (backend {BACKEND_BASE})")
    app.run(port=PORT, debug=False)