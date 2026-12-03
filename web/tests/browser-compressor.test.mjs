import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { compressionSize, pendingCopies, renderBrowserCompressor, uploadR2Copy } from '../browser-compressor.mjs';
import { DriveConnection } from '../drive.mjs';
import { COMPRESSED_FOLDERS, QUALITIES } from '../optimized-delivery.mjs';

const original = {
  id: 'drive:originalClip01', providerId: 'originalClip01', provider: 'drive',
  filename: '0072.mp4', dance: 'Salsa', folderId: '1lVR5Pc-6SupJOfLIhcRE-oo69FUDM5Sm',
  width: 1920, height: 1080, size: 180 * 1024 ** 2, duration: 690,
};

test('R2 copies are published only after a successful size-verified upload', async () => {
  const signed = { uploadUrl: 'https://r2.test/upload', headUrl: 'https://r2.test/head', key: 'v1/test' };
  const file = new File(['video data'], 'test.mp4', { type: 'video/mp4' });
  const requests = [];
  const fetcher = async (url, options) => {
    requests.push([url, options.method]);
    return new Response(null, { status: 200, headers: { 'content-length': String(file.size) } });
  };
  assert.deepEqual(await uploadR2Copy(signed, file, '720p', undefined, fetcher),
    { r2Key: signed.key, filename: file.name, size: file.size });
  assert.deepEqual(requests, [[signed.uploadUrl, 'PUT'], [signed.headUrl, 'HEAD']]);
  await assert.rejects(uploadR2Copy(signed, file, '720p', undefined, async (_url, options) =>
    new Response(null, { status: 200, headers: { 'content-length': options.method === 'HEAD' ? '1' : String(file.size) } })), /could not verify/);
});

test('resolution profiles preserve aspect ratio and upscale Originals to requested qualities', () => {
  assert.deepEqual(compressionSize(1080, 1920, '1080p'), { width: 1080, height: 1920 });
  assert.deepEqual(compressionSize(320, 240, '360p'), { width: 480, height: 360 });
  assert.deepEqual(compressionSize(1280, 720, '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(pendingCopies(original, { renditions: [{ quality: '720p', r2Key: 'existing' }] }), ['360p', '1080p']);
  assert.deepEqual(pendingCopies(original, { renditions: [{ quality: '720p', driveId: 'legacy' }] }), QUALITIES);
});

test('Drive copy naming is simple and older names are recovered by original ID and quality', async () => {
  const connection = new DriveConnection();
  let files = [];
  connection.request = async url => {
    const q = new URL(url).searchParams.get('q');
    assert.match(q, /name = '0072-720p.mp4'/);
    assert.match(q, /bailacueSourceId' and value='originalClip01'/);
    return Response.json({ files });
  };
  assert.equal((await connection.browserCopy(original, '720p')).name, '0072-720p.mp4');
  files = [{ id: 'existingCopy01', name: 'bailacue-browser-originalClip01-720p.mp4', size: '2048',
    mimeType: 'video/mp4', appProperties: { bailacueSourceId: original.providerId, bailacueQuality: '720p', bailacuePreset: 'h264-aac-ladder-v2' } }];
  assert.equal((await connection.browserCopy(original, '720p')).existing.providerId, 'existingCopy01');
  files = [{ name: '0072-720p.mp4' }];
  assert.equal((await connection.browserCopy(original, '720p')).name, '0072-originalClip01-720p.mp4');
});

function fixture(files, beforeCopy = () => {}, r2Available = true, initialManifest = undefined) {
  const { window } = new JSDOM('<section hidden></section>');
  const panel = window.document.querySelector('section');
  const calls = [], registered = [];
  let manifest = initialManifest;
  const ctx = {
    admin: { isAdmin: true, readContent: async () => manifest ? [{ key: 'optimized:manifest', payload: manifest }] : [],
      presignR2Upload: async (video, quality, filename) => {
        calls.push([video.id, quality]); beforeCopy(quality);
        return { key: `v1/${video.dance.toLowerCase()}/${video.providerId}/${quality}/${filename}` };
      } },
    connection: { connected: true, list: async dance => ({ videos: files.filter(video => video.dance === dance) }),
      uploadBrowserCopy: async () => { throw new Error('Compressed files must not be uploaded to Drive'); } },
    videos: () => [],
    optimizedFor: video => manifest?.entries.find(entry => entry.sourceId === video.id),
    ensureDriveOriginal: async video => registered.push(video.id),
    publishOptimizedManifest: async value => { manifest = value; },
  };
  const operations = {
    openSource: async () => ({ width: 1920, height: 1080, close: async () => {} }),
    encode: async (_source, _quality, filename) => ({ file: new File([new Uint8Array(2048)], filename), remove: async () => {} }),
    uploadR2Copy: async (signed, file) => ({ r2Key: signed.key, filename: file.name, size: file.size }),
  };
  if (!r2Available) delete ctx.admin.presignR2Upload;
  renderBrowserCompressor(panel, ctx, operations);
  return { window, panel, calls, registered, manifest: () => manifest };
}

test('compression never falls back to Drive when R2 is unavailable', async () => {
  const f = fixture([original], () => {}, false);
  await f.panel.querySelector('#browser-compress-start').onclick();
  assert.match(f.panel.querySelector('[role=status]').textContent, /Cloudflare R2 upload is unavailable/);
  assert.equal(f.calls.length, 0);
  assert.equal(f.manifest(), undefined);
});

test('Start compression replaces a Drive-only rendition with an R2 copy', async () => {
  const { OPTIMIZED_ROOT, OPTIMIZED_PRESET } = await import('../optimized-delivery.mjs');
  const initial = { version: 2, rootFolderId: OPTIMIZED_ROOT, preset: OPTIMIZED_PRESET, entries: [{
    sourceId: original.id, dance: 'Salsa', renditions: [
      { quality: '360p', driveId: 'legacyCopy123', folderId: COMPRESSED_FOLDERS.Salsa, filename: '0072-360p.mp4', size: 2048 },
      ...['720p', '1080p'].map(quality => ({ quality, r2Key: `v1/salsa/${original.providerId}/${quality}/0072-${quality}.mp4`, filename: `0072-${quality}.mp4`, size: 2048 })),
    ],
  }] };
  const f = fixture([original], () => {}, true, initial);
  await f.panel.querySelector('#browser-compress-start').onclick();
  assert.deepEqual(f.calls, [[original.id, '360p']]);
  assert.ok(f.manifest().entries[0].renditions.every(copy => copy.r2Key));
});

test('missing copies can be created per video even when catalogue dimensions are absent', async () => {
  const unknownSize = { ...original, width: 0, height: 0 };
  assert.deepEqual(pendingCopies(unknownSize, null), QUALITIES);
  const f = fixture([unknownSize]);
  await new Promise(resolve => setImmediate(resolve));
  const create = f.panel.querySelector('.compress-create-button');
  assert.ok(create, 'the missing video row offers a direct create action');
  assert.match(create.textContent, /360p, 720p, 1080p/);
  create.click();
  for (let i = 0; i < 10 && f.calls.length < 3; i++) await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.calls.map(([, quality]) => quality), QUALITIES);
  assert.deepEqual(f.registered, [unknownSize.id]);
});

test('all-video batch includes uncatalogued, long, large originals and resumes without duplicates', async () => {
  const f = fixture([original]);
  const start = f.panel.querySelector('#browser-compress-start');
  await start.onclick();
  assert.deepEqual(f.registered, [original.id]);
  assert.deepEqual(f.manifest().entries[0].renditions.map(item => item.quality), QUALITIES);
  assert.equal(f.manifest().entries[0].sourceId, original.id);
  await start.onclick();
  assert.equal(f.calls.length, 3);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(f.panel.querySelector('#browser-compress-pending').textContent, /All videos have/);
});

test('upload notification starts a batch for the uploaded original only', async () => {
  const old = { ...original, id: 'drive:olderOriginal01', providerId: 'olderOriginal01' };
  const f = fixture([old, original]);
  f.panel.dispatchEvent(new f.window.CustomEvent('bailacue-uploaded', { detail: [original] }));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.registered, [original.id]);
  assert.deepEqual(f.calls.map(([id]) => id), [original.id, original.id, original.id]);
});


test('one failed rendition leaves the others published and retries only the missing one', async () => {
  let failing = true;
  const f = fixture([original], quality => {
    if (failing && quality === '720p') throw new Error('temporary upload failure');
  });
  const start = f.panel.querySelector('#browser-compress-start');
  await start.onclick();
  assert.deepEqual(f.manifest().entries[0].renditions.map(item => item.quality), ['360p', '1080p']);
  assert.match(f.panel.querySelector('[role=status]').textContent, /temporary upload failure/);
  failing = false;
  await start.onclick();
  assert.deepEqual(f.calls.map(([, quality]) => quality), ['360p', '720p', '1080p', '720p']);
  assert.equal(f.manifest().entries[0].renditions.length, 3);
});
