// Shared control methods of the video player: play, seek, volume, speed, mirror, quality
// and full screen. StudioPlayer in player.mjs extends this class and fills in the elements.
import { formatTime } from './studio-model.mjs';
import { chooseRendition, renditions } from './optimized-delivery.mjs';
import { renditionUrl } from './player-sources.mjs';
const paths = {
  play: '<path d="m9 5 12 9-12 9Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M9 5v18M19 5v18" stroke-width="4"/>',
  back: '<path d="M7 9H2V4m0 5a11 11 0 1 1-1 11"/><text x="14" y="19" text-anchor="middle" fill="currentColor" stroke="none" font-size="11" font-family="system-ui" font-weight="600">5</text>',
  forward: '<path d="M21 9h5V4m0 5a11 11 0 1 0 1 11"/><text x="14" y="19" text-anchor="middle" fill="currentColor" stroke="none" font-size="11" font-family="system-ui" font-weight="600">5</text>',
  volume: '<path d="M3 11h5l6-5v16l-6-5H3Z"/><path d="M19 9a8 8 0 0 1 0 10m4-14a14 14 0 0 1 0 18"/>',
  muted: '<path d="M3 11h5l6-5v16l-6-5H3Z"/><path d="m20 10 6 8m0-8-6 8"/>',
  expand: '<path d="M10 3H3v7m15-7h7v7M3 18v7h7m15-7v7h-7"/>',
  shrink: '<path d="M3 10h7V3m8 0v7h7M3 18h7v7m8 0v-7h7"/>',
  mirror: '<path d="M14 2v24M10 7 3 21h7Zm8 0 7 14h-7Z"/>',
};
export function mediaIcon(name) { return `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`; }
export class PlayerControls {
  // Empty until StudioPlayer's constructor fills them in; listed here so the type check knows them.
  constructor() {
    this.token = null; this.optimizedFor = null; this.toast = null; this.kind = null; this.lastLocalUrl = null;
    this.frame = null; this.videoShell = null; this.controls = null; this.media = null; this.video = null; this.youtube = null;
    this.fullscreenControls = null; this.fullscreenButton = null; this.fsPlay = null; this.fsSeek = null; this.fsTime = null;
    this.fsMute = null; this.fsVolume = null; this.fsSpeed = null; this.fsQuality = null; this.fsMirror = null;
  }
  /** StudioPlayer replaces this with its own status line. */
  status(_message) {}
  /** @returns {any} */
  $(selector) { return this.controls.querySelector(selector); }
  setAvailable(available) {
    this.controls.querySelectorAll('button,input,select').forEach(el => { if (!el.classList.contains('fullscreen-exit') && el.id !== 'fullscreen-button') (/** @type {any} */ (el)).disabled = !available; });
    const quality = this.$('#media-quality');
    if (this.kind === 'native' && !quality.closest('label').hidden) quality.disabled = false;
    this.$('#media-mirror').disabled = !available || !this.media;
    this.controls.classList.toggle('controls-unavailable', !available);
    this.updateFullscreen();
  }
  updatePlay(playing) {
    const button = this.$('#media-play'), label = playing ? 'Pause video' : 'Play video';
    if (button.getAttribute('aria-label') === label) return;
    button.innerHTML = mediaIcon(playing ? 'pause' : 'play'); button.setAttribute('aria-label', label); button.title = label;
  }
  updateQualityControls(video) {
    const entries = !this.lastLocalUrl && video?.provider === 'drive' ? renditions(this.optimizedFor(video)) : [];
    const available = ['360p', '720p', '1080p'].filter(quality => entries.some(item => item.quality === quality));
    const qualities = available.length ? available : ['original'];
    for (const select of [this.$('#media-quality'), this.fsQuality]) {
      if (!select) continue;
      const label = select.closest('label');
      if (label) { label.hidden = Boolean(this.lastLocalUrl) || video?.provider !== 'drive'; label.title = available.length ? 'Choose an available converted playback resolution' : 'No converted versions are available; play the original video'; }
      select.replaceChildren(...qualities.map(quality => {
        const option = document.createElement('option');
        option.value = quality;
        option.textContent = quality === 'original' ? 'Original' : quality;
        return option;
      }));
      if (available.length && !available.includes(this.playbackQuality)) this.playbackQuality = available[0];
      if (!available.length) this.playbackQuality = 'original';
      select.value = this.playbackQuality;
    }
  }
  changeQuality(value) {
    if (this.kind !== 'native' || !this.media || this.lastLocalUrl || this.video?.provider !== 'drive') return;
    const entries = renditions(this.optimizedFor(this.video));
    const variant = chooseRendition(this.optimizedFor(this.video), value);
    if (!variant && !(value === 'original' && entries.length === 0)) return;
    this.playbackQuality = variant?.quality || 'original';
    this.updateQualityControls(this.video);
    const src = variant
      ? renditionUrl(variant)
      : (this.token() ? '/drive-media/' + this.video.providerId : '/api/drive-video/' + this.video.providerId);
    if (this.media.getAttribute('src') === src) return;
    const current = this.current();
    const playing = !this.media.paused;
    const speed = this.media.playbackRate;
    const media = this.media;
    this.frame.dataset.starting = 'true';
    this.frame.setAttribute('aria-busy', 'true');
    this.status('Switching video quality…');
    media.addEventListener('loadedmetadata', () => {
      if (media !== this.media) return;
      if (Number.isFinite(current) && current > 0) {
        try { media.currentTime = Math.min(current, Number.isFinite(media.duration) ? media.duration : current); }
        catch { /* Some source formats do not allow an immediate seek. */ }
      }
      media.playbackRate = speed;
      if (playing) media.play().catch(() => this.status('Tap Play to continue.'));
    }, { once: true });
    media.src = src;
    media.load();
  }
  setSpeed(value) {
    const speed = Number.isFinite(value) && value > 0 ? value : 1;
    if (this.media) this.media.playbackRate = speed;
    if (this.youtube) this.youtube.setPlaybackRate(speed);
    this.$('#media-speed').value = String(speed);
    this.fsSpeed.value = String(speed);
  }
  toggleMirror() {
    if (!this.media) return;
    const active = this.media.classList.toggle('mirrored');
    this.$('#media-mirror').setAttribute('aria-pressed', String(active));
    this.fsMirror.setAttribute('aria-pressed', String(active));
  }
  toggleMute() {
    if (this.media) this.media.muted = !this.media.muted;
    if (this.youtube) this.youtube.isMuted() ? this.youtube.unMute() : this.youtube.mute();
    this.updateVolume();
  }
  setVolume(value) {
    const volume = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    if (this.media) { this.media.volume = volume / 100; this.media.muted = volume === 0; }
    if (this.youtube) { this.youtube.setVolume(volume); volume === 0 ? this.youtube.mute() : this.youtube.unMute(); }
    this.$('#media-volume').value = String(volume);
    this.updateVolume();
  }
  updateVolume() {
    const muted = !!(this.media?.muted || this.youtube?.isMuted?.());
    const button = this.$('#media-mute'); button.innerHTML = mediaIcon(muted ? 'muted' : 'volume');
    button.setAttribute('aria-label', muted ? 'Unmute' : 'Mute'); button.title = muted ? 'Unmute' : 'Mute';
    const volume = this.media ? Math.round(this.media.volume * 100) : this.youtube?.getVolume?.();
    if (Number.isFinite(volume)) this.$('#media-volume').value = String(muted ? 0 : Math.round(volume));
    this.$('#media-volume-value').textContent = `${this.$('#media-volume').value}%`;
    this.updateFullscreenControls();
  }
  customFullscreenAvailable() {
    if (this.controls.classList.contains('controls-unavailable')) return false;
    if (this.kind === 'native') return !!this.media;
    if (this.kind === 'youtube') return !!this.youtube;
    // Cross-origin Google Drive preview iframes cannot be controlled by BailaCue.
    return false;
  }
  updateFullscreenControls() {
    if (!this.fullscreenControls) return;
    const current = this.current(), duration = this.duration();
    this.fsTime.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
    if (document.activeElement !== this.fsSeek && !this.fsScrubbing) {
      this.fsSeek.value = String(duration > 0 ? Math.round(current / duration * 1000) : 0);
    }
    this.fsSeek.setAttribute('aria-valuetext', `${formatTime(current)} of ${formatTime(duration)}`);
    const playing = !!((this.media && !this.media.paused && !this.media.ended) || this.youtube?.getPlayerState?.() === 1);
    const label = playing ? 'Pause video' : 'Play video';
    if (this.fsPlay.getAttribute('aria-label') !== label) {
      this.fsPlay.innerHTML = mediaIcon(playing ? 'pause' : 'play');
      this.fsPlay.setAttribute('aria-label', label);
      this.fsPlay.title = label;
    }
    const muted = !!(this.media?.muted || this.youtube?.isMuted?.());
    const volume = this.media ? Math.round(this.media.volume * 100) : this.youtube?.getVolume?.();
    if (Number.isFinite(volume) && document.activeElement !== this.fsVolume) this.fsVolume.value = String(muted ? 0 : Math.round(volume));
    this.fsMute.innerHTML = mediaIcon(muted ? 'muted' : 'volume');
    this.fsMute.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    this.fsMute.title = muted ? 'Unmute' : 'Mute';
    if (document.activeElement !== this.fsSpeed) this.fsSpeed.value = this.$('#media-speed').value;
    this.fsMirror.disabled = !this.media;
    this.fsMirror.setAttribute('aria-pressed', this.$('#media-mirror').getAttribute('aria-pressed') || 'false');
  }
  showFullscreenControls() {
    if (document.fullscreenElement !== this.videoShell) return;
    this.fullscreenControls.hidden = false;
    this.videoShell.classList.add('fullscreen-controls-visible');
    this.updateFullscreenControls();
  }
  hideFullscreenControls() {
    this.fullscreenControls.hidden = true;
    this.videoShell.classList.remove('fullscreen-controls-visible');
    this.fsScrubbing = false;
  }
  updateFullscreen() {
    const active = document.fullscreenElement === this.videoShell;
    const label = active ? 'Exit video fullscreen' : 'Fullscreen video';
    if (this.media) this.media.controls = false; // BailaCue owns the fullscreen controls.
    this.fullscreenButton.hidden = active || !this.customFullscreenAvailable();
    this.fullscreenButton.setAttribute('aria-label', label);
    this.fullscreenButton.title = label;
    this.fullscreenButton.setAttribute('aria-pressed', String(active));
    this.fullscreenButton.innerHTML = mediaIcon(active ? 'shrink' : 'expand');
    if (active) this.showFullscreenControls();
    else this.hideFullscreenControls();
  }
  current() { return this.media?.currentTime || this.youtube?.getCurrentTime?.() || 0; }
  duration() { return this.media?.duration || this.youtube?.getDuration?.() || 0; }
  seek(time) { const value = Math.max(0, Math.min(time, this.duration() || time)); if (this.media) this.media.currentTime = value; if (this.youtube) this.youtube.seekTo(value, true); }
  playPause() { if (this.media) { if (this.media.paused) { this.media.play().catch(() => this.toast('Tap Play on the video to start playback.')); } else this.media.pause(); } if (this.youtube) this.youtube.getPlayerState() === 1 ? this.youtube.pauseVideo() : this.youtube.playVideo(); }
  tick() {
    const current = this.current(), duration = this.duration(); this.$('#media-time').textContent = `${formatTime(current)} / ${formatTime(duration)}`;
    if (document.activeElement !== this.$('#media-seek')) this.$('#media-seek').value = duration ? Math.round(current / duration * 1000) : 0;
    this.updatePlay(!!((this.media && !this.media.paused && !this.media.ended) || this.youtube?.getPlayerState?.() === 1));
    this.updateVolume();
    this.updateFullscreenControls();
    this.$('#media-seek').setAttribute('aria-valuetext', `${formatTime(current)} of ${formatTime(duration)}`);
  }
  async fullscreen() {
    if (document.fullscreenElement === this.videoShell) {
      try { await document.exitFullscreen(); }
      catch { this.toast('Could not exit fullscreen. Try the browser Back button.'); }
      return;
    }
    if (!this.customFullscreenAvailable()) {
      this.toast('BailaCue fullscreen requires a controllable video. Embedded Google Drive previews have their own controls.');
      return;
    }
    try {
      if (typeof this.videoShell.requestFullscreen === 'function') {
        await this.videoShell.requestFullscreen();
      } else {
        this.toast('Custom fullscreen is unavailable in this browser.');
      }
    } catch {
      this.toast('Custom video fullscreen was blocked by the browser.');
    }
    this.updateFullscreen();
  }
}
