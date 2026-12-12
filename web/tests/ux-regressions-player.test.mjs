import test from 'node:test';
import assert from 'node:assert/strict';
import { StudioPlayer } from '../player.mjs';
import { html, app, playerSource, interfaceStyles, css } from "./ux-helpers.mjs";

test('volume plus minus and slider remain usable on Android with separate speed row', () => {
  assert.match(playerSource, /id="media-volume-down"[^>]*aria-label="Decrease volume"/);
  assert.match(playerSource, /id="media-volume-up"[^>]*aria-label="Increase volume"/);
  assert.match(playerSource, /id="media-volume" aria-label="Adjust volume"/);
  assert.match(playerSource, /this\.setVolume\(Number\(this\.\$\('#media-volume'\)\.value\) - 10\)/);
  assert.match(playerSource, /this\.setVolume\(Number\(this\.\$\('#media-volume'\)\.value\) \+ 10\)/);
  assert.match(playerSource, /Math\.max\(0, Math\.min\(100, Math\.round/);
  assert.match(css, /#player\.browser-wide #media-controls #media-volume \{[\s\S]*?display: block !important/);
  assert.match(css, /grid-template-areas: "volume volume" "speed display"/);
  assert.match(css, /#player\.browser-wide #media-controls \.speed-label \{/);
  assert.match(css, /#player\.browser-wide #media-controls \.volume-control \{/);
});

test('public editing and metadata are both reachable', () => {
  assert.match(html, /<div id="video-details-editor" class="video-metadata-editor">/);
  assert.doesNotMatch(app, /Done editing|edit-video-details/);
  assert.doesNotMatch(html, /id="video-details-editor"[^>]*hidden/);
  assert.match(css, /#player\.browser-wide\[open\]:not\(\.fullscreen-mode\) \{/);
  assert.match(css, /overflow-y: auto !important/);
  assert.match(app, /function mountVideoDetails\(\)/);
});

test('fullscreen UI has bottom-aligned transport and utilities inside the video shell', () => {
  const shell = html.indexOf('id="video-only-shell"');
  const frame = html.indexOf('id="video-frame"');
  const overlay = html.indexOf('id="fullscreen-controls"');
  const bottom = html.indexOf('class="fullscreen-bottom"');
  const transport = html.indexOf('class="fullscreen-transport"');
  const exit = html.indexOf('id="fs-exit"');
  const resize = html.indexOf('id="video-resize"');
  assert.ok(shell > 0 && frame > shell && overlay > frame && bottom > overlay &&
    transport > bottom && exit > transport && exit < resize);
  for (const id of ['fs-back', 'fs-play', 'fs-forward', 'fs-seek', 'fs-time', 'fs-mute', 'fs-volume', 'fs-volume-down', 'fs-volume-up', 'fs-speed', 'fs-mirror', 'fs-exit']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /id="fullscreen-controls"[^>]*hidden/);
  assert.doesNotMatch(html, /fullscreen-tap-zone|fullscreen-center/);
  assert.match(css, /#player #video-only-shell:fullscreen \.fullscreen-transport/);
  assert.match(css, /#player #video-only-shell:fullscreen \.fullscreen-bottom/);
});

test('video-only fullscreen uses BailaCue controls rather than native or Drive controls', () => {
  assert.match(playerSource, /if \(this\.media\) this\.media\.controls = false/);
  assert.doesNotMatch(playerSource, /this\.media\.controls = active/);
  assert.match(playerSource, /playerVars: \{ origin: location\.origin, playsinline: 1, controls: 0/);
  assert.match(playerSource, /frame\.allow = 'autoplay; encrypted-media; picture-in-picture'; frame\.allowFullscreen = false/);
  assert.match(playerSource, /this\.kind === 'native'/);
  assert.match(playerSource, /this\.kind === 'youtube'/);
  assert.match(playerSource, /this\.kind = 'preview'/);
  assert.match(playerSource, /Cross-origin Google Drive preview iframes cannot be controlled/);
  assert.doesNotMatch(playerSource, /webkitEnterFullscreen/);
  assert.match(css, /#player #media-controls #fullscreen-button\[hidden\] \{ display: none !important; \}/);
});

test('fullscreen has independent seek, volume, speed, mirror and exit controls', () => {
  assert.match(playerSource, /this\.fsPlay\.onclick = \(\) => \{ this\.playPause\(\)/);
  assert.match(playerSource, /this\.fsBack\.onclick = \(\) => \{ this\.seek\(this\.current\(\) - 5\)/);
  assert.match(playerSource, /this\.fsForward\.onclick = \(\) => \{ this\.seek\(this\.current\(\) \+ 5\)/);
  assert.match(playerSource, /this\.fsSeek\.oninput = \(\) => \{ this\.seek\(Number\(this\.fsSeek\.value\)/);
  assert.match(playerSource, /this\.fsVolume\.oninput = \(\) => this\.setVolume\(Number\(this\.fsVolume\.value\)\)/);
  assert.match(playerSource, /this\.fsVolumeDown\.onclick = \(\) => this\.setVolume\(Number\(this\.fsVolume\.value\) - 10\)/);
  assert.match(playerSource, /this\.fsVolumeUp\.onclick = \(\) => this\.setVolume\(Number\(this\.fsVolume\.value\) \+ 10\)/);
  assert.match(playerSource, /this\.fsSpeed\.onchange = \(\) => this\.setSpeed\(Number\(this\.fsSpeed\.value\)\)/);
  assert.match(playerSource, /this\.fsMute\.onclick = \(\) => this\.toggleMute\(\)/);
  assert.match(playerSource, /this\.fsMirror\.onclick = \(\) => this\.toggleMirror\(\)/);
  assert.match(playerSource, /this\.fsExit\.onclick = \(\) => this\.fullscreen\(\)/);
  assert.match(playerSource, /this\.fsTime\.textContent = /);
});

test('fullscreen overlay remains visible throughout playback, including while idle', () => {
  assert.doesNotMatch(playerSource, /scheduleFullscreenHide|fullscreenHideTimer|fullscreenTapZone/);
  assert.doesNotMatch(playerSource, /}, 3500\)/);
  assert.match(css, /#player #video-only-shell:fullscreen #fullscreen-controls:not\(\[hidden\]\)/);
  assert.match(css, /#player #video-only-shell:fullscreen \.fullscreen-bottom \{/);
  assert.match(css, /bottom: 0 !important/);
  assert.match(css, /#player #video-only-shell:fullscreen \.fullscreen-transport/);
  const previousDocument = globalThis.document;
  const classes = new Set();
  const shell = { classList: { add: c => classes.add(c), remove: c => classes.delete(c) } };
  const overlay = { hidden: true };
  const instance = {
    videoShell: shell, fullscreenControls: overlay,
    updateFullscreenControls() { this.synced = true; },
  };
  globalThis.document = { fullscreenElement: shell };
  try {
    StudioPlayer.prototype.showFullscreenControls.call(instance);
    assert.equal(overlay.hidden, false);
    assert.ok(classes.has('fullscreen-controls-visible'));
    assert.equal(instance.synced, true);
    StudioPlayer.prototype.hideFullscreenControls.call(instance);
    assert.equal(overlay.hidden, true);
    assert.ok(!classes.has('fullscreen-controls-visible'));
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('fullscreen requests and exits video shell without changing the browser-wide viewer', async () => {
  const previousDocument = globalThis.document;
  const videoShell = {
    requestFullscreen() { globalThis.document.fullscreenElement = this; return Promise.resolve(); },
  };
  const doc = {
    fullscreenElement: null,
    exitFullscreen() { this.fullscreenElement = null; return Promise.resolve(); },
  };
  const notifications = [];
  const instance = {
    videoShell,
    customFullscreenAvailable() { return true; },
    toast: message => notifications.push(message),
    updateFullscreen() {},
  };
  globalThis.document = doc;
  try {
    await StudioPlayer.prototype.fullscreen.call(instance);
    assert.equal(doc.fullscreenElement, videoShell);
    await StudioPlayer.prototype.fullscreen.call(instance);
    assert.equal(doc.fullscreenElement, null);
    assert.deepEqual(notifications, []);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('Drive previews never offer a fake controllable BailaCue fullscreen', async () => {
  const previousDocument = globalThis.document;
  let requested = false;
  const videoShell = { requestFullscreen() { requested = true; return Promise.resolve(); } };
  const warnings = [];
  const instance = {
    videoShell,
    customFullscreenAvailable() { return false; },
    toast: message => warnings.push(message),
    updateFullscreen() {},
  };
  globalThis.document = { fullscreenElement: null };
  try {
    await StudioPlayer.prototype.fullscreen.call(instance);
    assert.equal(requested, false);
    assert.match(warnings[0], /requires a controllable video/);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('blocked native fullscreen reports a useful error without changing video state', async () => {
  const previousDocument = globalThis.document;
  globalThis.document = { fullscreenElement: null };
  const messages = [];
  const instance = {
    videoShell: { requestFullscreen() { return Promise.reject(new Error('blocked')); } },
    customFullscreenAvailable() { return true; },
    toast: message => messages.push(message),
    updateFullscreen() {},
  };
  try {
    await StudioPlayer.prototype.fullscreen.call(instance);
    assert.equal(globalThis.document.fullscreenElement, null);
    assert.match(messages[0], /Custom video fullscreen was blocked/);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('fullscreen exit is bottom-aligned and video stays uncropped', () => {
  assert.match(css, /#player #video-only-shell:fullscreen \{/);
  assert.match(css, /#player #video-only-shell:fullscreen #video-frame,/);
  assert.match(css, /object-fit: contain/);
  assert.match(css, /#player #video-only-shell:fullscreen \.fullscreen-bottom \{/);
  assert.match(css, /bottom: 0 !important/);
  assert.match(css, /#player #video-only-shell:fullscreen \.fs-settings \{/);
  assert.match(css, /#player #video-only-shell:fullscreen \.fs-settings \.fs-exit/);
  assert.match(playerSource, /document\.addEventListener\('fullscreenchange', \(\) => this\.updateFullscreen\(\)\)/);
  assert.match(playerSource, /await document\.exitFullscreen\(\)/);
});

test('fullscreen explicitly disables native video controls and hides button for iframe previews', () => {
  const previousDocument = globalThis.document;
  const shell = {};
  const button = {
    hidden: false,
    title: '',
    attributes: {},
    setAttribute(key, value) { this.attributes[key] = value; },
  };
  const media = { controls: true };
  const flags = { shown: 0, hidden: 0 };
  const instance = {
    videoShell: shell,
    media,
    kind: 'native',
    controls: { classList: { contains: () => false } },
    fullscreenButton: button,
    customFullscreenAvailable: StudioPlayer.prototype.customFullscreenAvailable,
    showFullscreenControls() { flags.shown++; },
    hideFullscreenControls() { flags.hidden++; },
    fsKeyboardActive: false,
  };
  globalThis.document = { fullscreenElement: shell };
  try {
    StudioPlayer.prototype.updateFullscreen.call(instance);
    assert.equal(media.controls, false);
    assert.equal(button.hidden, true);
    assert.equal(button.attributes['aria-label'], 'Exit video fullscreen');
    assert.equal(flags.shown, 1);
    globalThis.document.fullscreenElement = null;
    instance.kind = 'preview';
    instance.media = null;
    StudioPlayer.prototype.updateFullscreen.call(instance);
    assert.equal(button.hidden, true);
    assert.equal(button.attributes['aria-label'], 'Fullscreen video');
    assert.equal(flags.hidden, 1);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('interface styles load as one ordered set of parts', () => {
  const links = [...html.matchAll(/<link rel="stylesheet" href="\/(interface-[a-z-]+\.css)">/g)].map(match => match[1]);
  assert.deepEqual(links, interfaceStyles);
  assert.doesNotMatch(html, /href="\/interface\.css"/);
});
