"""Start-up and navigation."""

import asyncio


async def check_startup(phone):
    """Launches the app and moves through the tabs."""
    report, observe, label, tap, launch = phone.report, phone.observe, phone.label, phone.tap, phone.launch
    for attempt in range(12):
        elements = await observe("launch")
        # A fresh emulator can show a launcher ANR over the newly opened app.
        # Dismiss only that unrelated system dialog; never hide a BailaCue ANR.
        if any("Pixel Launcher isn't responding" in label(e) for e in elements):
            await tap("Close app")
            await asyncio.sleep(3)
            await launch()
            continue
        if any("BailaCue isn't responding" in label(e) for e in elements):
            raise AssertionError("BailaCue native application is not responding")
        if any("BailaCue keeps stopping" in label(e) or "BailaCue has stopped" in label(e) for e in elements):
            raise AssertionError("BailaCue crashed during native startup; see device-logcat.txt")
        if any("Find your rhythm" in label(e) for e in elements):
            break
        await asyncio.sleep(3)
    else:
        raise AssertionError("BailaCue home did not become visible")
    report["checks"].append({"check":"Native APK launch and branded home", "result":"passed"})
    await tap("Settings")
    await asyncio.sleep(2)
    elements = await observe("settings")
    if not any("Make it your own" in label(e) for e in elements):
        raise AssertionError("Settings page did not open")
    report["checks"].append({"check":"Native tab navigation to Settings", "result":"passed"})
    await tap("Library")
    await asyncio.sleep(2)
    elements = await observe("library")
    if not any("Your dance library" in label(e) for e in elements):
        raise AssertionError("Library page did not open")
    report["checks"].append({"check":"Native tab navigation to Library", "result":"passed"})
