// Screens mostly for the owner: the label picker, the label manager page and the upload page.
// Used by app.js, which passes in the data and helpers as "ctx".
import { createPhotosSession, selectedPhotosVideos, endPhotosSession } from './photos-picker.mjs';
import { renderBrowserCompressor } from './browser-compressor.mjs';
import { createLabel, isArtistType, normalizeName, nextNumber, numberedName } from './studio-model.mjs';
import { escapeHtml as esc } from './html.mjs';
import { labelPicker, labelTypeName } from './label-ui.mjs';

let photosSession;
let photosImporting = false;
const uploadSession = { files: [], jobs: new Map(), running: false, controller: null, styleTimingIds: [], moveIds: [], techniqueIds: [], positionIds: [], musicalityIds: [], videoTypeIds: [], artistIds: [], titles: new Map(), level: '', dance: 'Salsa', recordedAt: '', event: '', location: '', notes: '' };
// app.js uses this to stop you leaving the page in the middle of an upload.
export function uploadRunning() { return uploadSession.running; }
// The Upload page: queue files (or Google Photos picks), upload them to Drive, then save their details.
export function renderUpload(page, ctx) {
  const connection = ctx.connection;
  page.innerHTML = `<div class="page-heading"><div><h1>Add videos</h1></div></div><section class="upload-connect-section" aria-label="Google Drive connection"><section class="connection-card"><span class="eyebrow">GOOGLE DRIVE</span><h2>${connection.connected ? 'Connected' : 'Not connected'}</h2><button class="button ${connection.connected ? 'subtle' : 'primary'}" id="connect-google">${connection.connected ? 'Reconnect Google' : 'Connect Google'}</button><p id="connection-status" role="status" class="helper-text">${connection.connected ? 'Ready to upload. Connection saved securely.' : (connection.connectionError || 'Connect Google Drive to upload.')}</p></section></section><h2 class="upload-section-heading">Upload videos</h2><div class="upload-layout"><section class="upload-main"><label class="drop-zone" id="drop-zone"><span class="upload-mark" aria-hidden="true">↑</span><strong>Choose videos</strong><span>Photos or Files · select multiple</span><input id="upload-files" type="file" accept="video/*,.mkv,.avi,.m4v" multiple></label><div class="upload-actions"><button class="button subtle" type="button" id="google-photos-start">Choose from Google Photos</button></div><p class="helper-text" id="google-photos-status" role="status"></p><div class="upload-list" id="upload-list"></div><section class="editor-panel upload-details" aria-labelledby="upload-details-heading"><h2 id="upload-details-heading">Video details</h2><p class="helper-text">These details apply to every selected video. Add a different title in each video row.</p><div class="form-columns"><label class="field"><span class="field-label">Destination</span><select id="upload-dance"><option>Salsa</option><option>Bachata</option></select></label><label class="field level-field"><span class="field-label">Level</span><select id="upload-level"><option value="">Choose a level</option><option>Basic</option><option>Intermediate</option><option>Advanced</option></select></label></div><div class="form-columns"><div id="upload-styles"></div><div id="upload-moves"></div></div><div class="form-columns"><div id="upload-artists"></div><div id="upload-positions"></div></div><div class="form-columns"><div id="upload-musicality"></div><div id="upload-video-types"></div></div><div class="form-columns"><label class="field"><span class="field-label">Recorded on</span><input type="date" id="upload-recorded"></label><label class="field"><span class="field-label">Event / class</span><input id="upload-event" maxlength="160" placeholder="e.g. Thursday partnerwork"></label></div><div class="form-columns"><label class="field"><span class="field-label">Location</span><input id="upload-location" maxlength="160" placeholder="Studio or city"></label></div><label class="field"><span class="field-label">Practice notes</span><textarea id="upload-notes" rows="3" maxlength="10000" placeholder="What clicked? What will you try next?"></textarea></label></section><p class="form-error" id="upload-error" role="alert"></p><div class="upload-actions"><button class="button primary" id="upload-start">Upload to Drive</button><button class="button subtle" id="upload-pause" disabled>Pause upload</button></div><progress id="upload-progress" value="0" max="100" aria-label="Upload progress"></progress><p id="upload-status" class="helper-text" role="status">Choose videos to get started. Nothing uploads until you press Upload.</p></section></div><section id="browser-compression" aria-labelledby="browser-compress-title" hidden></section>`;
  async function connectGoogle() {
    try {
      await connection.connect();
      renderUpload(page, ctx);
    } catch (error) {
      page.querySelector('#connection-status').textContent = error.message;
      throw error;
    }
  }
  renderBrowserCompressor(page.querySelector('#browser-compression'), ctx);
  const fileInput = page.querySelector('#upload-files'), danceInput = page.querySelector('#upload-dance'), status = page.querySelector('#upload-status');
  danceInput.value = uploadSession.dance;
  const levelInput = page.querySelector('#upload-level');
  levelInput.value = uploadSession.level;
  for (const [selector, key] of [['#upload-recorded','recordedAt'],['#upload-event','event'],['#upload-location','location'],['#upload-notes','notes']]) {
    const input = page.querySelector(selector);
    input.value = uploadSession[key];
    input.oninput = () => uploadSession[key] = input.value;
  }
  levelInput.onchange = () => uploadSession.level = levelInput.value;
  for (const key of ['styleTimingIds','moveIds','techniqueIds','positionIds','musicalityIds','videoTypeIds','artistIds']) {
    uploadSession[key] = (uploadSession[key] || []).filter(id => ctx.state().labels.some(label => label.id === id));
  }
  const makeLabel = (name, type, dance) => {
    const previous = ctx.state().labels.length;
    try {
      const label = createLabel(ctx.state().labels, name, type, dance);
      if (ctx.save() === false) throw new Error('The label could not be saved.');
      return label;
    } catch (error) {
      if (ctx.state().labels.length > previous) ctx.state().labels.splice(previous);
      ctx.toast(error.message);
      return null;
    }
  };
  function mountUploadPickers() {
    const mount = (selector, title, types, key, createType = types[0], onChange = ids => uploadSession[key] = ids) => labelPicker(page.querySelector(selector), {
      title, labels: () => ctx.state().labels.filter(label => types.includes(label.type)), selected: uploadSession[key], allowCreate: true, createType, dance: danceInput.value, onChange, onCreate: makeLabel
    });
    mount('#upload-styles', 'Styles', ['Style & timing', 'Style'], 'styleTimingIds', 'Style');
    labelPicker(page.querySelector('#upload-moves'), { title: 'Moves/Technique', labels: () => ctx.state().labels.filter(label => ['Moves','Technique'].includes(label.type)), selected: [...uploadSession.moveIds, ...uploadSession.techniqueIds], allowCreate: true, createType: 'Moves', dance: danceInput.value, onCreate: makeLabel, onChange: ids => {
      const selected = new Set(ids), items = ctx.state().labels.filter(label => selected.has(label.id));
      uploadSession.moveIds = items.filter(label => label.type === 'Moves').map(label => label.id);
      uploadSession.techniqueIds = items.filter(label => label.type === 'Technique').map(label => label.id);
    } });
    labelPicker(page.querySelector('#upload-artists'), { title: 'Artists & teachers', labels: () => ctx.state().labels, selected: uploadSession.artistIds, allowCreate: true, artists: true, dance: danceInput.value, onChange: ids => uploadSession.artistIds = ids, onCreate: makeLabel });
    mount('#upload-positions', 'Positions', ['Position'], 'positionIds');
    mount('#upload-musicality', 'Musicality', ['Musicality'], 'musicalityIds');
    mount('#upload-video-types', 'Video type', ['Video type'], 'videoTypeIds');
  }
  mountUploadPickers();
  let liveNumberDance = null, liveNextNumber = null;
  async function verifyDriveNumber() {
    if (!connection.connected) { liveNumberDance = null; liveNextNumber = null; renderFiles(); return; }
    const dance = danceInput.value;
    const listing = await connection.list(dance);
    if (!page.isConnected || dance !== danceInput.value) return;
    liveNumberDance = dance;
    liveNextNumber = nextNumber(listing.files.map(file => file.name));
    ctx.state().drive = [...ctx.state().drive.filter(v => v.dance !== dance), ...listing.videos];
    renderFiles();
    status.textContent = `Next ${dance} number verified from Google Drive: ${String(liveNextNumber).padStart(4, '0')}.`;
  }
  function renderFiles() {
    let next = liveNumberDance === danceInput.value ? liveNextNumber : null;
    const example = page.querySelector('.number-example'); if (example) example.textContent = next == null ? 'Check Drive' : `${String(next).padStart(4, '0')}`;
    page.querySelector('#upload-list').innerHTML = uploadSession.files.map((file, index) => {
      const job = uploadSession.jobs.get(file), proposed = job?.name || (next == null ? 'Number assigned on upload' : numberedName(next++, file.name));
      const state = job?.completed ? 'Uploaded to Drive' : job?.error ? `Needs retry: ${job.error}` : job?.status === 'uploading' ? 'Uploading…' : job?.session ? 'Paused; ready to resume' : 'Ready to upload';
      const canRemove = !job?.completed && !job?.session;
      const customTitle = uploadSession.titles.get(file) || '';
      return `<article class="upload-file${job?.error ? ' has-error' : ''}"><span class="file-number">${esc(proposed)}</span><div class="upload-file-main"><strong>${esc(file.name)}</strong><small>${(file.size / 1048576).toFixed(1)} MB · ${esc(state)}</small><label class="upload-title-field"><span>Video title <small>(optional)</small></span><input type="text" maxlength="160" data-upload-title="${index}" aria-label="Video title for ${esc(file.name)}" placeholder="Give this move a name" value="${esc(customTitle)}" ${uploadSession.running || job?.completed ? 'disabled' : ''}></label></div><div class="upload-file-actions"><button type="button" class="text-button" data-preview="${index}">Preview</button>${job?.error ? `<button type="button" class="text-button" data-retry-file="${index}">Retry</button>` : ''}${canRemove ? `<button type="button" class="text-button" data-remove-file="${index}">Remove</button>` : ''}</div></article>`;
    }).join('');
    page.querySelectorAll('[data-upload-title]').forEach(input => input.addEventListener('input', () => {
      const file = uploadSession.files[Number(input.dataset.uploadTitle)];
      if (file) uploadSession.titles.set(file, input.value);
    }));
    page.querySelectorAll('[data-preview]').forEach(button => button.addEventListener('click', () => ctx.preview(uploadSession.files[Number(button.dataset.preview)])));
    page.querySelectorAll('[data-remove-file]').forEach(button => button.addEventListener('click', () => {
      const index = Number(button.dataset.removeFile), [file] = uploadSession.files.splice(index, 1);
      if (file) { uploadSession.jobs.delete(file); uploadSession.titles.delete(file); }
      renderFiles();
    }));
    page.querySelectorAll('[data-retry-file]').forEach(button => button.addEventListener('click', () => {
      void uploadFiles([uploadSession.files[Number(button.dataset.retryFile)]]);
    }));
    const pending = uploadSession.files.filter(file => !uploadSession.jobs.get(file)?.completed).length;
    const failed = uploadSession.files.some(file => uploadSession.jobs.get(file)?.error);
    const start = page.querySelector('#upload-start');
    start.disabled = uploadSession.running || photosImporting || pending === 0;
    start.textContent = uploadSession.running ? 'Uploading…' : pending === 0 && uploadSession.files.length ? 'All selected videos uploaded' : failed ? 'Retry remaining uploads' : 'Upload to Drive';
    page.querySelector('#upload-pause').disabled = !uploadSession.running;
    for (const selector of ['#connect-google', '#google-photos-start', '#refresh-drive', '#upload-replan', '[data-preview]', '[data-upload-title]', '[data-remove-file]', '[data-retry-file]']) page.querySelectorAll(selector).forEach(button => button.disabled = uploadSession.running || photosImporting);
    danceInput.disabled = uploadSession.running || [...uploadSession.jobs.values()].some(job => job.session || job.completed);
  }
  function addQueueFiles(files) {
    const existing = new Set(uploadSession.files.map(file => `${file.name}:${file.size}:${file.lastModified}`));
    const added = [], rejected = [];
    for (const file of files) {
      try {
        numberedName(1, file.name);
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (!existing.has(key)) { existing.add(key); added.push(file); }
      } catch (error) { rejected.push(`${file.name}: ${error.message}`); }
    }
    uploadSession.files.push(...added);
    const error = page.querySelector('#upload-error');
    error.textContent = rejected.length ? `Skipped unsupported file${rejected.length === 1 ? '' : 's'}: ${rejected.join(' · ')}` : '';
    if (added.length) status.textContent = `${added.length} video${added.length === 1 ? '' : 's'} added. Review the destination and details.`;
    else if (!rejected.length) status.textContent = 'Those videos are already in the upload list.';
    renderFiles();
    return added.length;
  }
  if (connection.connected) void verifyDriveNumber().catch(error => { status.textContent = `Could not check Drive numbering: ${error.message}`; });
  fileInput.addEventListener('change', () => {
    if (uploadSession.running) return;
    addQueueFiles([...fileInput.files]);
    fileInput.value = '';
  });
  const photosStart = page.querySelector('#google-photos-start');
  const photosStatus = page.querySelector('#google-photos-status');
  let photosPending = false;
  let photosPickerTab = null;
  let photosPollTimer = null;
  function stopPhotosPolling() { if (photosPollTimer) clearInterval(photosPollTimer); photosPollTimer = null; }
  async function importPhotosOnReturn() {
    if (!page.isConnected || !photosPending || !photosSession || photosImporting || uploadSession.running) return;
    photosImporting = true;
    photosStatus.textContent = 'Checking selected videos…';
    renderFiles();
    const session = photosSession;
    try {
      const count = await selectedPhotosVideos(session, file => {
        addQueueFiles([file]);
        photosStatus.textContent = 'Adding selected videos…';
      });
      photosPending = false;
      photosSession = null;
      stopPhotosPolling();
      if (photosPickerTab && !photosPickerTab.closed) photosPickerTab.close();
      photosPickerTab = null;
      photosStatus.textContent = count ? `${count} video${count === 1 ? '' : 's'} ready to upload.` : 'No videos selected.';
      void endPhotosSession(session);
    } catch (error) {
      photosStatus.textContent = /Finish selecting your videos/.test(error.message)
        ? 'Select videos and tap Done in Google Photos, then return here.'
        : error.message;
      if (!/Finish selecting your videos/.test(error.message)) { photosPending = false; stopPhotosPolling(); }
    } finally {
      photosImporting = false;
      renderFiles();
    }
  }
  window.addEventListener('focus', () => { if (page.isConnected) void importPhotosOnReturn(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && page.isConnected) void importPhotosOnReturn(); });
  photosStart.onclick = async () => {
    if (photosPending && photosSession) {
      if (!photosPickerTab || photosPickerTab.closed) photosPickerTab = window.open(photosSession.url, '_blank');
      else photosPickerTab.focus();
      return;
    }
    // Open a blank tab synchronously so iOS Safari/Chrome does not block
    // the Photos picker after the asynchronous Google authorization request.
    const pickerTab = window.open('about:blank', '_blank');
    photosPickerTab = pickerTab;
    photosStart.disabled = true;
    photosStatus.textContent = 'Connecting to Google Photos…';
    try {
      const session = await createPhotosSession(connection);
      if (photosSession) void endPhotosSession(photosSession);
      photosSession = session;
      photosPending = true;
      photosStatus.textContent = 'Select videos, tap Done, then return here. They will be added automatically.';
      if (pickerTab && !pickerTab.closed) {
        pickerTab.location.replace(session.url);
        stopPhotosPolling();
        photosPollTimer = setInterval(() => { if (page.isConnected && photosPending && !photosImporting) void importPhotosOnReturn(); }, 2500);
      } else photosStatus.textContent = 'Your browser blocked the picker tab. Allow pop-ups, then tap Choose from Google Photos again.';
    } catch (error) {
      pickerTab?.close();
      photosPickerTab = null;
      stopPhotosPolling();
      photosStatus.textContent = error.message;
    } finally {
      photosStart.disabled = uploadSession.running;
    }
  };
  danceInput.onchange = () => { uploadSession.dance = danceInput.value; liveNumberDance = null; liveNextNumber = null; mountUploadPickers(); renderFiles(); void verifyDriveNumber().catch(error => { status.textContent = `Could not check Drive numbering: ${error.message}`; }); };
  page.querySelector('#connect-google').onclick = async () => {
    try { await connectGoogle(); } catch { /* Connection status already shows the reason. */ }
  };
  page.querySelector('#upload-pause').onclick = () => uploadSession.controller?.abort();
  async function uploadFiles(targetFiles = uploadSession.files) {
    if (!connection.connected) { page.querySelector('#upload-error').textContent = 'Connect Google before uploading. You can preview selected videos now.'; return; }
    if (!targetFiles.length || uploadSession.running || photosImporting) return;
    const targets = targetFiles.filter(file => uploadSession.files.includes(file) && !uploadSession.jobs.get(file)?.completed);
    if (!targets.length) return;
    const dance = danceInput.value;
    const details = { level: uploadSession.level || null, styleTimingIds: [...uploadSession.styleTimingIds], moveIds: [...uploadSession.moveIds], labelIds: [...uploadSession.techniqueIds, ...uploadSession.positionIds, ...uploadSession.musicalityIds, ...uploadSession.videoTypeIds], artistIds: [...uploadSession.artistIds], recordedAt: uploadSession.recordedAt, event: uploadSession.event, location: uploadSession.location, notes: uploadSession.notes };
    uploadSession.running = true; uploadSession.controller = new AbortController(); fileInput.disabled = true; page.querySelector('#upload-error').textContent = '';
    page.querySelector('#upload-progress').value = 0; renderFiles();
    const uploaded = [], failures = [];
    const totalBytes = targets.reduce((sum, file) => sum + file.size, 0);
    let processedBytes = 0;
    const run = async () => {
      for (const [index, file] of targets.entries()) {
        let job = uploadSession.jobs.get(file);
        if (job?.completed) { processedBytes += file.size; continue; }
        try {
          if (!job?.id) {
            status.textContent = `Checking whether ${file.name} is already in Drive…`;
            job = await connection.plan(file, dance);
            uploadSession.jobs.set(file, job);
          }
          job.status = 'uploading'; job.error = ''; renderFiles();
          status.textContent = `Uploading ${job.name}… keep this tab open.`;
          const result = await connection.upload(job, (bytes, total) => {
            const percent = Math.floor(bytes / total * 100);
            page.querySelector('#upload-progress').value = totalBytes ? Math.min(100, Math.floor((processedBytes + bytes) / totalBytes * 100)) : percent;
            status.textContent = `${index + 1}/${targets.length} · ${job.name} · ${percent}% uploaded`;
          }, uploadSession.controller.signal);
          job.completed = result; job.status = 'uploaded'; job.error = '';
          ctx.state().drive = [...ctx.state().drive.filter(video => video.id !== result.id), result];
          const title = uploadSession.titles.get(file)?.trim(); ctx.patchMeta(result.id, { ...details, ...(title ? { title } : {}) }); ctx.save(); uploaded.push(result);
          renderFiles(); processedBytes += file.size;
        } catch (error) {
          if (error.name === 'AbortError') {
            if (job) { job.status = 'paused'; job.error = ''; }
            throw error;
          }
          job = job || { file, name: file.name };
          job.status = 'failed'; job.error = error.message || 'Upload failed. Try again.';
          uploadSession.jobs.set(file, job); failures.push({ file, error });
          processedBytes += file.size; renderFiles();
          if (!connection.connected) break;
        }
      }
      page.querySelector('#upload-progress').value = 100;
      page.querySelector('#upload-error').textContent = failures.length
        ? `${failures.length} video${failures.length === 1 ? '' : 's'} need attention. Retry a row or press Upload to retry all unfinished videos.` : '';
      status.textContent = failures.length
        ? `${uploaded.length} uploaded; ${failures.length} need attention. The remaining files were checked, and completed uploads are safe to resume.`
        : uploaded.length ? `${uploaded.length} Original video${uploaded.length === 1 ? '' : 's'} uploaded to Drive.` : 'There are no unfinished videos in this selection.';
      if (uploaded.length && !failures.length) ctx.toast(`${uploaded.length} original video${uploaded.length === 1 ? '' : 's'} uploaded to Drive`);
    };
    try { if (navigator.locks) await navigator.locks.request(`bailacue-upload-${dance}`, run); else await run(); }
    catch (error) {
      if (error.name === 'AbortError') status.textContent = 'Paused. Press Upload to resume the same files; completed files will be skipped.';
      else { page.querySelector('#upload-error').textContent = error.message; status.textContent = 'The batch stopped. Retry the unfinished files; completed uploads are kept.'; }
    } finally {
      uploadSession.running = false; uploadSession.controller = null; fileInput.disabled = false; renderFiles();
      if (uploaded.length && ctx.admin.isAdmin) {
        status.textContent = failures.length
          ? `${uploaded.length} Original video${uploaded.length === 1 ? '' : 's'} uploaded; ${failures.length} need attention. Playback-copy compression is starting below.`
          : 'Originals uploaded. Starting playback-copy compression below; keep this tab open.';
        page.querySelector('#browser-compression').dispatchEvent(new CustomEvent('bailacue-uploaded', { detail: uploaded }));
      } else if (uploaded.length) {
        status.textContent = 'Originals uploaded. Sign in as owner to create playback copies in the compressor below.';
      }
    }
  }
  page.querySelector('#upload-start').onclick = () => { void uploadFiles(); };

  connection.prepare().then(() => { if (connection.connected && page.querySelector('#connect-google')?.textContent?.includes('Connect Google')) renderUpload(page, ctx); }).catch(error => { const el = page.querySelector('#connection-status'); if (el) el.textContent = error.message; });
  renderFiles();
}
