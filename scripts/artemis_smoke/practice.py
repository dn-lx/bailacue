"""Daily Picks, practice and storage."""

import asyncio
import json
import os
import re
import sqlite3
import subprocess

from .device import OUT


async def check_daily_picks_and_practice(phone):
    """Daily Picks and the practice timer."""
    controller, report, observe, label, launch, locate, field, top = phone.controller, phone.report, phone.observe, phone.label, phone.launch, phone.locate, phone.field, phone.top
    # New daily-mix acceptance uses real imports and star controls, with no
    # injected library state or live cloud credentials.
    await controller.go_back()
    await asyncio.sleep(1)
    for title, style, stars in (("ARTEMIS Salsa pick","Salsa",5),("ARTEMIS Bachata pick","Bachata",4)):
        await locate("Add video",attempts=5)
        await locate("Choose a video",scrolls=12)
        for _ in range(15):
            elements = await observe("daily-file-picker")
            if any("BailaCue-ARTEMIS" in label(e) for e in elements): break
            await asyncio.sleep(1)
        await locate("BailaCue-ARTEMIS",attempts=8)
        await field("Video title",title)
        await locate(style,scrolls=5,exact=True)
        await locate(f"{stars} ★",scrolls=5,exact=True)
        await locate("Add to my library",scrolls=12)
        for _ in range(20):
            elements = await observe("daily-imported")
            if any("Video position" in label(e) for e in elements): break
            await asyncio.sleep(1)
        else: raise AssertionError("Rated native video did not open")
        await controller.go_back()
        await asyncio.sleep(1)
    await locate("Today",attempts=5)
    await locate("Update today’s picks",scrolls=6)
    async def see(text, name):
        for _ in range(12):
            elements = await observe(name)
            for element in elements:
                b = element.get("parsed_bounds", {})
                if text in label(element) and b.get("bottom", 0) > b.get("top", 0) >= 0 and b["bottom"] <= controller.ctx.device.device_height:
                    return
            screen = await controller.get_screen_data()
            await controller.swipe_coords(screen.width-24,int(screen.height*.78),screen.width-24,int(screen.height*.28),400)
            await asyncio.sleep(0.8)
        raise AssertionError(f"Native Daily Picks did not show {text}")
    await see("Play ARTEMIS Bachata pick","daily-bachata")
    await see("Play ARTEMIS Salsa pick","daily-salsa")
    report["checks"].append({"check":"Native rated imports produce one Bachata and one Salsa Daily Pick", "result":"passed"})

    await locate("Practice",attempts=5,exact=True)
    await locate("Start practice",scrolls=12,exact=True)
    await asyncio.sleep(3)
    # The setup was below the fold; bring timer and playback into view.
    await top()
    await locate("Pause practice",scrolls=2,exact=True)
    elements=await observe("practice-paused")
    def active_seconds(elements):
        for e in elements:
            match=re.search(r"(\d+) active seconds",label(e))
            if match:return int(match.group(1))
        raise AssertionError("Practice active-time counter is missing")
    first=active_seconds(elements)
    if first<1: raise AssertionError("Native Practice did not accrue playing time")
    await asyncio.sleep(2)
    if active_seconds(await observe("practice-pause-retained"))!=first: raise AssertionError("Paused Practice counted time")
    await locate("Resume practice",exact=True)
    await asyncio.sleep(1)
    await controller.driver.execute_shell("input keyevent 3")
    await asyncio.sleep(2)
    await launch();await asyncio.sleep(1)
    elements=await observe("practice-background-resume")
    if not any("Resume practice" in label(e) for e in elements): raise AssertionError("Returning from background unexpectedly resumed Practice")
    await locate("Finish & save",exact=True)
    report["checks"].append({"check":"Native continuous Practice counts playback, excludes pause and returns from background paused", "result":"passed", "active_seconds_before_pause":first})


async def check_sqlite(phone):
    """Global label removal and what SQLite kept after a restart."""
    controller, report, observe, label, launch, locate, top = phone.controller, phone.report, phone.observe, phone.label, phone.launch, phone.locate, phone.top
    # New local-first acceptance: remove a reusable label everywhere through
    # the app, restart, and inspect the actual native SQLite persistence.
    await locate("Settings", attempts=5, exact=True)
    await top()
    await locate("Manage labels", scrolls=18, exact=True)
    await locate("Remove label ARTEMIS Artist", scrolls=8, exact=True)
    await locate("Confirm removal", scrolls=3, exact=True)
    elements = await observe("global-label-removed")
    if not any("Labels saved" in label(e) for e in elements):
        raise AssertionError("Global label removal was not saved")
    await controller.driver.execute_shell("am force-stop app.bailacue.mobile")
    database_dir = "/data/user/0/app.bailacue.mobile/files/SQLite/"
    for suffix in ("", "-wal", "-shm"):
        path = database_dir + "bailacue-library.db" + suffix
        subprocess.run(["adb", "-s", os.environ.get("ARTEMIS_DEVICE_ID", "emulator-5554"), "pull", path, str(OUT / ("native-library.db" + suffix))], capture_output=True, check=not suffix)
    with sqlite3.connect(OUT / "native-library.db") as database:
        rows = database.execute("SELECT body FROM library_records WHERE kind='videos'").fetchall()
        saved_videos = [json.loads(row[0]) for row in rows]
        if len(saved_videos) < 3:
            raise AssertionError("Native SQLite did not retain the imported videos")
        if any("artemis artist" in [s.lower() for s in video["labels"]] for video in saved_videos):
            raise AssertionError("Global label removal was not persisted in SQLite")
        if not any(video["segments"] for video in saved_videos):
            raise AssertionError("Native SQLite lost the saved practice section")
        if database.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise AssertionError("Native SQLite integrity check failed")
    report["checks"].append({"check":"Native SQLite persists imports, sections and global label removal with database integrity", "result":"passed", "saved_videos":len(saved_videos)})
    await launch()
    await asyncio.sleep(2)
    await observe("sqlite-restart")
