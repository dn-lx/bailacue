import catalogue from '../../catalogue.json' with { type: 'json' };
import publicConfig from '../../public-config.json' with { type: 'json' };
import { parseOptimizedManifest, renditions } from '../../optimized-delivery.mjs';
import { presignR2, r2Config } from '../../r2-storage.mjs';

let cachedManifest = null, expiresAt = 0;
async function manifest() {
  if (!publicConfig.supabaseUrl || !publicConfig.supabasePublishableKey) return null;
  if (Date.now() >= expiresAt) {
    cachedManifest = null;
    expiresAt = Date.now() + 15000;
    try {
      const key = encodeURIComponent('optimized:manifest');
      const response = await fetch(`${publicConfig.supabaseUrl}/rest/v1/bailacue_web_content?key=eq.${key}&select=payload`, {
        headers: { apikey: publicConfig.supabasePublishableKey }, cache: 'no-store', signal: AbortSignal.timeout(6000),
      });
      if (response.ok) {
        const rows = await response.json();
        cachedManifest = parseOptimizedManifest(rows?.[0]?.payload);
        expiresAt = Date.now() + 45000;
      }
    } catch { /* Fail closed until the next refresh. */ }
  }
  return cachedManifest;
}
export default async function handler(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed.', { status: 405 });
  const url = new URL(request.url);
  const key = url.searchParams.get('key') || '';
  if (url.searchParams.size !== 1 || key.length > 1024) return new Response('Video not found.', { status: 404 });
  const parsed = await manifest();
  const entry = parsed?.entries.find(item => renditions(item).some(copy => copy.r2Key === key));
  const rendition = entry && renditions(entry).find(copy => copy.r2Key === key);
  if (!entry || !rendition || !catalogue.videos.some(video => video.id === entry.sourceId && video.dance === entry.dance) &&
      !/^drive:[A-Za-z0-9_-]{10,100}$/.test(entry.sourceId)) return new Response('Video not found.', { status: 404 });
  const storage = r2Config(name => Netlify.env.get(name));
  if (!storage) return new Response('R2 credentials are not configured.', { status: 503 });
  try {
    const signed = presignR2({ method: request.method, key, expires: 60, config: storage });
    return new Response(null, { status: 307, headers: { Location: signed, 'Cache-Control': 'private, no-store' } });
  } catch { return new Response('Could not prepare R2 playback.', { status: 503 }); }
}
export const config = { path: '/api/r2-video' };
