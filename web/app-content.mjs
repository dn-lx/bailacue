// Keeps this browser and the shared database in step: publishing edits, loading the catalogue and
// shared content, and importing backups. Used by app.js, which passes in the shared "app" context.
import { STORAGE_KEY, SOURCES, emptyState, cleanState, parseYoutube } from './core.mjs';
import { cleanLabels, normalizeName } from './studio-model.mjs';
import { parseStreamDelivery } from './stream-delivery.mjs';
import { parseOptimizedManifest } from './optimized-delivery.mjs';
import { $ } from './app-markup.mjs';

export const LEGACY_BACKUP_KEY = 'bailacue:web:before-public-v1';

// Only these fields are sent to the shared database. Anything else stays in this browser.
export function publicMetadata(value = {}) {
  const kept = ['title', 'notes', 'labelIds', 'artistIds', 'recordedAt', 'event', 'location', 'rating', 'moves', 'danceStyles', 'moveIds', 'styleTimingIds', 'level', 'cues'];
  return Object.fromEntries(kept.filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]]));
}

export function createContentSync(app) {
  const { admin, connection, streamMap, optimizedMap, toast, save, meta, videos } = app;
  const publishTimers = new Map();
  const publishChains = new Map();
  const metadataVersions = new Map();
  const metadataStatus = new Map();
  const pendingMetadata = new Map();

  function requireAdmin() { if (admin.isAdmin) return true; toast(admin.isSignedIn ? 'Only the administrator can edit BailaCue.' : 'Only the administrator can edit BailaCue. Sign in to continue.'); return false; }
  // Saves to the shared database one at a time per key, so an older save cannot overwrite a newer one.
  function publishKey(key, payload) {
    if (!admin.isAdmin) return Promise.resolve();
    const prior = publishChains.get(key) || Promise.resolve();
    const current = prior.catch(() => {}).then(() => admin.put(key, payload));
    publishChains.set(key, current);
    current.catch(error => toast('Could not publish changes: ' + error.message));
    return current;
  }
  function publishLabels() { return publishKey('labels', { items: app.state.labels }); }
  function publishDrive() {
    if (!admin.isAdmin) return;
    for (const video of app.state.drive) publishKey('drive:' + video.id, video);
  }
  // Waits until typing pauses before saving, and ignores replies to saves that are already out of date.
  function queueMetaPublish(id) {
    const version = (metadataVersions.get(id) || 0) + 1;
    metadataVersions.set(id, version);
    setMetadataStatus(id, 'saving');
    clearTimeout(publishTimers.get(id));
    publishTimers.set(id, setTimeout(async () => {
      publishTimers.delete(id);
      const patch = { ...pendingMetadata.get(id) };
      try {
        const key = 'meta:' + id, prior = publishChains.get(key) || Promise.resolve();
        const request = prior.catch(() => {}).then(() => admin.patchMetadata(id, patch));
        publishChains.set(key, request);
        const canonical = await request;
        if (metadataVersions.get(id) === version) {
          pendingMetadata.delete(id);
          app.state.meta[id] = publicMetadata(canonical);
          save();
          setMetadataStatus(id, 'saved');
        }
      } catch {
        if (metadataVersions.get(id) === version) setMetadataStatus(id, 'error');
      }
    }, 450));
  }
  function setMetadataStatus(id, status = metadataStatus.get(id) || 'saved') {
    metadataStatus.set(id, status);
    if (app.selected?.id !== id) return;
    $('#note-status').textContent = status === 'saving' ? 'Saving changes…' : status === 'error' ? 'Changes could not be published. Try again.' : 'All changes saved';
    $('#retry-video-save').hidden = status !== 'error';
  }
  // The single way to change a video's details. Anyone may edit; videos that only exist on this computer are not published.
  function patchMeta(id, patch) {
    const change = publicMetadata(patch);
    app.state.meta[id] = { ...meta(id), ...change };
    const saved = save();
    if (app.selected?.id === id) app.updatePlayer();
    if (!id.startsWith('local:')) {
      pendingMetadata.set(id, { ...pendingMetadata.get(id), ...change });
      queueMetaPublish(id);
    }
    return saved;
  }
  async function addLabel(name, type, dance) {
    try {
      const label = await admin.addSharedLabel(name, type, dance);
      app.state.labels = cleanLabels([...app.state.labels, label]);
      save();
      return label;
    } catch (error) { toast('Could not add the label: ' + error.message); }
  }
  async function importBackup(event) {
    const file = event.target.files?.[0]; if (!file || !requireAdmin()) return;
    try {
      if (app.storageCorrupt) throw new Error('Download the unreadable original first, then replace it with this session before importing.');
      if (file.size > 10_000_000) throw new Error('Choose a backup smaller than 10 MB.');
      const imported = cleanState(JSON.parse(await file.text()));
      const state = app.state;
      const labelRemap = new Map();
      for (const label of imported.labels) { const existing = state.labels.find(l => l.type === label.type && normalizeName(l.name) === normalizeName(label.name)); if (existing) labelRemap.set(label.id, existing.id); else { state.labels.push(label); labelRemap.set(label.id, label.id); } }
      for (const m of Object.values(imported.meta)) { m.labelIds = (m.labelIds || []).map(id => labelRemap.get(id) || id); m.artistIds = (m.artistIds || []).map(id => labelRemap.get(id) || id); }
      const driveAdditions = new Map(state.drive.map(v => [v.id, v])); imported.drive.forEach(v => driveAdditions.set(v.id, v));
      const additions = new Map(state.youtube.map(v => [v.id, v])); imported.youtube.forEach(v => additions.set(v.id, v));
      app.state = cleanState({ ...state, meta: { ...state.meta, ...imported.meta }, drive: [...driveAdditions.values()], youtube: [...additions.values()], queue: [...new Set([...state.queue, ...imported.queue])], history: [...new Map([...state.history, ...imported.history].map(h => [`${h.id}:${h.at}`, h])).values()] });
      save(); await publishLabels(); for (const [id, value] of Object.entries(imported.meta)) await admin.put('meta:' + id, publicMetadata(value)); for (const video of imported.youtube) await admin.put('youtube:' + video.id, video); for (const video of imported.drive) await admin.put('drive:' + video.id, video); app.render(); toast('Backup published to BailaCue.');
    } catch (error) { toast(error.message || 'Could not import this backup.'); }
    event.target.value = '';
  }
  async function loadCatalogue() {
    const response = await fetch('/catalogue.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('The library catalogue could not be loaded.');
    const data = await response.json();
    if (data.version !== 1 || data.rootFolderId !== '1elTpDpgefwwlnrSEFc8vyREt3HUpDS8P' || !Array.isArray(data.videos) || !data.videos.length) throw new Error('The library catalogue is invalid.');
    const ids = new Set();
    app.catalogue = data.videos.filter(v => v.provider === 'drive' && SOURCES.some(s => s.dance === v.dance) && typeof v.title === 'string' && /^[A-Za-z0-9_-]{10,100}$/.test(v.providerId) && v.id === `drive:${v.providerId}` && !ids.has(v.id) && ids.add(v.id));
    if (!app.catalogue.length) throw new Error('The fixed collections are empty.');
    $('#nav-count').textContent = String(videos().length);
  }
  // Older versions kept more data in the browser. This keeps a copy before shared data replaces it.
  function protectLegacyBrowserData() {
    try {
      if (localStorage.getItem(LEGACY_BACKUP_KEY)) return;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const old = cleanState(JSON.parse(raw));
      if (Object.keys(old.meta).length || old.drive.length || old.youtube.length || old.labels.some(x => x.id.startsWith('custom-'))) localStorage.setItem(LEGACY_BACKUP_KEY, raw);
    } catch { /* Existing storage remains untouched when unreadable. */ }
  }
  function resetPublicContent() { const { state } = app; state.meta = {}; state.youtube = []; state.drive = []; state.labels = emptyState().labels; streamMap.clear(); optimizedMap.clear(); }
  // Reads the shared database. Each row's key says what it is (meta:, youtube:, drive:, labels, ...).
  // The shared copy wins over what this browser remembered.
  async function loadSharedContent() {
    if (!admin.ready) return;
    const rows = await admin.readContent();
    // Shared content is authoritative. Legacy browser-only edits never leak to public visitors.
    resetPublicContent();
    const { state } = app;
    for (const item of rows) {
      const key = item.key, v = item.payload;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      if (key === 'config:google-drive' && typeof v.clientId === 'string' &&
          /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(v.clientId)) {
        if (connection.clientId !== v.clientId) connection.disconnect();
        connection.clientId = v.clientId;
      }
      if (key === 'labels' && Array.isArray(v.items)) state.labels = cleanLabels(v.items);
      if (key === 'optimized:manifest') { const manifest = parseOptimizedManifest(v); if (manifest) for (const entry of manifest.entries) optimizedMap.set(entry.sourceId, entry); }
      if (key?.startsWith('stream:') && /^drive:[A-Za-z0-9_-]{10,100}$/.test(key.slice(7))) { const converted = parseStreamDelivery(v); if (converted) streamMap.set(key.slice(7), converted); }
      if (key?.startsWith('meta:') && /^(drive:|youtube:)/.test(key.slice(5))) state.meta[key.slice(5)] = publicMetadata(v);
      if (key?.startsWith('youtube:') && v.provider === 'youtube' && ['Salsa','Bachata'].includes(v.dance) && v.id === key.slice(8)) {
        try { if (parseYoutube(v.url).id === v.id) state.youtube.push(v); } catch { /* Ignore invalid shared URLs. */ }
      }
      if (key?.startsWith('drive:') && v.provider === 'drive' && v.id === key.slice(6) && v.id === `drive:${v.providerId}` && SOURCES.some(x => x.dance === v.dance && x.folderId === v.folderId) && /^[A-Za-z0-9_-]{10,100}$/.test(v.providerId)) state.drive.push(v);
    }
    $('#nav-count').textContent = String(videos().length);
  }

  return { requireAdmin, publishKey, publishLabels, publishDrive, queueMetaPublish, setMetadataStatus, patchMeta, addLabel, importBackup, loadCatalogue, protectLegacyBrowserData, resetPublicContent, loadSharedContent };
}
