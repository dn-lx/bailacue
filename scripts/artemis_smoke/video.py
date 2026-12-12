"""Importing a video and using the player."""

import asyncio
import os
import re
import subprocess

from .device import OUT


async def import_video(phone, fixture):
    """Imports the test video through the system file picker."""
    report, observe, label, locate, field = phone.report, phone.observe, phone.label, phone.locate, phone.field
    await locate("Add video")
    await locate("Choose a video")
    # Wait for the external picker rather than inspecting the previous app
    # screen while its activity transition is still running.
    for _ in range(15):
        elements = await observe("file-picker")
        if any("BailaCue-ARTEMIS" in label(e) for e in elements):
            break
        await asyncio.sleep(1)
    else:
        await locate("Show roots",attempts=3)
        await locate("Videos",attempts=3)
        elements = await observe("video-folders")
        if not any("BailaCue-ARTEMIS" in label(e) for e in elements):
            await locate("Download",attempts=5)
    await locate("BailaCue-ARTEMIS",attempts=8)
    await locate("Play preview",scrolls=5)
    elements = await observe("import-preview-playing")
    if not any("Pause preview" in label(e) for e in elements): raise AssertionError("Import preview did not play")
    await locate("Pause preview",scrolls=2)
    report["checks"].append({"check":"Native import preview plays before classification and destination selection", "result":"passed"})
    await field("Video title","ARTEMIS practice")
    await locate("Choose labels",scrolls=3)
    await field("Search labels","ARTEMIS Artist")
    await locate("Create “ARTEMIS Artist”",scrolls=3)
    elements = await observe("label-created")
    if not any("Remove label ARTEMIS Artist" in label(e) for e in elements):
        raise AssertionError("Created artist label was not selected")
    await locate("Done choosing labels",scrolls=2)
    # Keep this earlier practice import below the later explicitly rated Daily Picks.
    await locate("1 ★",scrolls=3)
    await locate("Add to my library",scrolls=10)
    for _ in range(20):
        elements = await observe("imported-video")
        if any("Video position" in label(e) for e in elements): break
        await asyncio.sleep(1)
    else: raise AssertionError("Imported native video did not open")


async def check_player(phone):
    """Resize, mirror and trim handles on the real native player."""
    controller, report, observe, label, locate, top = phone.controller, phone.report, phone.observe, phone.label, phone.locate, phone.top
    # Exercise the actual native resize grip and shared-line trim handles.
    async def control(text, name):
        elements = await observe(name)
        matches = [e for e in elements if text.lower() in label(e).lower() and e.get("parsed_bounds")]
        for element in matches:
            b = element["parsed_bounds"]
            if b["bottom"] > b["top"] >= 0 and b["bottom"] <= controller.ctx.device.device_height:
                return element, b
        raise AssertionError(f"Native control {text} is not visible")
    grip, b = await control("Resize video area", "player-original-size")
    original_height = re.search(r"(\d+) pixels tall", label(grip))
    if not original_height: raise AssertionError("Video grip did not expose its height")
    original_height = int(original_height.group(1))
    x,y = (b["left"]+b["right"])//2,(b["top"]+b["bottom"])//2
    await controller.swipe_coords(x,y,x,y+60,600)
    await asyncio.sleep(1)
    grip, b = await control("Resize video area", "player-resized")
    height = re.search(r"(\d+) pixels tall", label(grip))
    if not height or int(height.group(1)) <= original_height: raise AssertionError("Dragging the native video grip did not increase its height")
    report["checks"].append({"check":"Native player drag resizing and accessible height", "result":"passed", "dragged_height":int(height.group(1))})
    x,y=(b["left"]+b["right"])//2,(b["top"]+b["bottom"])//2
    await controller.swipe_coords(x,y,x,y-60,600)
    await locate("Play",scrolls=3,exact=True)
    await asyncio.sleep(1)
    await locate("Pause",scrolls=2,exact=True)
    await top()
    grip, b=await control("Resize video area","mirror-normal")
    from PIL import Image, ImageChops, ImageStat
    normal=Image.open(OUT/"mirror-normal.png").convert("RGB")
    density=float(subprocess.run(["adb","-s",os.environ.get("ARTEMIS_DEVICE_ID","emulator-5554"),"shell","wm","density"],check=True,capture_output=True,text=True).stdout.strip().split()[-1])/160
    h=round(original_height*density)
    box=(12,max(0,b["top"]-h)+12,normal.width-12,b["top"]-12)
    normal=normal.crop(box)
    await locate("Mirror",scrolls=3,exact=True)
    await top();await observe("mirror-reversed")
    mirrored=Image.open(OUT/"mirror-reversed.png").convert("RGB").crop(box)
    reverse=mirrored.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    error=lambda a,b:sum(ImageStat.Stat(ImageChops.difference(a,b)).mean)/3
    same_error=error(normal,mirrored);mirror_error=error(normal,reverse)
    if same_error<15 or mirror_error>same_error*.5: raise AssertionError(f"Mirror did not reverse native video pixels: normal={same_error:.2f}, reversed={mirror_error:.2f}")
    await locate("Mirror",scrolls=3,exact=True)
    await top();await observe("mirror-restored")
    restored=Image.open(OUT/"mirror-restored.png").convert("RGB").crop(box)
    if error(normal,restored)>10: raise AssertionError("Mirror did not restore the original native frame")
    report["checks"].append({"check":"Native TextureView Mirror reverses asymmetric rendered pixels and restores original", "result":"passed", "unmirrored_error":same_error,"mirrored_error":mirror_error})
    await locate("Trim on timeline",scrolls=3)
    for edge, movement in (("start",90),("end",-90)):
        handle, b = await control(f"Trim {edge}", f"trim-{edge}-before")
        x,y = (b["left"]+b["right"])//2,(b["top"]+b["bottom"])//2
        await controller.swipe_coords(x,y,x+movement,y,600)
        await asyncio.sleep(1)
        handle, _ = await control(f"Trim {edge}", f"trim-{edge}-after")
        value = re.search(r"(\d+\.\d+) seconds", label(handle))
        if not value: raise AssertionError(f"Trim {edge} does not expose its selected time")
        seconds = float(value.group(1))
        if edge == "start" and seconds <= 0.25: raise AssertionError("Native start trim handle did not move")
        if edge == "end" and seconds >= 5.9: raise AssertionError("Native end trim handle did not move")
    report["checks"].append({"check":"Native start and end trim handles dragged on playback timeline", "result":"passed"})
    await locate("Done trimming",scrolls=2)
    await locate("Extra options",scrolls=7)
    # Playback details precede the expanded editing tools.
    report["checks"].append({"check":"Native document import and video detail", "result":"passed"})
