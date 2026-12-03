#!/usr/bin/env python3
"""Copy existing BailaCue Drive quality copies to private Cloudflare R2.

Dry-run is the default. Uploads are opt-in with --upload. This never deletes or
modifies Google Drive originals or existing derivative copies.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import tempfile
from pathlib import Path

from convert_drive_library import DERIVED, ROOT, authenticate, download, list_children, originals
from convert_library_multi import LEGACY_PRESET, PRESET, QUALITY

ACCOUNT = "7d7dc8bd5da2737d187763562266ae37"
BUCKET_DEFAULT = "bailacue-videos"


def r2_client(bucket):
    try:
        import boto3
    except ImportError as error:
        raise RuntimeError("Install web/tools/requirements-free-video.txt first (includes boto3).") from error
    access = os.environ.get("BAILACUE_R2_ACCESS_KEY_ID", "")
    secret = os.environ.get("BAILACUE_R2_SECRET_ACCESS_KEY", "")
    account = os.environ.get("BAILACUE_R2_ACCOUNT_ID", ACCOUNT)
    if not access or not secret:
        raise RuntimeError("Set BAILACUE_R2_ACCESS_KEY_ID and BAILACUE_R2_SECRET_ACCESS_KEY in your local shell.")
    return boto3.client(
        "s3", endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=access, aws_secret_access_key=secret, region_name="auto",
    )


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


def object_key(dance, source_id, quality, filename):
    return f"v1/{dance.lower()}/{source_id}/{quality}/{filename}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--oauth-client", type=Path, required=True, help="Google OAuth Desktop client JSON")
    parser.add_argument("--token", type=Path, default=Path.home() / ".bailacue" / "drive-token.json")
    parser.add_argument("--bucket", default=os.environ.get("BAILACUE_R2_BUCKET", BUCKET_DEFAULT))
    parser.add_argument("--output", type=Path, default=Path("bailacue-r2-manifest.json"))
    parser.add_argument("--upload", action="store_true", help="Perform uploads; without this option the script only inventories Drive copies.")
    parser.add_argument("--configure-cors", action="store_true", help="After uploads, set browser CORS for the BailaCue sites.")
    args = parser.parse_args()

    service = authenticate(args.oauth_client, args.token)
    copies = selected_copies(service)
    total_bytes = sum(int(item["size"]) for row in copies.values() for item in row["renditions"].values())
    print(f"Found {sum(len(row['renditions']) for row in copies.values())} Drive copies for {len(copies)} originals ({total_bytes:,} bytes).")
    if not args.upload:
        print("Dry run only. Add --upload to copy these files to R2.")
        return

    client = r2_client(args.bucket)
    entries = []
    with tempfile.TemporaryDirectory(prefix="bailacue-r2-migration-") as tmp:
        for index, (source_id, row) in enumerate(sorted(copies.items()), 1):
            renditions = []
            for quality, item in sorted(row["renditions"].items(), key=lambda pair: list(QUALITY).index(pair[0])):
                key = object_key(row["dance"], source_id, quality, item["name"])
                expected_size = int(item["size"])
                try:
                    current = client.head_object(Bucket=args.bucket, Key=key)
                    if int(current.get("ContentLength") or 0) != expected_size:
                        raise RuntimeError(f"Existing R2 object has a different size: {key}")
                except client.exceptions.ClientError as error:
                    if error.response.get("ResponseMetadata", {}).get("HTTPStatusCode") != 404:
                        raise
                    local = Path(tmp) / f"{source_id}-{quality}.mp4"
                    download(service, item["id"], local, expected_size)
                    client.upload_file(str(local), args.bucket, key, ExtraArgs={"ContentType": "video/mp4"})
                    verified = client.head_object(Bucket=args.bucket, Key=key)
                    if int(verified.get("ContentLength") or 0) != expected_size:
                        raise RuntimeError(f"R2 did not confirm the uploaded object size: {key}")
                    local.unlink(missing_ok=True)
                renditions.append({"quality": quality, "r2Key": key, "filename": item["name"], "size": expected_size})
            entries.append({"sourceId": f"drive:{source_id}", "dance": row["dance"], "renditions": renditions})
            print(f"{index}/{len(copies)} originals copied or already present.")
    manifest = {"version": 2, "rootFolderId": ROOT, "preset": PRESET, "entries": entries}
    args.output.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Manifest saved to {args.output.resolve()}.")

    if args.configure_cors:
        client.put_bucket_cors(Bucket=args.bucket, CORSConfiguration={"CORSRules": [{
            "AllowedOrigins": [
                "https://bailacue.netlify.app",
                "https://develop--bailacue.netlify.app",
                "http://127.0.0.1:38221",
                "http://localhost:38221",
            ],
            "AllowedMethods": ["GET", "HEAD", "PUT"],
            "AllowedHeaders": ["Content-Type"],
            "ExposeHeaders": ["ETag"],
            "MaxAgeSeconds": 3600,
        }]})
        print("Configured R2 CORS for BailaCue production, development, and local studio origins.")


if __name__ == "__main__":
    main()
