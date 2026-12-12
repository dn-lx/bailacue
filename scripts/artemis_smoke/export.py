"""Sections, export and labels."""

import asyncio
import hashlib
import os
import subprocess

from .device import OUT


async def check_export(phone, fixture):
    """Practice section, loop, new-file export, Photos and artist labels."""
    controller, report, observe, label, tap, launch, locate, field, top = phone.controller, phone.report, phone.observe, phone.label, phone.tap, phone.launch, phone.locate, phone.field, phone.top
    def adb(*args):
        return subprocess.run(["adb","-s",os.environ.get("ARTEMIS_DEVICE_ID","emulator-5554"),*args],check=True,capture_output=True,text=True,timeout=30).stdout.strip()
    original = adb("shell","ls","/data/user/0/app.bailacue.mobile/files/bailacue-library/*.mp4").splitlines()[0]
    adb("pull",original,str(OUT/"original-before.mp4"))
    before = hashlib.sha256((OUT/"original-before.mp4").read_bytes()).hexdigest()
    if before != hashlib.sha256(fixture.read_bytes()).hexdigest(): raise AssertionError("Imported copy differs from fixture")
    await field("Start (m:ss or seconds)","1")
    await field("End (m:ss or seconds)","4")
    await field("Section name","ARTEMIS loop")
    await locate("Save practice section",scrolls=3)
    await locate("Loop section",scrolls=3)
    elements = await observe("loop-enabled")
    if not any("Loop on" in label(e) for e in elements): raise AssertionError("Loop did not enable")
    report["checks"].append({"check":"Native named section and loop control", "result":"passed"})
    # Card interactions can leave the export action clipped at the bottom.
    # Bring it clear of Android's gesture edge before tapping; a clipped
    # bottom-edge hit can launch Recents instead of completing this journey.
    screen = await controller.get_screen_data()
    await controller.swipe_coords(screen.width-24,int(screen.height*.78),screen.width-24,int(screen.height*.48),350)
    await asyncio.sleep(0.8)
    await locate("Export new trimmed video",scrolls=3)
    for _ in range(90):
        elements = await observe("export")
        if any("NEW CLIP READY" in label(e) for e in elements): break
        await asyncio.sleep(1)
    else: raise AssertionError("Native export did not complete")
    clip = adb("shell","ls","/data/user/0/app.bailacue.mobile/files/bailacue-exports/*.mp4").splitlines()[0]
    if original == clip: raise AssertionError("Export overwrote original path")
    adb("pull",clip,str(OUT/"exported-clip.mp4"))
    adb("pull",original,str(OUT/"original-after.mp4"))
    after = hashlib.sha256((OUT/"original-after.mp4").read_bytes()).hexdigest()
    if after != before: raise AssertionError("Original changed during export")
    duration = float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",str(OUT/"exported-clip.mp4")],check=True,capture_output=True,text=True).stdout.strip())
    if abs(duration-3)>0.25: raise AssertionError(f"Unexpected trim duration {duration}")
    report["checks"].append({"check":"Native Media3 new-file export, original checksum preserved", "result":"passed", "duration":duration, "original_sha256":before})
    await observe("new-clip-ready")
    await locate("Save new clip to Photos",scrolls=3)
    saved = False
    for _ in range(25):
        elements = await observe("photos-save")
        if any("Your new clip was saved to Photos" in label(e) for e in elements):
            saved = True
            break
        for choice in ("Allow all", "Allow"):
            candidates = [e for e in elements if label(e).strip().lower() == choice.lower()]
            if candidates:
                await tap(choice)
                break
        await asyncio.sleep(1)
    if not saved: raise AssertionError("Native Photos save was not confirmed")
    report["checks"].append({"check":"Explicit native Save new clip to Photos", "result":"passed"})
    # The confirmation is a native Alert, which must close before the
    # remaining label controls below the player become accessible.
    await locate("OK",attempts=3)
    # Return above editing tools to the primary details card.
    for _ in range(8):
        screen=await controller.get_screen_data()
        await controller.swipe_coords(screen.width-24,int(screen.height*.30),screen.width-24,int(screen.height*.80),250)
    await locate("Remove label ARTEMIS Artist",scrolls=6)
    await observe("label-removed")
    # Removing a chip can adjust the nested scroll offset. Start from a known
    # position because Details now precedes all expanded editing tools.
    await top()
    await locate("Choose labels",scrolls=6)
    await field("Search labels","artemis artist")
    elements = await observe("label-existing")
    if any("Create “artemis artist”" in label(e) for e in elements):
        raise AssertionError("Existing artist label incorrectly offered as new")
    await locate("Select ARTEMIS Artist",scrolls=3)
    await locate("Done choosing labels",scrolls=2)
    await locate("Save details",scrolls=3)
    report["checks"].append({"check":"Native artist label creation, saved reuse and case-insensitive selection", "result":"passed"})
