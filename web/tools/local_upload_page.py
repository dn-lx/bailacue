"""The local video studio page served by local_upload_server.py.

Plain HTML with inline CSS and script; the server replaces __TOKEN__ with a
random per-run access key before sending it.
"""

PAGE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>BailaCue · Free local video studio</title>
<style>
:root { color-scheme:dark; font-family:system-ui,-apple-system,Segoe UI,sans-serif }
* { box-sizing:border-box } body { margin:0; background:#10161d; color:#edf3fa; line-height:1.55 }
main { max-width:850px; margin:0 auto; padding:30px 20px 70px }
h1 {font-size:clamp(26px,5vw,38px);margin:5px 0} h2 {font-size:19px;margin:0 0 8px}
p,.muted {color:#adbacb} .eyebrow {font-size:11px;letter-spacing:.16em;color:#81cdc4;font-weight:700}
.panel { background:#1a2531;border:1px solid #344456;border-radius:16px;padding:22px;margin-top:18px }
button,select,input {font:inherit} button,select {border:1px solid #405366;border-radius:9px;background:#253648;color:#f2f7fb;padding:10px 14px}
button:hover:enabled {background:#32485c} button:disabled {opacity:.45;cursor:default} button.primary {background:#71dbbd;color:#10241e;border:0;font-weight:700}
.row {display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:15px}
.drop {display:block;border:2px dashed #496b80;border-radius:14px;padding:28px 22px;text-align:center;background:#172a36;cursor:pointer}
.drop:hover,.drop.over {border-color:#71dbbd;background:#1b3945}
.drop input {max-width:100%;margin-top:10px}
ul {list-style:none;padding:0;margin:15px 0 0} li {padding:9px 0;border-top:1px solid #324353;word-break:break-word}
small {color:#9bb8b0} .state {font-size:14px;color:#c1ded8}
progress {width:100%;height:12px;margin-top:12px;accent-color:#71dbbd}
a {color:#8bdfcf} .warning {color:#e9c99b} .status {white-space:pre-wrap;word-break:break-word}
</style></head><body><main>
<span class="eyebrow">BAILACUE / LOCAL PROCESSING</span>
<h1>Prepare videos on this computer.</h1>
<p>Select several videos at once. Originals stay untouched; new optimized 360p, 720p, and 1080p copies are encoded locally with free FFmpeg and uploaded to your dedicated Google Drive folders. Nothing is sent to a paid video service.</p>
<section class="panel">
<h2>1 · Add raw video files</h2>
<p>Download Google Photos or iCloud shared videos to this computer first. Or transfer from iPhone using AirDrop (Mac) or a USB cable. MP4, MOV, M4V, WebM, MKV, AVI and 3GP are accepted.</p>
<div class="row"><input id="share-link" type="url" size="40" placeholder="Google Photos / iCloud shared link" aria-label="Google Photos or iCloud share link"><button id="open-share" type="button">Open shared link</button></div><p class="muted">Shared links open in a new browser tab. Download the raw file there, then return to select it below. Sharing links alone are not direct video uploads.</p>
<label class="drop" id="drop">Drop videos here or choose files<input type="file" id="files" multiple accept="video/*,.mov,.mkv,.avi,.m4v,.3gp"></label>
<div class="row"><label>Collection <select id="dance"><option>Salsa</option><option>Bachata</option></select></label><span>Generate</span><label><input type="checkbox" class="quality-opt" value="360p" checked> 360p</label><label><input type="checkbox" class="quality-opt" value="720p" checked> 720p</label><label><input type="checkbox" class="quality-opt" value="1080p" checked> 1080p</label><button id="start" class="primary">Upload & optimize selected videos</button><button id="clear">Clear list</button></div>
<ul id="queue"></ul><progress id="upload-progress" max="100" value="0" hidden></progress>
<p class="state" id="upload-status" role="status">Choose one or more files. Videos are processed sequentially.</p>
</section>
<section class="panel">
<h2>2 · Existing library (one time)</h2>
<p>Convert the originals already in the two locked Google Drive collections. Completed resolutions are skipped after a restart. The library may take substantial computer time and Drive storage space.</p>
<div class="row"><button id="backfill">Convert existing Drive videos</button><span class="warning">Keep computer on until finished; free Drive quota still applies.</span></div>
<p id="worker-status" class="state status" role="status">No conversion running.</p>
</section>
<section class="panel">
<h2>3 · Publish video qualities to BailaCue</h2>
<p>After videos finish, download the generated manifest and open BailaCue's <b>Add videos</b> page as administrator. Select the manifest under <b>Free video optimization</b> and publish it.</p>
<div class="row"><a id="manifest" href="/api/manifest" download="bailacue-optimized-manifest.json">Download latest manifest</a> <a href="https://develop--bailacue.netlify.app/#upload" target="_blank" rel="noopener noreferrer">Open BailaCue develop</a></div>
<p class="muted">Original video IDs, ratings and labels stay the same. The optimized copies are separate files; this computer does the encoding.</p>
</section></main><script>
'use strict';
const TOKEN = __TOKEN__;
const $ = id => document.getElementById(id);
let selected = [], busy = false;
const MAX = 2*1024*1024*1024, VALID = /\.(mp4|mov|m4v|webm|mkv|avi|3gp)$/i;
function safe(text) { const el = document.createElement('span'); el.textContent = text; return el.innerHTML; }
function chosenQualities() { return [...document.querySelectorAll('.quality-opt:checked')].map(input => input.value); }
function queueRender() {
  $('queue').innerHTML = selected.map((file,i) => '<li>'+safe(file.name)+' <small>· '+(file.size/1048576).toFixed(1)+' MiB · '+safe(file.state || 'waiting')+'</small>'+(file.state==='failed'?' <button type="button" class="retry-upload" data-retry-index="'+i+'">Try again</button>':'')+'</li>').join('');
  $('start').disabled = busy || !selected.length || chosenQualities().length === 0;
  $('clear').disabled = busy;
  $('files').disabled = busy;
  $('dance').disabled = busy;
  document.querySelectorAll('.quality-opt').forEach(el => {el.disabled=busy;});
  $('backfill').disabled = busy || chosenQualities().length === 0;
}
document.querySelectorAll('.quality-opt').forEach(el => el.addEventListener('change',queueRender));
$('open-share').onclick = () => {
  const input = $('share-link').value.trim();
  try {
    const url = new URL(input);
    const allowed = ['photos.app.goo.gl','photos.google.com','share.icloud.com','www.icloud.com','icloud.com'];
    if (url.protocol !== 'https:' || !allowed.includes(url.hostname) || url.username || url.password)
      throw new Error('not a supported share link');
    window.open(url.href, '_blank', 'noopener,noreferrer');
    $('upload-status').textContent = 'Download the video from the shared page, then add its raw file here.';
  } catch {
    $('upload-status').textContent = 'Enter a valid Google Photos or iCloud HTTPS share link.';
  }
};
function addFiles(files) {
  if (busy) return;
  const all = [...files].filter(file => VALID.test(file.name) && file.size >= 1024 && file.size <= MAX);
  const known = new Set(selected.map(file => file.name+':'+file.size+':'+file.lastModified));
  for (const file of all) {
    const key = file.name+':'+file.size+':'+file.lastModified;
    if (!known.has(key)) { file.state='waiting';selected.push(file);known.add(key); }
  }
  $('upload-status').textContent = selected.length+' videos in queue. Video files only, maximum 2 GiB each.';
  queueRender();
}
$('files').addEventListener('change', e => { addFiles(e.target.files);e.target.value=''; });
$('clear').onclick=()=>{selected=[];queueRender();};
const drop=$('drop');
drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('over');});
drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('over');addFiles(e.dataTransfer.files);});
async function statePoll() {
  try {
    const response = await fetch('/api/info', {cache:'no-store'});
    if (!response.ok) return;
    const info = await response.json();
    $('worker-status').textContent = info.message || 'Local converter ready.';
    if (info.running && !busy) $('backfill').disabled=true;
    else if (!busy) $('backfill').disabled=false;
    return info;
  } catch { $('worker-status').textContent='Local helper disconnected.'; }
}
async function submitOne(file,dance,qualities) {
  const url = '/api/upload?dance='+encodeURIComponent(dance)+'&name='+encodeURIComponent(file.name)+'&qualities='+encodeURIComponent(qualities.join(','));
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    xhr.open('POST',url);
    xhr.setRequestHeader('X-BailaCue-Token',TOKEN);
    xhr.setRequestHeader('Content-Type','application/octet-stream');
    xhr.upload.onprogress=e=>{
      if (e.lengthComputable) {
        const p = Math.floor(e.loaded/e.total*100);
        $('upload-progress').value=p;
        $('upload-status').textContent=file.name+' · sending original to local processor: '+p+'%. Encoding follows.';
      }
    };
    xhr.onerror=()=>reject(Error('Connection to the local converter failed.'));
    xhr.onload=()=>{
      let result={};try{result=JSON.parse(xhr.responseText);}catch{}
      if(xhr.status>=200&&xhr.status<300) resolve(result);
      else reject(Error(result.error||'Local conversion failed ('+xhr.status+').'));
    };
    xhr.send(file);
  });
}
$('queue').addEventListener('click', async event => {
  const button = event.target.closest('.retry-upload');
  if (!button || busy) return;
  const file = selected[Number(button.dataset.retryIndex)];
  if (!file || file.state !== 'failed') return;
  const qualities = chosenQualities();
  if (!qualities.length) return;
  busy = true; $('upload-progress').hidden = false; file.state = 'uploading'; queueRender();
  try {
    const done = await submitOne(file, $('dance').value, qualities);
    file.state = 'complete'; $('upload-status').textContent = file.name+' ready · '+(done.qualities||[]).join(', ');
  } catch (error) {
    file.state = 'failed'; $('upload-status').textContent = file.name+': '+error.message+' — select Try again to retry this video.';
  }
  $('upload-progress').hidden = true; busy = false; queueRender(); statePoll();
});
$('start').onclick=async()=>{
  if(busy||!selected.length)return;
  busy=true;$('upload-progress').hidden=false;
  const dance=$('dance').value, qualities=chosenQualities();
  if(!qualities.length){busy=false;queueRender();return;}
  queueRender();
  for(const file of selected){
    if(file.state==='complete')continue;
    file.state='uploading';queueRender();
    try{
      const done=await submitOne(file,dance,qualities);
      file.state='complete';$('upload-status').textContent=file.name+' ready · '+(done.qualities||[]).join(', ');
    }catch(error){
      file.state='failed';$('upload-status').textContent=file.name+': '+error.message+' — review local console before retry.';
      queueRender();break;
    }
    queueRender();
  }
  $('upload-progress').hidden=true;
  busy=false;queueRender();statePoll();
};
$('backfill').onclick=async()=>{
  if(busy)return;
  if(!confirm('Convert all existing Salsa and Bachata originals into free H.264/AAC quality copies on this computer? Original files stay unchanged. Additional Drive storage is required.'))return;
  const response=await fetch('/api/process-existing?qualities='+encodeURIComponent(chosenQualities().join(',')),{method:'POST',headers:{'X-BailaCue-Token':TOKEN}});
  const data=await response.json().catch(()=>({}));
  $('worker-status').textContent=response.ok?'One-time backfill started. Keep this window open.':(data.error||'Could not start.');
  statePoll();
};
queueRender();
statePoll();
setInterval(statePoll,2500);
</script></body></html>"""
