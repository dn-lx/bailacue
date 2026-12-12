"""Run deterministic UI assertions through Google's ARTEMIS device controller.

Run from an installed google/artemis checkout's Python environment:
  python /path/to/BailaCue/scripts/artemis-smoke.py
This uses ARTEMIS observation/actions directly, not an autonomous Gemini agent.
Only an isolated synthetic test device should be attached.
"""
import asyncio
import hashlib
import json
import os
import subprocess
from pathlib import Path

from artemis.mcp.adb_server import _get_controller

from artemis_smoke.device import OUT, Phone
from artemis_smoke.export import check_export
from artemis_smoke.practice import check_daily_picks_and_practice, check_sqlite
from artemis_smoke.startup import check_startup
from artemis_smoke.video import check_player, import_video
from artemis_smoke.youtube import check_live_youtube

OUT.mkdir(parents=True, exist_ok=True)
report = {"framework": "google/artemis", "mode": "controller-driven assertions; no autonomous model invocation", "checks": [], "status": "running"}
apk_files = list(Path("artifacts").glob("*.apk"))
if len(apk_files) == 1:
    report["apk_file"] = apk_files[0].name
    report["apk_sha256"] = hashlib.sha256(apk_files[0].read_bytes()).hexdigest()


async def main():
    controller = _get_controller(device_serial=os.environ.get("ARTEMIS_DEVICE_ID", "emulator-5554"))
    phone = Phone(controller, report)
    await controller.driver.execute_shell("logcat -c")
    await phone.launch()
    await check_startup(phone)
    if os.environ.get("BAILACUE_ARTEMIS_VIDEO") == "1":
        fixture = Path(os.environ["BAILACUE_ARTEMIS_FIXTURE"])
        await import_video(phone, fixture)
        await check_player(phone)
        await check_export(phone, fixture)
        await check_daily_picks_and_practice(phone)
        await check_sqlite(phone)
        if os.environ.get("BAILACUE_ARTEMIS_YOUTUBE_LIVE") == "1":
            await check_live_youtube(phone)

    report["status"] = "passed"


try:
    asyncio.run(main())
except Exception as error:
    report["status"] = "blocked-or-failed"
    report["error"] = str(error)
finally:
    try:
        diagnostic = subprocess.run(["adb", "-s", os.environ.get("ARTEMIS_DEVICE_ID", "emulator-5554"), "logcat", "-d", "-b", "main", "-b", "system", "-b", "crash"], capture_output=True, text=True, timeout=20)
        (OUT / "device-logcat.txt").write_text(diagnostic.stdout)
    except Exception:
        pass
    (OUT / "report.json").write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
if report["status"] != "passed":
    raise SystemExit(1)
