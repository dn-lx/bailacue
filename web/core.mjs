// Rules and calculations for the website: cleaning saved data, titles, filtering, sorting
// and building mixes. No screen drawing here, which makes it easy to test. Used mainly by app.js.
/** BailaCue web domain logic. No BailaCue account dependency. */
import { seedLabels, cleanLabels, cleanDetails, normalizeName } from './studio-model.mjs';
export const STORAGE_KEY = 'bailacue:web:v1';
export const SOURCES = Object.freeze([
  Object.freeze({ id: 'salsa', dance: 'Salsa', folderId: '1lVR5Pc-6SupJOfLIhcRE-oo69FUDM5Sm' }),
  Object.freeze({ id: 'bachata', dance: 'Bachata', folderId: '17CFKIazhQJTGXvlHP5sa1mqlvu9p-2i1' }),
]);
/** @returns {import('./types.js').State} */
export function emptyState() {
  return { version: 1, meta: {}, youtube: [], drive: [], labels: seedLabels(), numbering: { Salsa: 0, Bachata: 0 }, googleClientId: '', playerSize: 960, playerHeight: 0, queue: [], mixSize: 10, history: [], daily: null, theme: 'light' };
}
/** Append every matching library video to the current mix, preserving order and avoiding duplicates.
 * This intentionally takes the full filtered result set, not the visible pagination slice.
 * @param {string[]} queue Current mix video ids
 * @param {Array<{id:string}>} matches Full filtered video results
 * @returns {{queue:string[], added:number}}
 */
export function appendFilteredToMix(queue, matches) {
  const result = [...queue];
  const seen = new Set(result);
  let added = 0;
  for (const video of matches) {
    if (!video?.id || seen.has(video.id)) continue;
    seen.add(video.id);
    result.push(video.id);
    added++;
  }
  return { queue: result, added };
}
/** Clamp the selected number of videos to the available catalogue without rounding up. */
export function clampMixCount(value, available, fallback = 10) {
  const maximum = Math.max(0, Math.floor(Number(available) || 0));
  if (!maximum) return 0;
  const requested = Number(value);
  if (!Number.isFinite(requested)) return Math.min(maximum, fallback);
  return Math.max(1, Math.min(maximum, Math.floor(requested)));
}
/** Browser-local player width. Preserve custom drag sizes, unlike the preset selector. */
export function clampPlayerWidth(value, fallback = 960) {
  if (value == null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(560, Math.min(1440, Math.round(number)));
}
/** 0 means responsive automatic height; positive values are user-requested pixel heights. */
export function clampPlayerHeight(value, max = 840) {
  if (value === 0 || value == null || value === '') return 0;
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(220, Math.min(Math.max(220, Math.min(840, Math.floor(max))), Math.round(number)));
}
export function rating(value) { return Number.isInteger(value) && value >= 1 && value <= 10 ? value : null; }
export function parseYoutube(input) {
  let url;
  try { url = new URL(input.trim()); } catch { throw new Error('Paste a complete YouTube video or playlist URL.'); }
  if (url.protocol !== 'https:') throw new Error('Use an https:// YouTube link.');
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  const validId = /^[A-Za-z0-9_-]{11}$/;
  let videoId = null;
  let playlistId = null;
  if (host === 'youtu.be') videoId = parts[0];
  else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
    if (url.pathname === '/watch') videoId = url.searchParams.get('v');
    else if (['shorts', 'embed', 'live'].includes(parts[0])) videoId = parts[1];
    else if (url.pathname === '/playlist') playlistId = url.searchParams.get('list');
  } else throw new Error('Use a link from youtube.com or youtu.be.');
  if (videoId && validId.test(videoId)) return { providerId: videoId, kind: 'video', id: `youtube:video:${videoId}`, url: `https://www.youtube.com/watch?v=${videoId}` };
  if (playlistId && /^[A-Za-z0-9_-]{10,100}$/.test(playlistId)) return { providerId: playlistId, kind: 'playlist', id: `youtube:playlist:${playlistId}`, url: `https://www.youtube.com/playlist?list=${playlistId}` };
  throw new Error('This link does not contain a valid YouTube video or playlist.');
}
// Saved data and imported backups cannot be trusted, so keep only values that have the expected shape.
export function cleanState(input) {
  if (!input || input.version !== 1 || typeof input.meta !== 'object' || !Array.isArray(input.youtube)) throw new Error('Choose a BailaCue web backup (version 1).');
  const out = emptyState();
  for (const [id, value] of Object.entries(input.meta || {}).slice(0, 10000)) {
    if (!/^(drive:|youtube:)/.test(id) || !value || typeof value !== 'object') continue;
    out.meta[id] = { ...cleanDetails(value), rating: rating(value.rating), favorite: value.favorite === true, notes: String(value.notes || '').slice(0, 10000), title: String(value.title || '').slice(0, 160), status: ['New', 'Practising', 'Learned'].includes(value.status) ? value.status : 'New', lastPractised: typeof value.lastPractised === 'string' ? value.lastPractised : null };
  }
  const seen = new Set();
  for (const v of input.youtube.slice(0, 1000)) {
    try {
      const parsed = parseYoutube(v.url);
      if (!['Salsa', 'Bachata'].includes(v.dance) || seen.has(parsed.id)) continue;
      seen.add(parsed.id);
      out.youtube.push({ ...parsed, provider: 'youtube', dance: v.dance, title: String(v.title || (parsed.kind === 'playlist' ? 'YouTube playlist' : 'YouTube video')).slice(0, 160), addedAt: String(v.addedAt || new Date().toISOString()) });
    } catch { /* Invalid external links are never restored. */ }
  }
  out.mixSize = clampMixCount(input.mixSize, 10000);
  out.queue = Array.isArray(input.queue) ? [...new Set(input.queue.filter(x => typeof x === 'string' && /^(drive:|youtube:)/.test(x)))].slice(0, 1000) : [];
  out.history = Array.isArray(input.history) ? input.history.filter(x => x && typeof x.id === 'string' && typeof x.at === 'string').slice(-1000).map(x => ({ id: x.id, at: x.at })) : [];
  out.theme = input.theme === 'dark' ? 'dark' : 'light';
  out.labels = cleanLabels(input.labels);
  out.googleClientId = /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(input.googleClientId || '') ? input.googleClientId : '';
  out.playerSize = clampPlayerWidth(input.playerSize);
  out.playerHeight = clampPlayerHeight(input.playerHeight);
  for (const dance of ['Salsa', 'Bachata']) out.numbering[dance] = Number.isSafeInteger(input.numbering?.[dance]) && input.numbering[dance] >= 0 ? input.numbering[dance] : 0;
  out.drive = Array.isArray(input.drive) ? input.drive.filter(v => v && v.provider === 'drive' && /^[A-Za-z0-9_-]{10,100}$/.test(v.providerId) && v.id === `drive:${v.providerId}` && SOURCES.some(s => s.dance === v.dance && s.folderId === v.folderId)).slice(0, 5000).map(v => ({ id: v.id, provider: 'drive', providerId: v.providerId, folderId: v.folderId, dance: v.dance, title: String(v.title || '').slice(0, 160), filename: String(v.filename || '').slice(0, 160), addedAt: String(v.addedAt || ''), updatedAt: String(v.updatedAt || ''), size: Number(v.size) || 0, duration: Number(v.duration) || null, width: Number(v.width) || null, height: Number(v.height) || null, mimeType: String(v.mimeType || 'video/mp4').slice(0, 60) })) : [];
  if (input.daily && typeof input.daily.day === 'string' && Array.isArray(input.daily.ids)) out.daily = { day: input.daily.day, ids: input.daily.ids.filter(x => typeof x === 'string').slice(0, 2) };
  return out;
}
/** @param {import('./types.js').Video} video @param {Record<string, import('./types.js').Metadata>} meta */
export function displayTitle(video, meta = {}, labels = []) {
  const details = meta[video.id] || {};
  const cleanText = value => String(value || '').trim().replace(/\s+/g, ' ');
  const seen = new Set();
  const styles = [...(details.danceStyles || []),
    ...[...(details.styleTimingIds || []), ...(details.labelIds || [])].map(id =>
      labels.find(label => label.id === id && ['Style', 'Style & timing'].includes(label.type))?.name)]
    .map(cleanText).filter(name => {
      const key = normalizeName(name);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const dateValue = video.updatedAt || video.addedAt || '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateValue);
  const date = match ? match[3] + match[2] + match[1].slice(-2) : '';
  // Styles already have human-readable names; the dance category is not a title section.
  const parts = [date, styles.join(', '), details.level].map(cleanText).filter(Boolean);
  // Never expose original Drive filenames, even when no descriptive metadata exists.
  return parts.join(' - ') || 'Video';
}
/** Recently opened videos are browser-local, never added to shared metadata. */
export function recordRecent(history, id, at = new Date().toISOString()) {
  const current = Array.isArray(history) ? history : [];
  if (typeof id !== 'string' || !/^(drive:[A-Za-z0-9_-]{10,100}|youtube:(?:video|playlist):[A-Za-z0-9_-]{10,100})$/.test(id)) return current;
  return [...current.filter(row => row && row.id !== id && typeof row.id === 'string' && typeof row.at === 'string'), { id, at }].slice(-50);
}
/** Newest first; old deleted sources and duplicate history records are ignored. */
export function recentOpenings(history, videoList, limit = 4) {
  const lookup = new Map(videoList.map(video => [video.id, video]));
  const seen = new Set();
  const output = [];
  for (const row of (Array.isArray(history) ? history : []).slice().reverse()) {
    if (!row || seen.has(row.id) || !lookup.has(row.id)) continue;
    seen.add(row.id); output.push(lookup.get(row.id));
    if (output.length >= limit) break;
  }
  return output;
}
/** Keep the selected video and its neighbours stable when editing a saved mix. */
export function moveQueueItem(queue, id, delta) {
  const output = Array.isArray(queue) ? [...queue] : [];
  const index = output.indexOf(id), target = index + delta;
  if (![-1, 1].includes(delta) || index < 0 || target < 0 || target >= output.length) return output;
  [output[index], output[target]] = [output[target], output[index]];
  return output;
}

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function hash(text) { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
/** @param {import('./types.js').Video[]} videos @param {Record<string, import('./types.js').Metadata>} meta @param {string} day @param {string[]} previous */
// Leftover: the website no longer has a page that shows daily picks.
export function dailyPicks(videos, meta, day, previous = []) {
  return ['Salsa', 'Bachata'].flatMap(dance => {
    let pool = videos.filter(v => v.dance === dance);
    const fresh = pool.filter(v => !previous.includes(v.id));
    if (fresh.length) pool = fresh;
    pool.sort((a, b) => (rating(meta[b.id]?.rating) || 0) - (rating(meta[a.id]?.rating) || 0) || hash(day + a.id) - hash(day + b.id));
    return pool[0] ? [pool[0].id] : [];
  });
}
/** @param {import('./types.js').Metadata} value */
function metadataCoverage(value = {}) {
  const hasText = key => typeof value[key] === 'string' && value[key].trim().length > 0;
  const hasItems = key => Array.isArray(value[key]) && value[key].length > 0;
  return [
    hasText('title'),
    hasText('level'),
    hasItems('styleTimingIds') || hasItems('danceStyles'),
    hasItems('moveIds') || hasItems('moves'),
    hasItems('artistIds'),
    hasItems('labelIds'),
    hasText('recordedAt'),
    hasText('event'),
    hasText('location'),
    hasText('notes'),
    hasItems('cues'),
  ].filter(Boolean).length;
}
/** @param {import('./types.js').Video[]} videos @param {Record<string, import('./types.js').Metadata>} meta */
// Order for a random mix: videos with the fewest details come first (so they get described),
// alternating between dances, random within each group.
export function practiceQueue(videos, meta, random = Math.random) {
  const groups = new Map();
  for (const video of videos) {
    const coverage = metadataCoverage(meta?.[video.id] || {});
    if (!groups.has(coverage)) groups.set(coverage, { Salsa: [], Bachata: [] });
    const pool = groups.get(coverage)[video.dance];
    if (pool) pool.push({ id: video.id, key: -Math.log(Math.max(0.000001, random())) });
  }
  const out = [];
  let nextDance = 'Salsa';
  for (const coverage of [...groups.keys()].sort((a, b) => a - b)) {
    const group = groups.get(coverage);
    for (const pool of Object.values(group)) pool.sort((a, b) => a.key - b.key);
    while (group.Salsa.length || group.Bachata.length) {
      const dance = group[nextDance].length ? nextDance : nextDance === 'Salsa' ? 'Bachata' : 'Salsa';
      out.push(group[dance].shift().id);
      nextDance = dance === 'Salsa' ? 'Bachata' : 'Salsa';
    }
  }
  return out;
}
/** @param {import('./types.js').Video[]} videos @param {Record<string, import('./types.js').Metadata>} meta @param {import('./types.js').Filters} filters @param {import('./types.js').Label[]} labels */
export function filterVideos(videos, meta, filters, labels = []) {
  const query = (filters.query || '').toLocaleLowerCase().trim();
  const out = videos.filter(v => {
    const m = meta[v.id] || {};
    return (!filters.dance || filters.dance === 'All' || v.dance === filters.dance)
      && (!filters.provider || filters.provider === 'all' || v.provider === filters.provider)
      && (!filters.favorite || m.favorite)
      && (!filters.rating || (filters.rating === 'unrated' ? !rating(m.rating) : rating(m.rating) === Number(filters.rating)))
      && (!filters.labelIds?.length || filters.labelIds.every(id => m.labelIds?.includes(id)))
      && (!filters.artistIds?.length || filters.artistIds.some(id => m.artistIds?.includes(id)))
      && (!filters.level || (filters.level === '__unset__' ? !m.level : m.level === filters.level))
      && (!filters.moves?.length || filters.moves.some(id => m.moveIds?.includes(id) || m.labelIds?.includes(id)))
      && (!filters.danceStyles?.length || filters.danceStyles.some(id => m.styleTimingIds?.includes(id) || m.labelIds?.includes(id)))
       && (!filters.positions?.length || filters.positions.some(id => m.labelIds?.includes(id)))
       && (!filters.techniques?.length || filters.techniques.some(id => m.labelIds?.includes(id)))
       && (!filters.musicality?.length || filters.musicality.some(id => m.labelIds?.includes(id)))
      && (!query || `${displayTitle(v, meta, labels)} ${m.notes || ''} ${m.event || ''} ${m.location || ''} ${[...(m.moves || []), ...(m.danceStyles || []), ...labels.filter(l => [...(m.moveIds || []), ...(m.styleTimingIds || []), ...(m.artistIds || []), ...(m.labelIds || [])].includes(l.id)).map(l => l.name)].join(' ')}`.toLocaleLowerCase().includes(query));
  });
  const title = v => displayTitle(v, meta, labels);
  const byTitle = (a, b) => title(a).localeCompare(title(b), undefined, { numeric: true });
  const byNumber = (a, b, get, ascending = true) => {
    const x = Number(get(a)), y = Number(get(b));
    const hasX = Number.isFinite(x) && x > 0, hasY = Number.isFinite(y) && y > 0;
    if (!hasX || !hasY) return hasX === hasY ? 0 : hasX ? -1 : 1;
    return (x - y) * (ascending ? 1 : -1);
  };
  const levelRank = v => ({ Basic: 1, Intermediate: 2, Advanced: 3 })[meta[v.id]?.level] || 0;
  const sort = filters.sort || 'title';
  return out.sort((a, b) => {
    let order = 0;
    if (sort === 'random') order = hash(String(filters.randomSeed ?? 0) + ':' + a.id) - hash(String(filters.randomSeed ?? 0) + ':' + b.id);
    else if (sort === 'recent') order = (b.addedAt || '').localeCompare(a.addedAt || '');
    else if (sort === 'oldest') order = (a.addedAt || '').localeCompare(b.addedAt || '');
    else if (sort === 'updated-new') order = (b.updatedAt || '').localeCompare(a.updatedAt || '');
    else if (sort === 'title-desc') order = -byTitle(a, b);
    else if (sort === 'dance-asc') order = a.dance.localeCompare(b.dance);
    else if (sort === 'dance-desc') order = b.dance.localeCompare(a.dance);
    else if (sort === 'level-asc' || sort === 'level-desc') order = byNumber(a, b, levelRank, sort === 'level-asc');
    else if (sort === 'rating-high' || sort === 'rating-low') order = byNumber(a, b, v => rating(meta[v.id]?.rating), sort === 'rating-low');
    else if (sort === 'duration-short' || sort === 'duration-long') order = byNumber(a, b, v => v.duration, sort === 'duration-short');
    else if (sort === 'size-small' || sort === 'size-large') order = byNumber(a, b, v => v.size, sort === 'size-small');
    else if (sort === 'moves-most') order = ((meta[b.id]?.moveIds?.length || 0) + (meta[b.id]?.moves?.length || 0)) - ((meta[a.id]?.moveIds?.length || 0) + (meta[a.id]?.moves?.length || 0));
    else order = byTitle(a, b);
    return order || byTitle(a, b) || a.id.localeCompare(b.id);
  });
}
/** @param {import('./types.js').Video} video */
export function embedUrl(video) {
  if (video.provider === 'drive' && /^[A-Za-z0-9_-]{10,100}$/.test(video.providerId)) return `https://drive.google.com/file/d/${video.providerId}/preview`;
  const parsed = parseYoutube(video.url);
  return parsed.kind === 'playlist' ? `https://www.youtube-nocookie.com/embed/videoseries?list=${parsed.providerId}&rel=0` : `https://www.youtube-nocookie.com/embed/${parsed.providerId}?rel=0`;
}
