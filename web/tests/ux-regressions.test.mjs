import test from 'node:test';
import assert from 'node:assert/strict';
import { StudioPlayer } from '../player.mjs';
import { html, app, playerSource, css, studioUi, netlifyConfig } from "./ux-helpers.mjs";

test('public header has no sign-in button and /admin redirect exists', () => {
  assert.doesNotMatch(html, /id="admin-login"/);
  assert.match(html, /id="admin-logout"/);
  assert.doesNotMatch(html, /Admin sign in/i);
  assert.doesNotMatch(html, /id="admin-logout"[^>]*data-admin-only/);
  assert.match(html, /id="toggle-password"[^>]*aria-controls="admin-password"[^>]*aria-pressed="false"/);
  assert.match(html, /id="admin-dialog"[^>]*aria-describedby="admin-access-note"/);
  assert.match(html, /id="admin-title">Sign in to BailaCue/);
  assert.match(netlifyConfig, /from = "\/admin"/);
  assert.match(netlifyConfig, /to = "\/#admin"/);
  assert.match(netlifyConfig, /status = 302/);
  assert.match(app, /history\.replaceState\(null, '', '#library'\)/);
  assert.match(app, /if \(!admin\.isSignedIn\) openAdminSignIn\(\)/);
  assert.match(app, /password\.type = show \? 'text' : 'password'/);
  assert.match(app, /password\.focus\(\{ preventScroll: true \}\)/);
  assert.match(app, /await admin\.signIn/);
  assert.match(app, /await admin\.signOut/);
});

test('Settings is keyboard reachable on mobile and production never shows a develop tag', () => {
  assert.match(html, /id="mobile-settings"[^>]*aria-label="Open settings"/);
  assert.match(css, /\.header-actions \.mobile-settings \{ display: inline-flex/);
  assert.match(app, /\['settings-nav', 'mobile-settings'\]/);
  assert.match(app, /aria-current', activeView === 'settings'/);
  assert.match(html, /class="develop-badge" hidden/);
  assert.match(app, /location\.hostname\.startsWith\('develop--'\)/);
  assert.match(css, /\.mobile-brand \{ display: flex; font-size: 19px/);
  assert.match(css, /\.header-actions #add-youtube, \.header-actions a\[href="#upload"\] \{ display: none/);
});

test('BailaCue wordmark is visible in the mobile header without crowding actions', () => {
  assert.ok(html.includes('class="mobile-brand" href="#library" aria-label="BailaCue — go to dance library"><img class="brand-mark"'));
  assert.ok(html.includes('src="/assets/bailacue-logo-64.png?v=9"'));
  assert.match(css, /@media \(max-width: 720px\) \{[\s\S]*?\.topbar > \.mobile-brand \{[\s\S]*?display: inline-flex !important;/);
  assert.match(css, /\.topbar > \.mobile-brand \{[\s\S]*?min-width: 0;/);
  assert.match(css, /\.header-actions \{ flex: 0 0 auto; \}/);
  assert.match(css, /@media \(max-width: 380px\) \{/);
});

test('bulk Add all to mix action follows the full filtered result set and adapts to mobile', () => {
  assert.ok(app.includes('id="add-all-filtered" data-action="queue-all-filtered"'));
  assert.ok(app.includes('Add all to mix'));
  assert.ok(app.includes('const pending = matches.filter(video => !state.queue.includes(video.id)).length;'));
  assert.ok(app.includes("if (action === 'queue-all-filtered' && activeView === 'library')"));
  assert.ok(app.includes('appendFilteredToMix(state.queue, matches)'));
  assert.ok(app.includes('state.queue = result.queue'));
  assert.ok(app.includes('updateMixCounter();'));
  assert.ok(app.includes('renderResults();'));
  assert.ok(css.includes('.library-feedback .add-filtered-to-mix'));
  assert.ok(css.includes('.library-feedback .add-filtered-to-mix:disabled'));
  assert.ok(css.includes('.library-feedback #result-count { flex: 1 1 100%; }'));
});

test('browser video mix actions and accessible result counts remain consistent', () => {
  assert.match(app, /aria-live="polite" aria-atomic="true"/);
  assert.match(app, /Showing \$\{\(currentPage - 1\) \* (?:displayedPageSize|pageSize) \+ 1\}/);
  assert.match(app, /In mix' : 'Add to mix'/);
  assert.doesNotMatch(app, /practice queue/i);
  assert.match(html, /id="nav-mix-count" class="mix-count" hidden/);
  assert.match(app, /mixCounter.hidden = mixSize === 0/);
  assert.match(app, /mixCounter.setAttribute\('aria-label'/);
  assert.match(app, /onEnded: video =>/);
  assert.match(app, /openPlayer\(following, playbackQueue, null, '', true\)/);
  assert.match(app, /if \(action === 'start-queue'\)/);
});

test('automatic next-video playback is attempted once with a useful blocked-autoplay fallback', async () => {
  let playCount = 0;
  const notices = [];
  const instance = {
    frame: { setAttribute(name, value) { assert.equal(name, 'aria-busy'); assert.equal(value, 'false'); } },
    setAvailable(available) { assert.equal(available, true); },
    dismissLoading() {},
    status(message) { notices.push(message); },
    autoStartPending: true,
  };
  const media = { play() { playCount++; return Promise.resolve(); } };
  StudioPlayer.prototype.readyToPlay.call(instance, media, '');
  StudioPlayer.prototype.readyToPlay.call(instance, media, '');
  assert.equal(playCount, 1);
  assert.equal(instance.autoStartPending, false);
  instance.autoStartPending = true;
  const rejected = { play() { return Promise.reject(new Error('autoplay denied')); } };
  StudioPlayer.prototype.readyToPlay.call(instance, rejected, '');
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(notices.some(message => /Tap Play to continue the mix/.test(message)));
});

test('mix queue supports touch and keyboard-friendly ordered editing', () => {
  assert.match(app, /data-action="mix-move-up"/);
  assert.match(app, /data-action="mix-move-down"/);
  assert.match(app, /aria-label="Move \$\{esc\(displayTitle\(v, state\.meta, state\.labels\)\)\} earlier"/);
  assert.match(app, /Moved video to position/);
  assert.match(app, /\.focus\(\{ preventScroll: true \}\)/);
  assert.match(css, /\.queue-actions \.icon-button/);
  assert.match(css, /@media \(max-width: 620px\)/);
});

test('recent video list is clearly browser-local and user can clear it', () => {
  assert.match(app, /recentOpenings\(state\.history, videos\(\), 4\)/);
  assert.match(app, /Your last opened videos, saved only in this browser/);
  assert.match(app, /data-action="clear-recent"/);
  assert.match(app, /state\.history = recordRecent\(state\.history, v\.id\)/);
  assert.match(app, /if \(v\.provider !== 'local'\)/);
  assert.match(app, /state\.history = \[\]; save\(\); renderToday\(\)/);
});

test('public footer has branding but no create-your-own BailaCue promotion', () => {
  assert.match(html, /<footer><span>BailaCue<b>·<\/b>Dance together\.<\/span><\/footer>/);
  assert.doesNotMatch(html, /Create your own BailaCue/i);
  assert.doesNotMatch(html, /wa\.me\/491796932923/);
});

test('mix builder offers adjustable count with three visible dance choices and no timer', () => {
  assert.match(app, /id="mix-count" type="number" min="1" max="/);
  assert.match(app, /value="\$\{requested\}"/);
  assert.match(app, /state\.mixSize = requested/);
  assert.match(app, /clampMixCount\(requested, pool\.length\)/);
  for (const dance of ['Salsa', 'Bachata', 'Both']) {
    assert.match(app, new RegExp('data-action="mix" data-dance="' + dance + '"'));
  }
  assert.doesNotMatch(app, /timer-panel|timerText|sessionSeconds|sessionStarted|action === 'timer'/);
});

test('mix play button has explicit text contrast in both themes and responsive touch actions', () => {
  assert.match(app, /class="button subtle mix-play-button" data-action="start-queue"/);
  assert.match(css, /\.practice-start \.mix-play-button \{[^}]*color: var\(--text\)/);
  assert.match(css, /\.mix-options \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 650px\)/);
  assert.match(css, /\.practice-start \.mix-options \.button \{[^}]*min-height: 52px/);
});

test('browser tab displays the approved dancers mark, not the old B/play favicon', () => {
  assert.ok(html.includes('/assets/bailacue-favicon.svg?v=9'));
  assert.ok(html.includes('/assets/bailacue-favicon-32.png?v=9'));
  assert.ok(html.includes('/assets/apple-touch-icon.png?v=9'));
  assert.ok(!html.includes('/assets/bailacue-favicon.svg?v=6'));
});

test('native dropdowns share one styled arrow, readable sizing and accessible states', () => {
  assert.ok(css.includes('select:not([multiple]), .player-info .field select:not([multiple]) {'));
  assert.ok(css.includes('-webkit-appearance: none;'));
  assert.ok(css.includes('background-image: var(--bc-dropdown-arrow);'));
  assert.ok(css.includes('background-size: 18px 18px;'));
  assert.ok(css.includes('background-position: right 13px center;'));
  assert.ok(css.includes('min-height: 46px;'));
  assert.ok(css.includes('padding: 10px 44px 10px 13px;'));
  assert.ok(css.includes('[data-theme=dark] {\n  --bc-dropdown-arrow:'));
  assert.ok(css.includes('#media-controls #media-speed {'));
  assert.ok(css.includes('select:not([multiple]):focus-visible'));
});

test('filter, label, display and video disclosures share a consistent CSS chevron', () => {
  assert.ok(css.includes('details > summary::after {'));
  assert.ok(css.includes('details[open] > summary::after {'));
  assert.ok(css.includes('transform: rotate(45deg);'));
  assert.ok(css.includes('transform: rotate(225deg);'));
  assert.ok(css.includes('details > summary::-webkit-details-marker'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce) {\n  details > summary::after'));
  assert.doesNotMatch(app, /class="filter-chevron"/);
  assert.doesNotMatch(studioUi, /<span aria-hidden="true">⌄<\/span>/);
  assert.doesNotMatch(css, /content:'[⌄⌃]'/);
  assert.ok(studioUi.includes('<details class="label-picker"><summary>'));
  assert.ok(app.includes('<summary class="filter-summary">More filters'));
  assert.ok(css.includes('.label-picker > summary > .picker-count:last-child'));
});

test('popup player preserves a touch and keyboard accessible video-height drag handle', () => {
  assert.match(html, /id="video-resize" class="video-resize" role="slider" tabindex="0"/);
  assert.match(html, /aria-orientation="vertical"/);
  assert.match(html, /id="video-resize-label">Drag to resize video/);
  assert.match(css, /#player \.video-resize \{[\s\S]*?touch-action: none/);
  assert.match(css, /#player\.browser-wide #video-resize \{[\s\S]*?min-height: 44px/);
  assert.match(app, /videoResize\.addEventListener\('pointerdown'/);
  assert.match(app, /videoResize\.addEventListener\('pointermove'/);
  assert.match(app, /videoResize\.addEventListener\('pointerup'/);
  assert.match(app, /videoResize\.addEventListener\('pointercancel'/);
  assert.match(app, /videoResize\.addEventListener\('keydown'/);
  assert.match(app, /state\.playerHeight = height; save\(\)/);
  assert.match(app, /videoResize\.addEventListener\('dblclick'/);
});

test('popup transport stays readable, speed arrow does not tile on Android', () => {
  assert.match(css, /#player #media-controls #media-speed \{[\s\S]*?background-image: none !important/);
  assert.match(css, /#player #media-controls #media-speed \{[\s\S]*?background-repeat: no-repeat !important/);
  assert.match(css, /#player #media-controls \.speed-label::after \{/);
  assert.match(css, /#player #media-controls \.player-utilities \{/);
  assert.match(css, /#player #media-controls \.media-play \{/);
  assert.doesNotMatch(html, /class="display-panel"/);
  assert.match(css, /@media \(max-width: 460px\)/);
  assert.match(css, /#player #media-controls #media-volume \{ display: none; \}/);
});

test('player uses a media-first portrait layout without cropping', () => {
  assert.match(css, /#player:not\(\.fullscreen-mode\) #video-frame\.portrait-video \{/);
  assert.match(css, /height: var\(--video-height, min\(77dvh, 820px\)\)/);
  assert.match(css, /#player #video-frame > video \{ object-fit: contain; \}/);
  assert.match(css, /#player:not\(\.fullscreen-mode\) #video-frame \{[\s\S]*?max-height: min\(82dvh, 840px\)/);
  assert.match(css, /#player \.video-resize \{[^}]*min-height: 36px/);
  assert.match(playerSource, /this\.frame\.classList\.toggle\('portrait-video', media\.videoHeight > media\.videoWidth\)/);
  assert.match(playerSource, /this\.frame\.dispatchEvent\(new Event\('videoaspectchange'\)\)/);
  assert.match(app, /videoFrame\.addEventListener\('videoaspectchange'/);
});

test('player no longer exposes width presets, width drag or display settings', () => {
  for (const id of ['player-size','player-width-resize','player-reset-size','player-height','player-height-reset','theater-button']) {
    assert.doesNotMatch(html, new RegExp('id="' + id + '"'));
    assert.doesNotMatch(app, new RegExp('\\$\\(\\x27#' + id + '\\x27\\)'));
  }
  assert.doesNotMatch(html, /<summary>Player settings<\/summary>/);
  assert.doesNotMatch(html, /class="display-options player-settings"/);
  assert.doesNotMatch(html, /class="display-panel"/);
});

test('video height uses the drag grip and can be reset without a settings section', () => {
  assert.match(app, /playerHeightMaximum = \(\) => Math\.max\(220, Math\.min\(840, Math\.floor\(window\.innerHeight \* 0\.82\)\)\)/);
  assert.match(app, /videoResize\.addEventListener\('dblclick', \(\) => applyVideoHeight\(0, true\)\)/);
  assert.match(app, /if \(playerDialog\.open\) applyVideoHeight\(state\.playerHeight\)/);
  assert.doesNotMatch(html, /Reset size|Auto height|Window width|Compact<\/option>|Comfortable<\/option>/);
});

test('opening any video uses browser viewport with a permanent close control', () => {
  assert.match(html, /<dialog id="player" aria-labelledby="player-title">/);
  assert.match(html, /data-close="player" aria-label="Close player"/);
  assert.match(app, /function openPlayer\(id, queue = null/);
  assert.match(app, /setPlayerViewport\(true\)/);
  assert.match(css, /#player\.browser-wide:not\(\.fullscreen-mode\) \{[\s\S]*?height: 100dvh !important/);
  assert.match(css, /#player\.browser-wide \#full-stage \{[\s\S]*?flex: 1 1 0/);
  assert.match(app, /classList\.toggle\('browser-wide', fill\)/);
  assert.match(playerSource, /this\.videoShell\.requestFullscreen\(\)/);
  assert.doesNotMatch(playerSource, /dialog\.requestFullscreen\(\)/);
});

test('player has no external or Drive source buttons and offers public metadata editing', () => {
  const stage = html.indexOf('id="full-stage"'), actions = html.indexOf('class="player-actions"');
  const details = html.indexOf('id="public-video-details"');
  assert.ok(stage > 0 && actions > stage && details > actions);
  assert.doesNotMatch(html, /id="drive-preview-button"|id="provider-link"|Open original|Try Google Drive player/);
  assert.doesNotMatch(app, /#provider-link/);
  assert.doesNotMatch(playerSource, /getElementById\('drive-preview-button'\)/);
  assert.match(html, /class="video-metadata-editor"/);
  assert.doesNotMatch(html, /class="player-settings"|<summary>Player settings<\/summary>/);
});

test('mobile playback controls align and retain usable volume and speed controls', () => {
  assert.match(playerSource, /id="media-volume-down"[^>]*aria-label="Decrease volume"/);
  assert.match(playerSource, /id="media-volume-up"[^>]*aria-label="Increase volume"/);
  assert.match(playerSource, /id="media-volume" aria-label="Adjust volume"/);
  assert.match(playerSource, /id="media-speed" aria-label="Playback speed"/);
  assert.match(playerSource, /this\.\$\('#media-volume-down'\)\.onclick/);
  assert.match(playerSource, /this\.\$\('#media-volume-up'\)\.onclick/);
  assert.match(playerSource, /setVolume\(value\) \{/);
  assert.ok(css.includes('grid-template-areas: "volume volume" "speed display";'));
  assert.ok(css.includes('grid-template-columns: minmax(0, 1fr) max-content;'));
  assert.ok(css.includes('#player.browser-wide #media-controls #media-volume'));
  assert.ok(css.includes('display: block !important;'));
  assert.ok(css.includes('#player.browser-wide #media-controls .media-display-actions'));
  assert.ok(css.includes('#player #media-controls .transport'));
});

test('browser-wide resizing and public editor stay functional without Player settings', () => {
  assert.ok(css.includes('#player.browser-wide:has(#video-frame[style*="--video-height"])'));
  assert.ok(css.includes('height: min(var(--video-height), 83dvh) !important'));
  assert.match(html, /class="video-metadata-editor"/);
  assert.match(html, /id="detail-moves"/);
  assert.match(html, /id="detail-dance-styles"/);
  assert.match(html, /id="detail-level"/);
  assert.match(html, /id="detail-artists"/);
  assert.match(html, /id="detail-level"/);
  assert.match(app, /videoResize\.addEventListener\('pointermove'/);
  assert.match(app, /videoResize\.addEventListener\('keydown'/);
});

test('browser-wide player fills the viewport with Close and Escape support', () => {
  assert.match(app, /setPlayerViewport\(true\)/);
  assert.match(app, /classList\.toggle\('browser-wide', fill\)/);
  assert.match(html, /id="player" aria-labelledby="player-title"/);
  assert.match(html, /data-close="player" aria-label="Close player"/);
  assert.match(css, /#player\.browser-wide:not\(\.fullscreen-mode\) \{/);
  assert.match(css, /height: 100dvh !important;/);
  assert.match(css, /width: 100vw !important;/);
  assert.match(css, /#player\.browser-wide #full-stage \{/);
  assert.match(css, /flex: 1 1 0;/);
  assert.match(playerSource, /async fullscreen\(\) \{[\s\S]*?this\.videoShell\.requestFullscreen\(\)/);
});

test('video metadata is public, with moves, style and timing, level, artists and upload date', () => {
  const stage = html.indexOf('id="full-stage"'), section = html.indexOf('id="public-video-details"');
  assert.ok(stage > 0 && section > stage);
  assert.match(html, /id="public-video-details" class="public-video-details" aria-label="Video details"/);
  for (const id of ['detail-moves', 'detail-dance-styles', 'detail-level', 'detail-artists', 'detail-recorded', 'notes']) {
    assert.ok(html.includes('id="' + id + '"'));
  }
  assert.match(app, /readableDate\(v\.addedAt\)/);
  assert.doesNotMatch(app, /Done editing|edit-video-details|renderPublicVideoDetails/);
  assert.match(css, /#player\.browser-wide\[open\] #public-video-details/);
  assert.match(css, /max-height: none !important/);
  assert.match(css, /overflow-y: auto !important/);
  assert.doesNotMatch(html, /id="player-about"|id="provider-link"|id="drive-preview-button"/);
});
