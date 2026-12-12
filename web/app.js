// The website's main program, loaded by index.html. It keeps this browser's state, routes between
// pages (Library, Mixes, Settings, Labels, Upload) and handles clicks. Drawing lives in app-pages.mjs
// and app-player-view.mjs, saving and loading in app-content.mjs, HTML helpers in app-markup.mjs.
// Other modules: core.mjs (rules), admin.mjs (shared database), player.mjs (video), studio-ui.mjs (admin pages).
// Your own things (mix, recent videos) stay in this browser. Shared things go to the database.
import { STORAGE_KEY, emptyState, cleanState, parseYoutube, localDay, practiceQueue, filterVideos, clampMixCount, moveQueueItem, appendFilteredToMix } from './core.mjs';
import { DanceVideoLibraryAdmin } from './admin.mjs';
import { cancelStreamUpload } from './stream-admin.mjs';
import { DriveConnection } from './drive.mjs';
import { StudioPlayer } from './player.mjs';
import { renderUpload, uploadRunning } from './studio-ui.mjs';
import { renderLabelManager } from './label-ui.mjs';
import { $, icon, hydrateIcons, esc, downloadJson } from './app-markup.mjs';
import { LEGACY_BACKUP_KEY, createContentSync } from './app-content.mjs';
import { createPages } from './app-pages.mjs';
import { createPlayerView } from './app-player-view.mjs';

const page = $('#page');
let state = emptyState();
let storageAvailable = true;
let storageCorrupt = false;
try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) state = cleanState(JSON.parse(raw)); } catch { storageCorrupt = true; }
/** @type {import('./types.js').Video[]} */
let catalogue = [];
let activeView = 'library';
/** @type {import('./types.js').Filters} */
let filters = { dance: 'All', provider: 'all', level: '', moves: [], positions: [], techniques: [], musicality: [], danceStyles: [], sort: 'random', query: '' };
let randomSeed = Math.floor(Math.random() * 0x100000000);
let currentPage = 1;
/** @type {import('./types.js').Video | null} */
let selected = null;
let playbackQueue = [];
let playbackIndex = -1;
let recentlyClearedQueue = [];
let queueUndoTimeout;
let toastTimeout;
let removing = null;
let localPreviewUrl = '';
const connection = new DriveConnection();
const admin = new DanceVideoLibraryAdmin();
const streamMap = new Map();
const optimizedMap = new Map();
const studioPlayer = new StudioPlayer({
  token: () => connection.token(),
  allowedFile: id => videos().some(v => v.provider === 'drive' && v.providerId === id),
  optimizedFor: video => optimizedMap.get(video.id),
  onEnded: video => {
    if (selected?.id !== video.id || !$('#player').open || playbackIndex < 0) return;
    const following = playbackQueue[playbackIndex + 1];
    if (following) openPlayer(following, playbackQueue, null, '', true);
    else toast('You have reached the end of this mix.');
  },
  toast,
});
// The other app modules share this browser's data through "app". Its getters always return the
// current value and its setters change the variables above, so every module sees the same state.
const app = {
  page, admin, connection, studioPlayer, streamMap, optimizedMap,
  get state() { return state; }, set state(value) { state = value; },
  get storageCorrupt() { return storageCorrupt; },
  get catalogue() { return catalogue; }, set catalogue(value) { catalogue = value; },
  get filters() { return filters; },
  get randomSeed() { return randomSeed; },
  get currentPage() { return currentPage; }, set currentPage(value) { currentPage = value; },
  get selected() { return selected; }, set selected(value) { selected = value; },
  get playbackQueue() { return playbackQueue; }, set playbackQueue(value) { playbackQueue = value; },
  get playbackIndex() { return playbackIndex; }, set playbackIndex(value) { playbackIndex = value; },
  get recentlyClearedQueue() { return recentlyClearedQueue; },
  videos, driveVideos, videoById, meta, save, toast, render,
};
const content = createContentSync(app);
const pages = createPages(app);
const playerView = createPlayerView(app);
Object.assign(app, content, pages, playerView);
const { requireAdmin, publishLabels, publishDrive, queueMetaPublish, patchMeta, loadCatalogue, protectLegacyBrowserData, resetPublicContent, loadSharedContent } = content;
const { handleImages, ensurePicks, renderToday, renderLibrary, renderResults, renderPractice, renderSettings, updateMixCounter } = pages;
const { mountVideoDetails, updatePlayer, hideMetadataIsland, openPlayer, wirePlayerView } = playerView;
function applyAccess() {
  document.body.classList.toggle('is-admin', admin.isAdmin);
  $('#admin-logout').hidden = !admin.isSignedIn;
}
// studio-ui.mjs cannot see this file's variables, so we hand it the data and helpers it needs.
function studioContext() { return { state: () => state, save: () => { const saved = save(); if (saved && admin.isAdmin) { publishLabels(); publishDrive(); } return saved; }, saveLabels: async () => { if (!save()) return false; if (!admin.isAdmin) throw new Error('Sign in as the administrator to publish labels.'); await publishLabels(); return true; }, patchMeta, toast, videos, connection, admin, optimizedFor: video => optimizedMap.get(video.id), ensureDriveOriginal: async video => {
  if (catalogue.some(item => item.id === video.id)) return;
  await admin.put('drive:' + video.id, video);
  state.drive = [...state.drive.filter(item => item.id !== video.id), video];
  save();
}, publishOptimizedManifest: async manifest => { await admin.put('optimized:manifest', manifest); optimizedMap.clear(); for (const entry of manifest.entries) optimizedMap.set(entry.sourceId, entry); }, preview: file => {
  if (!requireAdmin()) return;
  if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl); localPreviewUrl = URL.createObjectURL(file);
  openPlayer('local:preview', null, { id: 'local:preview', provider: 'local', providerId: '', dance: 'Local preview', title: file.name, filename: file.name, size: file.size }, localPreviewUrl);
} }; }

// The full video list: the shipped catalogue plus videos added later. Later entries win for the same id.
function videos() { return [...new Map([...catalogue, ...state.drive, ...state.youtube].map(v => [v.id, v])).values()]; }
function driveVideos() { return videos().filter(v => v.provider === 'drive'); }
function videoById(id) { return videos().find(v => v.id === id); }
function meta(id) { return state.meta[id] || {}; }
function save() {
  if (storageCorrupt) { toast('Your previous data could not be read. Download it in Settings before replacing it.'); return false; }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); storageAvailable = true; return true; }
  catch { storageAvailable = false; toast('Browser storage is unavailable. Export a backup to keep your changes.'); return false; }
}
function toast(message) { $('#toast').textContent = message; $('#toast').classList.add('show'); clearTimeout(toastTimeout); toastTimeout = setTimeout(() => $('#toast').classList.remove('show'), 4200); }
function applyTheme() { document.documentElement.dataset.theme = state.theme; $('#theme-toggle').innerHTML = icon(state.theme === 'dark' ? 'sun' : 'moon'); $('#theme-toggle').setAttribute('aria-label', `Switch to ${state.theme === 'dark' ? 'light' : 'dark'} theme`); }
// Draws whichever page is currently selected.
function render() {
  if (uploadRunning() && activeView === 'upload') return;
  const titles = { library: 'Library', practice: 'Mixes', settings: 'Settings', labels: 'Labels', upload: 'Add videos' };
  updateMixCounter();
  $('#breadcrumb').textContent = titles[activeView];
  $('#mobile-settings').setAttribute('aria-current', activeView === 'settings' ? 'page' : 'false');
  document.title = `${titles[activeView]} · BailaCue`;

  document.querySelectorAll('#nav a').forEach(a => { if (!(a instanceof HTMLElement)) return; const active = a.dataset.view === activeView; a.classList.toggle('active', active); if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (activeView === 'library') renderLibrary();
  if (activeView === 'practice') renderPractice();
  if (activeView === 'settings') renderSettings();
  if (activeView === 'labels') renderLabelManager(page, studioContext());
  if (activeView === 'upload') renderUpload(page, studioContext());
  if (storageCorrupt && activeView !== 'settings') page.insertAdjacentHTML('afterbegin', '<div class="status-banner">Your previous saved data needs recovery. Open Settings to download it. Current changes are temporary.</div>');
  handleImages();
}
function navigate(view) { if (uploadRunning()) { if (view !== 'upload') toast('Pause the upload before leaving this page.'); return; } if (location.hash === `#${view}`) { activeView = view; render(); } else location.hash = view; }
function route() { const next = location.hash.slice(1); if (uploadRunning() && next !== 'upload') { toast('Pause the upload before leaving this page.'); location.hash = 'upload'; return; } if (next === 'admin') { history.replaceState(null, '', '#library'); activeView = 'library'; render(); if (!admin.isSignedIn) openAdminSignIn(); return; } activeView = ['library', 'practice', 'settings', 'labels', 'upload'].includes(next) ? next : 'library'; if (next !== activeView) history.replaceState(null, '', '#library'); if (!admin.isAdmin && ['labels','upload'].includes(activeView)) { activeView = 'library'; history.replaceState(null, '', '#library'); toast('Sign in to edit the collection.'); } render(); window.scrollTo({ top: 0 }); }
function openYoutube() { if (!requireAdmin()) return; $('#youtube-error').textContent = ''; $('#youtube-dialog').showModal(); }
function toggleQueue(id) { const queued = state.queue.includes(id); state.queue = queued ? state.queue.filter(x => x !== id) : [...state.queue, id]; save(); toast(queued ? 'Removed from mix' : 'Added to mix'); if (selected?.id === id) updatePlayer(); refreshView(); }
function refreshView() { const position = window.scrollY; render(); window.scrollTo({ top: position }); }
function openAdminSignIn() {
  $('#admin-error').textContent = '';
  $('#admin-dialog').showModal();
  $('#admin-email').focus();
}
$('#admin-dialog').addEventListener('close', () => {
  $('#admin-password').value = '';
  $('#admin-password').type = 'password';
  $('#toggle-password').textContent = 'Show password';
  $('#toggle-password').setAttribute('aria-pressed', 'false');
});
$('#toggle-password').addEventListener('click', () => {
  const password = $('#admin-password'), toggle = $('#toggle-password');
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  toggle.textContent = show ? 'Hide password' : 'Show password';
  toggle.setAttribute('aria-pressed', String(show));
  password.focus({ preventScroll: true });
});
$('#admin-logout').addEventListener('click', async () => { await admin.signOut(); applyAccess(); if (selected) $('#player').close(); route(); toast('Signed out. Public viewing remains available.'); });
$('#admin-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('#admin-form button[type="submit"]'); button.disabled = true;
  $('#admin-error').textContent = '';
  try {
    const isOwner = await admin.signIn($('#admin-email').value.trim(), $('#admin-password').value);
    $('#admin-password').value = '';
    $('#admin-dialog').close(); applyAccess(); route();
    if (selected && $('#player').open) {
      updatePlayer(); mountVideoDetails();
      $('#personal-title').focus();
    }
    toast(isOwner ? 'Signed in. You can now edit video metadata.' : 'Signed in.');
  } catch (error) { $('#admin-error').textContent = error.message; }
  finally { button.disabled = false; }
});
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
  if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
  event.preventDefault();
  if (activeView !== 'library') { navigate('library'); requestAnimationFrame(() => $('#search')?.focus({ preventScroll: true })); }
  else $('#search')?.focus({ preventScroll: true });
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
document.addEventListener('click', async event => {
  if (!(event.target instanceof Element)) return;
  const close = event.target.closest('[data-close]'); if (close instanceof HTMLElement) { const dialog = document.getElementById(close.dataset.close); if (dialog instanceof HTMLDialogElement) dialog.close(); return; }
  const button = event.target.closest('[data-action]'); if (!(button instanceof HTMLButtonElement) || button.disabled) return;
  const action = button.dataset.action, id = button.dataset.id;
  if (action === 'open') openPlayer(id, null, null, '', button.dataset.autoplay === 'true');
  if (action === 'queue') toggleQueue(id);
  if (action === 'queue-all-filtered' && activeView === 'library') {
    const matches = filterVideos(videos(), state.meta, { ...filters, randomSeed }, state.labels);
    const result = appendFilteredToMix(state.queue, matches);
    if (!result.added) {
      toast(matches.length ? 'All matching videos are already in your mix.' : 'No matching videos to add.');
    } else {
      state.queue = result.queue;
      save();
      updateMixCounter();
      renderResults();
      toast(`Added ${result.added} filtered ${result.added === 1 ? 'video' : 'videos'} to your mix.`);
    }
  }
  if (action === 'shuffle-videos') { filters.sort = 'random'; randomSeed = Math.floor(Math.random() * 0x100000000); currentPage = 1; $('#sort-filter').value = 'random'; renderResults(); }
  if (action === 'filter-dance') { filters.dance = button.dataset.dance; currentPage = 1; render(); page.querySelector('.segmented [data-dance="' + filters.dance + '"]')?.focus({ preventScroll: true }); }
  if (action === 'refresh-picks') { ensurePicks(true); render(); toast('Two fresh cues. Let’s dance.'); }
  if (action === 'go-practice') navigate('practice');
  if (action === 'page-prev' || action === 'page-next') { currentPage += action === 'page-next' ? 1 : -1; renderResults(); $('.library-toolbar').scrollIntoView({ block: 'start' }); }
  if (action === 'reset-filters') { filters = { dance: 'All', provider: 'all', level: '', moves: [], positions: [], techniques: [], musicality: [], danceStyles: [], sort: 'random', query: '' }; currentPage = 1; renderLibrary(); $('#search')?.focus({ preventScroll: true }); }
   if (action === 'clear-filter') { const field = button.dataset.filter; if (!['dance', 'query', 'provider', 'level', 'sort', 'moves', 'positions', 'techniques', 'musicality', 'danceStyles', 'artistIds'].includes(field)) return; filters[field] = { dance: 'All', query: '', provider: 'all', level: '', sort: 'random', moves: [], positions: [], techniques: [], musicality: [], danceStyles: [], artistIds: [] }[field]; currentPage = 1; renderLibrary(); if (field === 'query') $('#search')?.focus({ preventScroll: true }); }
  if (action === 'mix') {
    const dance = button.dataset.dance || 'Both';
    const requested = clampMixCount($('#mix-count')?.value ?? state.mixSize, videos().length);
    const createMix = () => {
      const pool = videos().filter(v => dance === 'Both' || v.dance === dance);
      state.mixSize = requested;
      const count = clampMixCount(requested, pool.length);
      state.queue = practiceQueue(pool, state.meta).slice(0, count);
      save(); render();
      toast(`${dance === 'Both' ? 'Salsa + Bachata' : dance} mix ready: ${state.queue.length} videos${count < requested ? ' (all available)' : ''}.`);
    };
    if (state.queue.length) {
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<h2>Replace your current mix?</h2><p class="muted">Your current mix has ${state.queue.length} videos. Creating a new ${esc(dance === 'Both' ? 'Salsa and Bachata' : dance)} mix will replace it.</p><div class="dialog-footer"><button type="button" class="button subtle" data-cancel>Keep current mix</button><button type="button" class="button primary" data-replace>Replace mix</button></div>`;
      document.body.append(dialog);
      dialog.addEventListener('close', () => dialog.remove());
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
      dialog.querySelector('[data-replace]').addEventListener('click', () => { dialog.close(); createMix(); });
      dialog.showModal();
    } else createMix();
  }
  if (action === 'start-queue') { const ids = state.queue.filter(x => videoById(x)); if (ids.length) openPlayer(ids[0], ids, null, '', true); }
  if (action === 'open-queue') openPlayer(id, state.queue, null, '', true);
  if (action === 'clear-queue') {
    recentlyClearedQueue = [...state.queue];
    clearTimeout(queueUndoTimeout);
    state.queue = []; save(); render(); toast('Mix cleared. You can undo this for 15 seconds.');
    queueUndoTimeout = setTimeout(() => { recentlyClearedQueue = []; if (activeView === 'practice') renderPractice(); }, 15000);
    page.querySelector('[data-action="undo-clear"]')?.focus({ preventScroll: true });
  }
  if (action === 'undo-clear') {
    if (!state.queue.length && recentlyClearedQueue.length) {
      state.queue = recentlyClearedQueue; recentlyClearedQueue = []; clearTimeout(queueUndoTimeout);
      save(); render(); toast('Previous mix restored.');
    }
  }
  if (action === 'clear-recent') { state.history = []; save(); renderToday(); toast('Recent videos cleared from this browser.'); }
  if (action === 'mix-move-up' || action === 'mix-move-down') {
    const previousIndex = state.queue.indexOf(id);
    if (previousIndex >= 0) {
      const updated = moveQueueItem(state.queue, id, action === 'mix-move-up' ? -1 : 1);
      const newIndex = updated.indexOf(id);
      if (newIndex !== previousIndex) {
        state.queue = updated; save(); render();
        const nextAction = newIndex === 0 ? 'mix-move-down' : newIndex === updated.length - 1 ? 'mix-move-up' : action;
        [...page.querySelectorAll('button[data-action]')].find(el => el.dataset.action === nextAction && el.dataset.id === id)?.focus({ preventScroll: true });
        toast(`Moved video to position ${newIndex + 1} of ${updated.length}.`);
      }
    }
  }
  if (action === 'retry-video-save' && selected) queueMetaPublish(selected.id);
  if (action === 'next' || action === 'previous') { const next = playbackIndex + (action === 'next' ? 1 : -1); if (next >= 0 && next < playbackQueue.length) openPlayer(playbackQueue[next], playbackQueue, null, '', true); }
  if (action === 'add-youtube') openYoutube();
  if (action === 'show-youtube') { filters = { dance: 'All', provider: 'youtube', level: '', moves: [], positions: [], techniques: [], musicality: [], danceStyles: [], sort: 'title', query: '' }; currentPage = 1; navigate('library'); }
  if (action === 'export' && admin.isAdmin) downloadJson(state, `BailaCue-backup-${localDay()}.json`);
  if (action === 'export-legacy' && admin.isAdmin) downloadJson(localStorage.getItem(LEGACY_BACKUP_KEY) || '{}', `BailaCue-before-public-${localDay()}.json`);
  if (action === 'import') $('#backup-file').click();
  if (action === 'export-original') downloadJson(localStorage.getItem(STORAGE_KEY) || '{}', `BailaCue-original-${localDay()}.json`);
  if (action === 'replace-original') { storageCorrupt = false; if (save()) { render(); toast('Current session saved. Your downloaded original can be recovered separately.'); } }
  if (action === 'reload-catalogue') { button.disabled = true; try { await loadCatalogue(); render(); toast('Latest deployed catalogue loaded'); } catch (error) { toast(error.message); button.disabled = false; } }
  if (action === 'remove-youtube' && admin.isAdmin && selected?.provider === 'youtube') { removing = selected.id; $('#confirm-dialog').showModal(); }
  if (action === 'retry-load') start();
});
$('#confirm-remove').addEventListener('click', async () => { if (!removing || !requireAdmin()) return; try { await admin.remove('youtube:' + removing); } catch (error) { toast('Removal failed: ' + error.message); return; } state.youtube = state.youtube.filter(v => v.id !== removing); state.queue = state.queue.filter(id => id !== removing); state.history = state.history.filter(h => h.id !== removing); delete state.meta[removing]; save(); removing = null; $('#confirm-dialog').close(); $('#player').close(); render(); $('#nav-count').textContent = String(videos().length); toast('YouTube source removed'); });
$('#player').addEventListener('close', () => { hideMetadataIsland(true); cancelStreamUpload(); studioPlayer.stop(); $('#player').classList.remove('browser-wide'); selected = null; if (localPreviewUrl) { URL.revokeObjectURL(localPreviewUrl); localPreviewUrl = ''; } if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); refreshView(); });
wirePlayerView();
$('#player-queue').addEventListener('click', () => selected && toggleQueue(selected.id));
for (const [selector, key] of [['#notes', 'notes'], ['#personal-title', 'title']]) $(selector).addEventListener('input', event => { if (!selected) return; patchMeta(selected.id, { [key]: event.target.value }); });
$('#personal-title').addEventListener('change', refreshView);
$('#youtube-form').addEventListener('submit', async event => {
  event.preventDefault(); if (!requireAdmin()) return;
  try {
    const parsed = parseYoutube($('#youtube-url').value);
    if (state.youtube.some(v => v.id === parsed.id)) throw new Error('This source is already in your library.');
    const title = $('#youtube-name').value.trim(); if (!title) throw new Error('Give this source a title.');
    const video = { ...parsed, provider: 'youtube', dance: $('#youtube-dance').value, title, addedAt: new Date().toISOString() };
    await admin.put('youtube:' + video.id, video);
    state.youtube.push(video); save();
    $('#youtube-dialog').close(); $('#youtube-form').reset(); $('#nav-count').textContent = String(videos().length);
    filters = { dance: 'All', provider: 'youtube', level: '', moves: [], positions: [], techniques: [], musicality: [], danceStyles: [], sort: 'recent', query: '' }; currentPage = 1; navigate('library'); toast('New inspiration added to your library.');
  } catch (error) { $('#youtube-error').textContent = error.message; }
});
$('#theme-toggle').addEventListener('click', () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; save(); applyTheme(); });
for (const id of ['add-youtube', 'youtube-nav']) $(`#${id}`).addEventListener('click', openYoutube);
for (const id of ['settings-nav', 'mobile-settings']) $(`#${id}`).addEventListener('click', () => navigate('settings'));
document.querySelectorAll('.source-nav [data-dance]').forEach(button => button.addEventListener('click', () => { if (!(button instanceof HTMLElement)) return; filters.dance = button.dataset.dance; currentPage = 1; navigate('library'); }));
window.addEventListener('hashchange', () => { if (catalogue.length) route(); });
window.addEventListener('storage', event => { if (event.key === STORAGE_KEY && event.newValue) { try { state = cleanState(JSON.parse(event.newValue)); applyTheme(); render(); if (selected) { updatePlayer(); $('#notes').value = meta(selected.id).notes || ''; $('#personal-title').value = meta(selected.id).title || ''; } } catch { toast('Another tab saved unreadable data. Export your current progress.'); } } });
async function start() { try { await loadCatalogue(); protectLegacyBrowserData(); resetPublicContent(); try { await loadSharedContent(); } catch (error) { toast('Shared labels are temporarily unavailable: ' + error.message); } await admin.restore(); applyAccess(); route(); } catch { page.innerHTML = '<div class="error-message"><h2>Your library needs a moment.</h2><p>The catalogue could not be loaded. Check your connection and try again. Your saved progress stays in this browser.</p><button class="button primary" data-action="retry-load">Try again</button></div>'; } }
// First thing that happens: read the public settings that the build wrote, then start the app.
async function loadConfiguration() { try { const config = await (await fetch('/public-config.json', { cache: 'no-store' })).json(); admin.configure(config); if (!connection.clientId && /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(config.googleClientId || '')) connection.clientId = config.googleClientId; } catch { /* The public catalogue is still accessible without admin configuration. */ } }
$('.develop-badge').hidden = !location.hostname.startsWith('develop--') && location.hostname !== 'localhost';
hydrateIcons(); applyTheme(); loadConfiguration().finally(start);
