import catalogue from '../../catalogue.json' with { type: 'json' };
import publicConfig from '../../public-config.json' with { type: 'json' };
import { presignR2, r2Config } from '../../r2-storage.mjs';

const FOLDERS = Object.freeze({ Salsa: '1lVR5Pc-6SupJOfLIhcRE-oo69FUDM5Sm', Bachata: '17CFKIazhQJTGXvlHP5sa1mqlvu9p-2i1' });
const QUALITIES = new Set(['360p', '720p', '1080p']);
const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
const error = (status, message) => json({ error: message }, status);

export function createR2UploadHandler({ catalogue: library = catalogue, publicConfig: config = publicConfig, fetcher = fetch, env }) {
  const supabase = config.supabaseUrl, key = config.supabasePublishableKey;
  async function owner(request) {
    const bearer = request.headers.get('Authorization') || '';
    if (!/^Bearer [A-Za-z0-9._~-]+$/.test(bearer)) return false;
    const userResponse = await fetcher(`${supabase}/auth/v1/user`, { headers: { apikey: key, Authorization: bearer }, cache: 'no-store' });
    if (!userResponse.ok) return false;
    const user = await userResponse.json();
    if (!/^[0-9a-f-]{36}$/i.test(user?.id || '')) return false;
    const adminResponse = await fetcher(`${supabase}/rest/v1/bailacue_web_admins?select=user_id&user_id=eq.${encodeURIComponent(user.id)}`, { headers: { apikey: key, Authorization: bearer }, cache: 'no-store' });
    if (!adminResponse.ok) return false;
    return (await adminResponse.json()).some(row => row.user_id === user.id);
  }
  async function knownSource(videoId) {
    const local = library.videos.find(item => item.id === videoId);
    if (local) return local;
    const encoded = encodeURIComponent('drive:drive:' + videoId);
    const response = await fetcher(`${supabase}/rest/v1/bailacue_web_content?select=payload&key=eq.${encoded}`, {
      headers: { apikey: key }, cache: 'no-store', signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    return (await response.json())?.[0]?.payload || null;
  }
  return async request => {
    if (request.method !== 'POST') return error(405, 'Method not allowed.');
    const url = new URL(request.url);
    if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return error(403, 'Cross-site upload signing is not permitted.');
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return error(415, 'Expected JSON request.');
    const text = await request.text();
    if (text.length > 4096) return error(413, 'Request is too large.');
    let body;
    try { body = JSON.parse(text); } catch { return error(400, 'Invalid request.'); }
    const storage = r2Config(env);
    if (!storage) return error(503, 'R2 credentials are not configured.');
    try { if (!await owner(request)) return error(403, 'An authorized BailaCue administrator is required.'); }
    catch { return error(503, 'Administrator verification is unavailable.'); }
    const videoId = body?.videoId;
    if (!/^drive:[A-Za-z0-9_-]{10,100}$/.test(videoId || '') || !QUALITIES.has(body?.quality) ||
        !Number.isSafeInteger(body?.size) || body.size < 1024 || body.size > 2 * 1024 * 1024 * 1024 ||
        typeof body?.filename !== 'string' || !/^[A-Za-z0-9_.()-]{1,190}\.mp4$/i.test(body.filename)) {
      return error(400, 'Invalid video, quality, size, or MP4 filename.');
    }
    let source;
    try { source = await knownSource(videoId.slice(6)); }
    catch { return error(503, 'Could not confirm the original video.'); }
    if (!source || source.provider !== 'drive' || source.id !== videoId ||
        source.providerId !== videoId.slice(6) || !FOLDERS[source.dance] ||
        (source.folderId && source.folderId !== FOLDERS[source.dance])) return error(404, 'Select a published BailaCue original.');
    const objectKey = `v1/${source.dance.toLowerCase()}/${source.providerId}/${body.quality}/${body.filename}`;
    try {
      return json({ key: objectKey, uploadUrl: presignR2({ method: 'PUT', key: objectKey, contentType: 'video/mp4', expires: 300, config: storage }) }, 201);
    } catch { return error(503, 'Could not prepare an R2 upload.'); }
  };
}
