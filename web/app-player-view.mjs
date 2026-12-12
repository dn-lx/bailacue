// The video player dialog: opening a video, its details form, the "add details" hint and the
// drag grip that sets the video height. Used by app.js, which passes in the shared "app" context.
import { displayTitle, clampPlayerHeight, recordRecent } from './core.mjs';
import { formatTime } from './studio-model.mjs';
import { labelPicker } from './label-ui.mjs';
import { $, icon, esc, readableDate } from './app-markup.mjs';

export function createPlayerView(app) {
  const { studioPlayer, admin, meta, save, videoById } = app;
  let metadataIslandTimeout;
  let metadataIslandHideTimeout;
  let activeVideoResize = null;
  function mountVideoDetails() { if (!app.selected) return; const v = app.selected, m = meta(v.id);
    $('#personal-title').value = m.title || '';
    $('#notes').value = m.notes || '';
    app.setMetadataStatus(v.id);
    for (const [selector, key] of [['#detail-recorded','recordedAt'],['#detail-event','event'],['#detail-location','location']]) $(selector).value = m[key] || '';
    const categoryIds = types => (m.labelIds || []).filter(id => app.state.labels.some(item => item.id === id && types.includes(item.type)));
    labelPicker($('#detail-dance-styles'), { title: 'Styles', labels: () => app.state.labels.filter(item => ['Style & timing', 'Style'].includes(item.type)), selected: [...new Set([...(m.styleTimingIds || []), ...categoryIds(['Style & timing', 'Style'])])], dance: v.dance, onChange: styleTimingIds => app.patchMeta(v.id, { styleTimingIds, labelIds: (meta(v.id).labelIds || []).filter(id => !app.state.labels.some(item => item.id === id && ['Style & timing', 'Style'].includes(item.type))) }) });
    labelPicker($('#detail-moves'), { title: 'Moves', labels: () => app.state.labels.filter(item => item.type === 'Moves'), selected: [...new Set([...(m.moveIds || []), ...categoryIds(['Moves'])])], dance: v.dance, onChange: moveIds => app.patchMeta(v.id, { moveIds, labelIds: (meta(v.id).labelIds || []).filter(id => !app.state.labels.some(item => item.id === id && item.type === 'Moves')) }) });
    for (const [id, title, type] of [['detail-positions','Positions','Position'],['detail-techniques','Techniques','Technique'],['detail-musicality','Musicality','Musicality']]) {
      let host = document.getElementById(id);
      if (!host) { host = document.createElement('div'); host.id = id; host.className = 'detail-taxonomy'; $('#detail-moves').after(host); }
      labelPicker(host, { title, labels: () => app.state.labels.filter(item => item.type === type), selected: categoryIds([type]), dance: v.dance, onChange: ids => app.patchMeta(v.id, { labelIds: [...(meta(v.id).labelIds || []).filter(key => !app.state.labels.some(item => item.id === key && item.type === type)), ...ids] }) });
    }
    const level = $('#detail-level'); level.value = m.level || ''; level.onchange = () => app.patchMeta(v.id, { level: level.value || null });
    labelPicker($('#detail-artists'), { title: 'Artists & teachers', labels: () => app.state.labels, selected: m.artistIds || [], dance: v.dance, artists: true, allowCreate: true, onChange: ids => { app.patchMeta(v.id, { artistIds: ids }); }, onCreate: app.addLabel });
    const facts = [['Created in Drive',v.provider === 'drive' ? readableDate(v.addedAt) : 'Not a Drive file'],['Modified',readableDate(v.updatedAt)],['Duration',v.duration ? formatTime(v.duration) : 'Available during playback'],['File size',v.size ? `${(v.size / 1048576).toFixed(1)} MB` : 'Not available'],['Resolution',v.width && v.height ? `${v.width} × ${v.height}` : 'Not available']];
    $('#file-facts').innerHTML = facts.map(([key,value]) => `<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('');
    $('#stream-admin').replaceChildren();
  }
  function updatePlayer() {
    const { state, selected, playbackIndex, playbackQueue } = app;
    if (!selected) return;
    const m = meta(selected.id);
    $('#player-title').textContent = displayTitle(selected, state.meta, state.labels);
    $('#player-source').textContent = `${selected.dance} / ${selected.provider === 'drive' ? 'GOOGLE DRIVE' : selected.provider === 'local' ? 'ON THIS DEVICE' : 'YOUTUBE'}`;
    $('#player-queue').innerHTML = `${icon(state.queue.includes(selected.id) ? 'check' : 'plus')} ${state.queue.includes(selected.id) ? 'In mix' : 'Add to mix'}`;
    $('#queue-nav').innerHTML = playbackIndex >= 0 ? `<button class="button subtle small" data-action="previous" ${playbackIndex === 0 ? 'disabled' : ''}>${icon('back')} Previous</button><span>${playbackIndex + 1} / ${playbackQueue.length}</span><button class="button primary small" data-action="next" ${playbackIndex >= playbackQueue.length - 1 ? 'disabled' : ''}>Next cue ${icon('arrow')}</button>` : '';
    $('#remove-row').innerHTML = admin.isAdmin && selected.provider === 'youtube' ? '<button class="text-button" data-action="remove-youtube">Remove this YouTube source</button>' : '';
  }
  function hideMetadataIsland(immediate = false) {
    clearTimeout(metadataIslandTimeout);
    clearTimeout(metadataIslandHideTimeout);
    const island = $('#metadata-island');
    if (!island) return;
    island.classList.remove('island-visible');
    if (immediate) island.hidden = true;
    else metadataIslandHideTimeout = setTimeout(() => { island.hidden = true; }, 220);
  }
  function positionMetadataIsland() {
    const island = $('#metadata-island');
    if (!island || island.hidden) return;
    const shell = $('#video-only-shell').getBoundingClientRect();
    const frame = $('#video-frame').getBoundingClientRect();
    const height = island.getBoundingClientRect().height;
    const lowerEdge = frame.bottom - shell.top;
    const inset = Math.max(14, Math.round(frame.height * 0.06));
    island.style.top = `${Math.max(12, Math.round(lowerEdge - height - inset))}px`;
  }
  function showMetadataIsland(video) {
    const { state } = app;
    clearTimeout(metadataIslandTimeout);
    clearTimeout(metadataIslandHideTimeout);
    const island = $('#metadata-island');
    if (!island) return;
    island.classList.remove('island-visible');
    const m = meta(video.id);
    const labels = (Array.isArray(m.labelIds) ? m.labelIds : [])
      .map(id => state.labels.find(label => label.id === id))
      .filter(Boolean);
    const hasStyle = (Array.isArray(m.styleTimingIds) && m.styleTimingIds.length > 0)
      || (Array.isArray(m.danceStyles) && m.danceStyles.length > 0)
      || labels.some(label => ['Style', 'Style & timing'].includes(label.type));
    const hasMove = (Array.isArray(m.moveIds) && m.moveIds.length > 0)
      || (Array.isArray(m.moves) && m.moves.length > 0)
      || labels.some(label => ['Moves', 'Position', 'Technique', 'Musicality'].includes(label.type));
    if (video.provider === 'local' || (m.level && hasStyle && hasMove)) {
      island.hidden = true;
      return;
    }
    island.hidden = false;
    metadataIslandTimeout = setTimeout(() => hideMetadataIsland(), 6500);
  }
  // Opens a video. If a queue (mix) is given, the next video starts when this one ends.
  function openPlayer(id, queue = null, override = null, localUrl = '', autoPlay = false) {
    const { state } = app;
    const v = override || videoById(id); if (!v) return;
    app.selected = v;
    if (v.provider !== 'local') { state.history = recordRecent(state.history, v.id); save(); }
    if (queue) { app.playbackQueue = queue.filter(x => videoById(x)); app.playbackIndex = app.playbackQueue.indexOf(id); } else { app.playbackQueue = []; app.playbackIndex = -1; }
    studioPlayer.open({ ...v, title: displayTitle(v, state.meta, state.labels) }, localUrl, autoPlay);
    setPlayerViewport(true);
    studioPlayer.updateFullscreen();
    $('#player').scrollTop = 0;
    $('#player').classList.toggle('local-preview', v.provider === 'local');
    $('#player').style.width = `${state.playerSize}px`;
    $('#personal-title').value = meta(id).title || ''; $('#notes').value = meta(id).notes || ''; app.setMetadataStatus(id);

    updatePlayer(); mountVideoDetails(); if (!$('#player').open) $('#player').showModal();
    showMetadataIsland(v);
    requestAnimationFrame(() => {
      if (!$('#player').open) return;
      applyVideoHeight(app.state.playerHeight);
      positionMetadataIsland();
      requestAnimationFrame(() => {
        if ($('#player').open && !$('#metadata-island').hidden) $('#metadata-island').classList.add('island-visible');
      });
    });
  }
  /* Video opens browser-wide, with the native media control to toggle compact view. */
  const playerDialog = $('#player');
  function setPlayerViewport(fill) {
    playerDialog.classList.toggle('browser-wide', fill);
    playerDialog.classList.remove('theater');
    studioPlayer.updateFullscreen();
    if (playerDialog.open) requestAnimationFrame(() => applyVideoHeight(app.state.playerHeight));
  }
  /* Resize the video without restarting playback. Pointer drag and keyboard sliders
     write the same browser-local preference; neither touches video metadata. */
  const videoFrame = $('#video-frame');
  const videoResize = $('#video-resize');
  const playerHeightMaximum = () => Math.max(220, Math.min(840, Math.floor(window.innerHeight * 0.82)));
  function applyVideoHeight(value, persist = false) {
    const max = playerHeightMaximum();
    const height = clampPlayerHeight(value, max);
    if (height) videoFrame.style.setProperty('--video-height', `${height}px`);
    else videoFrame.style.removeProperty('--video-height');
    const displayed = height || Math.round(videoFrame.getBoundingClientRect().height) || Math.min(max, 540);
    videoResize.setAttribute('aria-valuemax', String(max));
    videoResize.setAttribute('aria-valuenow', String(Math.round(displayed)));
    videoResize.setAttribute('aria-valuetext', `${Math.round(displayed)} pixels high`);
    if (persist) { app.state.playerHeight = height; save(); }
    return height;
  }
  function endVideoResize(event) {
    if (!activeVideoResize || activeVideoResize.id !== event.pointerId) return;
    const height = activeVideoResize.height;
    const initialHeight = activeVideoResize.startHeight;
    activeVideoResize = null;
    videoResize.classList.remove('dragging');
    if (videoResize.hasPointerCapture(event.pointerId)) videoResize.releasePointerCapture(event.pointerId);
    applyVideoHeight(event.type === 'pointercancel' ? initialHeight : height, true);
  }

  // Connects the player dialog's own controls. app.js calls this once, after its own player listeners.
  function wirePlayerView() {
    $('#metadata-island-dismiss').addEventListener('click', () => hideMetadataIsland());
    $('#video-frame').addEventListener('videoaspectchange', () => { if (!$('#metadata-island').hidden) positionMetadataIsland(); });
    window.addEventListener('resize', () => { if (!$('#metadata-island').hidden) requestAnimationFrame(positionMetadataIsland); });
    $('#metadata-island-add').addEventListener('click', () => {
      hideMetadataIsland();
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      $('#public-video-details').scrollIntoView({ behavior, block: 'start' });
    });
    videoFrame.addEventListener('videoaspectchange', () => { if (playerDialog.open) applyVideoHeight(app.state.playerHeight); });
    videoResize.addEventListener('pointerdown', event => {
      if (!$('#player').open || $('#player').classList.contains('fullscreen-mode') || event.button !== 0) return;
      event.preventDefault();
      videoResize.focus({ preventScroll: true });
      activeVideoResize = { id: event.pointerId, startY: event.clientY, startHeight: videoFrame.getBoundingClientRect().height, height: 0 };
      activeVideoResize.height = activeVideoResize.startHeight;
      videoResize.setPointerCapture(event.pointerId);
      videoResize.classList.add('dragging');
    });
    videoResize.addEventListener('pointermove', event => {
      if (!activeVideoResize || activeVideoResize.id !== event.pointerId) return;
      activeVideoResize.height = applyVideoHeight(activeVideoResize.startHeight + event.clientY - activeVideoResize.startY);
    });
    videoResize.addEventListener('pointerup', endVideoResize);
    videoResize.addEventListener('pointercancel', endVideoResize);
    videoResize.addEventListener('keydown', event => {
      const current = videoFrame.getBoundingClientRect().height;
      const keyValues = { ArrowUp: current + 24, ArrowRight: current + 24, ArrowDown: current - 24, ArrowLeft: current - 24, Home: 220, End: playerHeightMaximum() };
      if (!Object.hasOwn(keyValues, event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      applyVideoHeight(keyValues[event.key], true);
    });
    /* Keep drag sizing responsive; double-click/tap the grip to return to automatic height. */
    videoResize.addEventListener('dblclick', () => applyVideoHeight(0, true));
    window.addEventListener('resize', () => {
      const { state } = app;
      if (playerDialog.open) applyVideoHeight(state.playerHeight);
    });
    for (const [selector, key] of [['#detail-recorded','recordedAt'],['#detail-event','event'],['#detail-location','location']]) $(selector).addEventListener('change', event => { if (app.selected) app.patchMeta(app.selected.id, { [key]: event.target.value }); });
  }

  return { mountVideoDetails, updatePlayer, hideMetadataIsland, openPlayer, setPlayerViewport, applyVideoHeight, wirePlayerView };
}
