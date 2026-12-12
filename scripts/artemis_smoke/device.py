"""The test phone: screenshots, taps, scrolling and typing through ARTEMIS."""

import asyncio
import base64
import json
import os
import re
import subprocess
from pathlib import Path

from artemis.clients.screen_client_factory import hierarchy_backend_summary

OUT = Path(os.environ.get("BAILACUE_ARTEMIS_OUT", "/workspace/BailaCue/artifacts/artemis"))


class Phone:
    def __init__(self, controller, report):
        self.controller = controller
        self.report = report

    async def observe(self, name):
        screen = await asyncio.wait_for(self.controller.get_screen_data(), timeout=45)
        self.report["observation_backend"] = hierarchy_backend_summary(self.controller.ctx.ui_adb_client)
        (OUT / f"{name}.png").write_bytes(base64.b64decode(screen.base64))
        (OUT / f"{name}.json").write_text(json.dumps(screen.elements, indent=2))
        return screen.elements

    def label(self, element):
        return " ".join(str(element.get(k, "")) for k in ["text", "content-desc", "contentDescription", "label"])

    async def tap(self, text, exact=False):
        elements = await self.observe("before-tap")
        # DocumentsUI exposes a separate accessible "Preview the file ..."
        # button. Selecting it opens a player instead of returning the file.
        def matches_text(element):
            if exact:
                return "EditText" not in element.get("class", "") and any(str(element.get(k, "")).strip().lower() == text.lower() for k in ["text", "content-desc", "contentDescription", "label"])
            return text.lower() in self.label(element).lower()
        matches = [e for e in elements if matches_text(e)
                   and not self.label(e).strip().lower().startswith("preview the file")]
        for element in sorted(matches, key=lambda e: (not (e.get("focusable") in (True,"true") or e.get("clickable") in (True,"true")),len(self.label(e)))):
            bounds = re.fullmatch(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", str(element.get("bounds", "")))
            if not bounds:
                continue
            x1,y1,x2,y2 = map(int,bounds.groups())
            if x2>x1 and y2>y1 and y1>=0 and y2<=self.controller.ctx.device.device_height:
                result = await asyncio.wait_for(self.controller.tap_at((x1+x2)//2,(y1+y2)//2),timeout=30)
                if getattr(result,"error",None):
                    raise AssertionError(result.error)
                await asyncio.sleep(0.8)
                return
        raise AssertionError(f"ARTEMIS could not locate {text!r}")

    async def launch(self):
        # ARTEMIS's monkey wrapper can return success while a launcher dialog
        # consumes its event. Use its shell driver to start the exact activity.
        result = await self.controller.driver.execute_shell("am start -W -n app.bailacue.mobile/.MainActivity", timeout_seconds=45)
        (OUT / "activity-start.txt").write_text(result)
        if "Error:" in result or "Exception" in result:
            raise AssertionError(f"Native activity launch failed: {result}")

    # Navigate through the outer page margin so the native preview seek bar
    # cannot consume a scroll gesture. Resize/trim gestures still target controls.
    async def locate(self, text, scrolls=0, attempts=12, exact=False):
        for attempt in range(attempts):
            elements = await self.observe("video-step")
            if any(text.lower() in self.label(e).lower() for e in elements):
                try:
                    await self.tap(text, exact=exact)
                    return
                except AssertionError:
                    pass
            if attempt < scrolls:
                screen = await self.controller.get_screen_data()
                await self.controller.swipe_coords(screen.width-24,int(screen.height*.78),screen.width-24,int(screen.height*.28),400)
            await asyncio.sleep(1)
        raise AssertionError(f"Native journey could not locate {text}")

    async def field(self, text,value):
        await self.locate(text,scrolls=6)
        # Use ARTEMIS's focused-input accessibility API, avoiding the
        # driver's unsupported --meta keyboard-clear sequence on API35.
        client = self.controller.ctx.ui_adb_client
        if not await asyncio.to_thread(client.clear_text):
            raise AssertionError(f"ARTEMIS could not clear {text}")
        await asyncio.to_thread(client.send_text, value)
        # The helper can insert text without opening the IME. Back in that
        # state pops the app route instead of dismissing a keyboard.
        await asyncio.sleep(0.5)
        ime = subprocess.run(["adb", "-s", os.environ.get("ARTEMIS_DEVICE_ID", "emulator-5554"), "shell", "dumpsys", "input_method"], check=True, capture_output=True, text=True, timeout=20).stdout
        if re.search(r"(?:mInputShown|mIsInputViewShown|isInputViewShown)=true", ime):
            await self.controller.go_back()
        # The IME can cover the focused field; inspect after it closes.
        for attempt in range(5):
            elements = await self.observe("field-value")
            fields = [e for e in elements if "EditText" in e.get("class", "") and text.lower() in self.label(e).lower()]
            if fields:
                if not any(e.get("text") == value for e in fields):
                    raise AssertionError(f"Native text entry did not replace {text} with {value}")
                return
            screen = await self.controller.get_screen_data()
            await self.controller.swipe_coords(screen.width-24,int(screen.height*.78),screen.width-24,int(screen.height*.48),350)
        raise AssertionError(f"Could not verify the entered value for {text}")

    async def top(self):
        for _ in range(5):
            screen=await self.controller.get_screen_data()
            await self.controller.swipe_coords(screen.width-24,int(screen.height*.28),screen.width-24,int(screen.height*.75),200)
