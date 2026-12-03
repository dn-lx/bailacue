#!/usr/bin/env python3
"""Copy existing BailaCue Drive quality copies to private Cloudflare R2.

Dry-run is the default. Uploads use short-lived URLs signed by the Supabase
Edge Function, so the R2 access keys remain only in Supabase.
"""
from __future__ import annotations

import argparse
import getpass
import json
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import urljoin

import requests

from convert_drive_library import DERIVED, ROOT, authenticate, download, list_children, originals
from convert_library_multi import LEGACY_PRESET, PRESET, QUALITY

PUBLIC_CONFIG = Path(__file__).resolve().parents[1] / "public-config.json"


def selected_copies(service):
    originals_by_id = originals(service)
    sources = {}
    for dance, folder in DERIVED.items():
        for item in list_children(service, folder):
            props = item.get("appProperties") or {}
            preset = props.get("bailacuePreset", "")
            quality = props.get("bailacueQuality") if preset == PRESET else "720p"
            source = props.get("bailacueSourceId", "")
            name = item.get("name", "")
            try:
                size = int(item.get("size") or 0)
            except (TypeError, ValueError):
                continue
            if (preset not in (PRESET, LEGACY_PRESET) or quality not in QUALITY or
                source not in originals_by_id or originals_by_id[source][0] != dance or
                not re.fullmatch(r"[A-Za-z0-9_-]{10,100}", source) or
                not re.fullmatch(r"[A-Za-z0-9_.()-]{1,190}\.mp4", name) or
                size < 1024 or item.get("mimeType") != "video/mp4"):
                continue
            sources.setdefault(source, {}).setdefault("dance", dance)
            sources[source].setdefault("renditions", {})[quality] = item
    return sources


def supabase_settings():
    config = json.loads(PUBLIC_CONFIG.read_text(encoding="utf-8"))
    base = config.get("supabaseUrl", "").rstrip("/")
    key = config.get("supabasePublishableKey", "")
    if not base.startswith("https://") or not key.startswith("sb_publishable_"):
        raise RuntimeError("The BailaCue Supabase public configuration is incomplete.")
    return base, key


def admin_session(base, publishable_key):
    email = os.environ.get("BAILACUE_SUPABASE_ADMIN_EMAIL") or input("BailaCue administrator email: ").strip()
    password = getpass.getpass("BailaCue administrator password (not saved): ")
    response = requests.post(
        f"{base}/auth/v1/token?grant_type=password",
        headers={"apikey": publishable_key, "Content-Type": "application/json"},
        json={"email": email, "password": password}, timeout=30,
    )
    if not response.ok:
        raise RuntimeError("Supabase administrator sign-in failed. Check the email and password.")
    token = response.json().get("access_token")
    if not token:
        raise RuntimeError("Supabase did not return an administrator session.")
    return requests.Session(), token


def signed_urls(session, base, publishable_key, token, source_id, quality, filename, size):
    response = session.post(
        f"{base}/functions/v1/bailacue-r2/upload",
        headers={
            "apikey": publishable_key,
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        json={"videoId": f"drive:{source_id}", "quality": quality, "filename": filename, "size": size},
        timeout=30,
    )
    if not response.ok:
        raise RuntimeError(f"Supabase could not authorize {quality} for {source_id} ({response.status}).")
    result = response.json()
    if not all(isinstance(result.get(field), str) for field in ("key", "uploadUrl", "headUrl")):
        raise RuntimeError("Supabase returned incomplete R2 upload links.")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--oauth-client", type=Path, required=True, help="Google OAuth Desktop client JSON")
    parser.add_argument("--token", type=Path, default=Path.home() / ".bailacue" / "drive-token.json")
    parser.add_argument("--output", type=Path, default=Path("bailacue-r2-manifest.json"))
    parser.add_argument("--upload", action="store_true", help="Copy files; dry-run is the default.")
    args = parser.parse_args()

    service = authenticate(args.oauth_client, args.token)
    copies = selected_copies(service)
    total_bytes = sum(int(item["size"]) for row in copies.values() for item in row["renditions"].values())
    total_files = sum(len(row["renditions"]) for row in copies.values())
    print(f"Found {total_files} Drive copies for {len(copies)} originals ({total_bytes:,} bytes).")
    if not args.upload:
        print("Dry run only. Add --upload to copy through Supabase-authorized R2 links.")
        return

    base, publishable_key = supabase_settings()
    session, access_token = admin_session(base, publishable_key)
    entries = []
    with tempfile.TemporaryDirectory(prefix="bailacue-r2-migration-") as tmp:
        for index, (source_id, row) in enumerate(sorted(copies.items()), 1):
            renditions = []
            for quality, item in sorted(row["renditions"].items(), key=lambda pair: list(QUALITY).index(pair[0])):
                key_data = signed_urls(session, base, publishable_key, access_token,
                                       source_id, quality, item["name"], int(item["size"]))
                expected_size = int(item["size"])
                remote = session.head(key_data["headUrl"], timeout=(30, 120), allow_redirects=False)
                if remote.status_code == 200:
                    if int(remote.headers.get("Content-Length", "0")) != expected_size:
                        raise RuntimeError(f"Existing R2 object has a different size: {key_data['key']}")
                elif remote.status_code == 404:
                    local = Path(tmp) / f"{source_id}-{quality}.mp4"
                    download(service, item["id"], local, expected_size)
                    with local.open("rb") as stream:
                        uploaded = session.put(
                            key_data["uploadUrl"], data=stream,
                            headers={"Content-Type": "video/mp4"},
                            timeout=(30, 600),
                        )
                    if uploaded.status_code not in (200, 201):
                        raise RuntimeError(f"R2 upload failed for {key_data['key']} ({uploaded.status_code}).")
                    verified = session.head(key_data["headUrl"], timeout=(30, 120), allow_redirects=False)
                    if verified.status_code != 200 or int(verified.headers.get("Content-Length", "0")) != expected_size:
                        raise RuntimeError(f"R2 did not confirm the uploaded object size: {key_data['key']}")
                    local.unlink(missing_ok=True)
                else:
                    raise RuntimeError(f"Could not verify R2 object {key_data['key']} ({remote.status_code}).")
                renditions.append({"quality": quality, "r2Key": key_data["key"],
                                   "filename": item["name"], "size": expected_size})
            entries.append({"sourceId": f"drive:{source_id}", "dance": row["dance"], "renditions": renditions})
            print(f"{index}/{len(copies)} originals copied or already present.")

    manifest = {"version": 2, "rootFolderId": ROOT, "preset": PRESET, "entries": entries}
    args.output.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Manifest saved to {args.output.resolve()}. Import it in the BailaCue admin Video compression panel.")
    print("All R2 signing credentials remained in Supabase; Google Drive files were left unchanged.")


if __name__ == "__main__":
    main()
