#!/usr/bin/env python3
"""Private localhost BailaCue multi-file upload and free FFmpeg conversion.

Run on your own computer. Opens a local-only browser page at 127.0.0.1:38221.
The local desktop Google OAuth credentials are never sent to Netlify or copied
into the public website. Video bytes stay local until uploaded to Google Drive.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import secrets
import shutil
import tempfile
import threading
import webbrowser
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from convert_drive_library import authenticate, originals, ORIGINAL
from convert_library_multi import (
    PRESET, MANIFEST, VALID_QUALITIES, QUALITY,
    convert_one, create_original, existing_renditions, save_manifest,
    process_existing,
)
from local_upload_page import PAGE

HOST = "127.0.0.1"
PORT = 38221
MAX_UPLOAD = 2 * 1024 * 1024 * 1024
EXTENSIONS = {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi", ".3gp"}
BYTE_CHUNK = 1024 * 1024


def run_server(oauth_client, token, manifest, ffmpeg, ffprobe, qualities, port, launch):
    if not shutil.which(ffmpeg) or not shutil.which(ffprobe):
        raise RuntimeError("Install the free ffmpeg and ffprobe programs first.")
    service = authenticate(oauth_client, token)
    source_map = originals(service)
    copied = existing_renditions(service, source_map)
    save_manifest(manifest, copied)
    state = {
        "busy": False, "message": f"Ready · {len(source_map)} originals in Drive / {len(copied)} have optimized copies.",
        "processed": 0,
    }
    lock = threading.Lock()
    access_key = secrets.token_urlsafe(24)

    def update(message):
        with lock:
            state["message"] = str(message)[:500]
        print(message, flush=True)

    def start_processing():
        with lock:
            if state["busy"]:
                return False
            state["busy"] = True
        return True

    def stop_processing():
        with lock:
            state["busy"] = False

    class Handler(BaseHTTPRequestHandler):
        server_version = "BailaCueLocal/1.0"
        def log_message(self, fmt, *args):
            if "api/info" not in str(args):
                super().log_message(fmt, *args)

        def send_json(self, value, code=200):
            raw = json.dumps(value).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def allowed_host(self):
            # Reject DNS rebinding: never serve the token-bearing HTML to a
            # foreign hostname resolving to 127.0.0.1.
            return self.headers.get("Host") == f"{HOST}:{port}"

        def authorized(self):
            # No CORS or remote network listener. Only same-origin local page
            # knows the random token; no arbitrary website can trigger encoding.
            origin = self.headers.get("Origin")
            expected = f"http://{HOST}:{port}"
            return (self.allowed_host() and origin in (None, expected) and
                    self.headers.get("X-BailaCue-Token") == access_key)

        def do_GET(self):
            if not self.allowed_host():
                self.send_json({"error": "Local requests must use the 127.0.0.1 address."}, 403)
                return
            pathname = urlparse(self.path).path
            if pathname == "/":
                html = PAGE.replace("__TOKEN__", json.dumps(access_key)).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(html)))
                self.end_headers()
                self.wfile.write(html)
            elif pathname == "/api/info":
                with lock:
                    status = {"running": state["busy"], "message": state["message"],
                              "processed": state["processed"], "preset": PRESET}
                self.send_json(status)
            elif pathname == "/api/manifest":
                if not manifest.exists():
                    self.send_json({"error": "No completed renditions found."}, 404)
                    return
                data = manifest.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Disposition", 'attachment; filename="bailacue-optimized-manifest.json"')
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            else:
                self.send_json({"error": "Not found"}, 404)

        def do_POST(self):
            parsed = urlparse(self.path)
            if not self.authorized():
                self.send_json({"error": "Unauthorized local action."}, 403)
                return
            params = parse_qs(parsed.query)
            requested = tuple(dict.fromkeys(params.get("qualities", [",".join(qualities)])[0].split(",")))
            if not requested or any(q not in VALID_QUALITIES or q not in qualities for q in requested):
                self.send_json({"error": "Select at least one supported video resolution."}, 400)
                return
            if parsed.path == "/api/process-existing":
                if not start_processing():
                    self.send_json({"error": "A video conversion is already running."}, 409)
                    return
                def worker():
                    try:
                        process_existing(
                            service, ffmpeg, ffprobe, manifest, max_videos=0,
                            dry_run=False, requested=requested, progress=update,
                        )
                        update("One-time backfill finished. Download the latest manifest.")
                    except Exception as error:
                        update("Backfill needs attention: "+str(error)+" · completed video copies are saved; rerun to retry failures.")
                    finally:
                        # Always reconcile even if individual videos were skipped.
                        # Otherwise the next browser upload might accidentally
                        # replace the full backfill manifest with stale entries.
                        try:
                            refreshed_sources = originals(service)
                            refreshed_copies = existing_renditions(service, refreshed_sources)
                            source_map.clear()
                            source_map.update(refreshed_sources)
                            copied.clear()
                            copied.update(refreshed_copies)
                            save_manifest(manifest, copied)
                        except Exception as error:
                            print("Could not refresh local backfill index: " + str(error), flush=True)
                        stop_processing()
                threading.Thread(target=worker, name="bailacue-backfill", daemon=True).start()
                self.send_json({"started": True}, 202)
                return
            if parsed.path != "/api/upload":
                self.send_json({"error": "Unknown action."}, 404)
                return
            if not start_processing():
                self.send_json({"error": "Another conversion is running."}, 409)
                return
            try:
                args = parse_qs(parsed.query)
                dance = args.get("dance", [""])[0]
                filename = args.get("name", [""])[0]
                length = int(self.headers.get("Content-Length") or "0")
                if (dance not in ORIGINAL or len(filename) > 180 or not filename
                    or Path(filename).name != filename or Path(filename).suffix.lower() not in EXTENSIONS
                    or length < 1024 or length > MAX_UPLOAD
                    or self.headers.get("Content-Type", "").split(";")[0] != "application/octet-stream"):
                    self.send_json({"error": "Invalid original video name, type, or size."}, 400)
                    return
                with tempfile.TemporaryDirectory(prefix="bailacue-local-upload-") as temp:
                    path = Path(temp) / ("source" + Path(filename).suffix.lower())
                    remaining = length
                    digest = hashlib.sha256()
                    with path.open("wb") as sink:
                        while remaining > 0:
                            data = self.rfile.read(min(BYTE_CHUNK, remaining))
                            if not data:
                                raise RuntimeError("Browser upload was interrupted.")
                            sink.write(data)
                            digest.update(data)
                            remaining -= len(data)
                    if path.stat().st_size != length:
                        raise RuntimeError("Uploaded file byte count is incomplete.")
                    checksum = digest.hexdigest()
                    existing = next((
                        item for source_dance, item in source_map.values()
                        if source_dance == dance and
                           item.get("appProperties", {}).get("bailacueUploadSha256") == checksum and
                           int(item.get("size") or -1) == length
                    ), None)
                    if existing:
                        original = existing
                        update(f"Resuming previously uploaded original {original['name']} without a duplicate.")
                    else:
                        update(f"Uploading untouched original {filename} into {dance} Drive folder…")
                        original = create_original(service, dance, filename, path, checksum)
                        source_map[original["id"]] = (dance, original)
                    update("Original saved to Google Drive. Preparing optimized quality copies.")
                    completed = convert_one(
                        service, original["id"], dance, original, copied,
                        ffmpeg, ffprobe, manifest, requested, update,
                        local_original=path,
                    )
                    with lock:
                        state["processed"] += 1
                    update(f"{original['name']} ready: "+", ".join(completed))
                    self.send_json({"success": True, "sourceId": "drive:"+original["id"],
                                    "qualities": completed})
            except Exception as error:
                update("Conversion error: "+str(error))
                self.send_json({"error": str(error)[:350] + " (an original may already be saved in Drive; check before retrying)."}, 500)
            finally:
                stop_processing()

        def do_OPTIONS(self):
            # No cross-origin preflight or Access-Control-Allow-Origin.
            self.send_response(403)
            self.send_header("Content-Length", "0")
            self.end_headers()

    server = ThreadingHTTPServer((HOST, port), Handler)
    address = f"http://{HOST}:{port}/"
    print(f"Local BailaCue conversion studio: {address}")
    print("Only this computer can connect. Use Ctrl+C to exit.")
    if launch:
        webbrowser.open(address)
    try:
        server.serve_forever(poll_interval=0.3)
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


def main():
    parser = argparse.ArgumentParser(description="Private local-browser BailaCue bulk uploader.")
    parser.add_argument("--oauth-client", type=Path, required=True,
                        help="Private Google OAuth Desktop client JSON.")
    parser.add_argument("--token", type=Path,
                        default=Path.home() / ".config" / "bailacue" / "google_token.json")
    parser.add_argument("--manifest", type=Path, default=Path(MANIFEST))
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    parser.add_argument("--qualities", nargs="+", choices=VALID_QUALITIES,
                        default=list(VALID_QUALITIES))
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--no-browser", action="store_true")
    options = parser.parse_args()
    if options.port < 1024 or options.port > 65535:
        parser.error("Choose a non-system local port.")
    run_server(options.oauth_client, options.token, options.manifest,
               options.ffmpeg, options.ffprobe,
               tuple(dict.fromkeys(options.qualities)), options.port,
               not options.no_browser)


if __name__ == "__main__":
    main()
