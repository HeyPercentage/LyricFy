'use strict';
// App: main loop, loading songs, export, controls, fonts and start-up. Load this file last.

const GOOGLE_FONTS_CSS = 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo+Black&family=Bebas+Neue&family=Black+Ops+One&family=Bowlby+One&family=Bungee&family=Creepster&family=Faster+One&family=Metal+Mania&family=Monoton&family=New+Rocker&family=Nosifer&family=Orbitron:wght@900&family=Permanent+Marker&family=Pirata+One&family=Playfair+Display:wght@700&family=Press+Start+2P&family=Righteous&family=Rubik+Glitch&family=Rubik+Mono+One&family=Rubik+Wet+Paint&family=Russo+One&family=Rye&family=Silkscreen:wght@700&family=Teko:wght@700&family=UnifrakturMaguntia&family=Inter:wght@400;600;700&display=swap';
// Fonts in the fonts/ folder are used first (get them with get-fonts.ps1); Google Fonts is the fallback.
const FACES = [
  ['Anton',400],['Archivo Black',400],['Bebas Neue',400],['Black Ops One',400],['Bowlby One',400],['Bungee',400],
  ['Creepster',400],['Faster One',400],['Inter',400],['Inter',600],['Inter',700],['Metal Mania',400],['Monoton',400],
  ['New Rocker',400],['Nosifer',400],['Orbitron',900],['Permanent Marker',400],['Pirata One',400],['Playfair Display',700],
  ['Press Start 2P',400],['Righteous',400],['Rubik Glitch',400],['Rubik Mono One',400],['Rubik Wet Paint',400],
  ['Russo One',400],['Rye',400],['Silkscreen',700],['Teko',700],['UnifrakturMaguntia',400]
];
const faceFile = (f, w) => `fonts/${f.replace(/\s+/g, '')}-${w}.woff2`;

// ---------- main loop ----------
function frame() {
  requestAnimationFrame(frame);
  frameN++;
  const now = performance.now() / 1000;
  if (!track.buffer || !A) { drawIdle('DROP A TRACK', 'Click here or drop an audio file'); return; }
  const t = curTime();
  beatDot(t); scheduleClicks(t);
  let bass = 0, kH = false, sH = false, hH = false;
  if (playing) {
    an.getByteFrequencyData(freq);
    bass = band(20, 150);
    kH = det('kick', band(45, 110), 1.35, 0.14, now);
    sH = det('snare', band(1500, 4000), 1.4, 0.14, now);
    hH = det('hat', band(8000, 15000), 1.5, 0.07, now);
  }
  if (mode === 'flash') flashFrame(t, now, bass, kH, sH, hH);
  else {
    if (L.pulse === 'kick' && kH) pulseAt = now;
    renderLyrics(lyrTime() - L.offset, now);
    if (frameN % 4 === 0) highlightRow();
  }
  if (X) captureFrame(t);
  if (frameN % 4 === 0) {
    const dur = track.buffer.duration;
    $('#time').textContent = `${fmt(t)} / ${fmt(dur)}`;
    if (!seeking) $('#seek').value = Math.round(t / dur * 1000);
  }
}

// ---------- loading ----------
async function loadFile(file) {
  if (!file || recording || AT.busy) return;
  ensureCtx(); pause(); stopTap();
  status(`Decoding ${file.name}…`);
  let ab, b;
  try { ab = await file.arrayBuffer(); } catch (e) { status("Couldn't read that file."); return; }
  const meta = readID3(ab);
  try { b = await ac.decodeAudioData(ab); }
  catch (e) { status("Couldn't read that file. Try an MP3, WAV, OGG or M4A."); return; }
  track.buffer = b; track.name = file.name.replace(/\.[^.]+$/, ''); pauseAt = 0;

  const title = (meta && meta.title) || track.name, artist = (meta && meta.artist) || '';
  if (!$('#ltitle').value || $('#ltitle').value === autoMeta.title) $('#ltitle').value = title;
  if (!$('#lartist').value || $('#lartist').value === autoMeta.artist) $('#lartist').value = artist;
  autoMeta = { title, artist };
  if (!cover.user) {
    let img = null;
    if (meta && meta.pic) { try { img = await createImageBitmap(new Blob([meta.pic.data], { type: meta.pic.mime })); } catch (e) {} }
    setCover(img, false);
  }
  readLyricSettings();

  status('Finding the beat…');
  await new Promise(r => setTimeout(r, 30));
  try { await analyze(b); }
  catch (e) { console.error(e); A = { fps: 86, env: new Float32Array(1), on: new Float32Array(1), bpm: 120, offset: 0, drop: new Uint8Array(1) }; }
  $('#bpm').value = A.bpm;
  $('#trackInfo').textContent = `${track.name} · ${fmt(b.duration)}`;
  ['#play', '#seek', '#export', '#bpm', '#half', '#dbl', '#tapTempo', '#beatHere', '#beatShift'].forEach(s => { $(s).disabled = false; });
  setShift(0); taps.length = 0;
  wordIdx = 0; lastSwap = null; resetDet(); timedCache = null; lyrCache.clear(); streamK = -2;
  clearStem(); atMsg('', null);
  updateTapUI();
  status(`Ready. Detected ${A.bpm} BPM. Press play to preview, then export.`);
}
function setBpm(v, keepPhase = false) {
  if (!A) return;
  if (!isFinite(v)) v = A.bpm;
  v = Math.round(Math.min(240, Math.max(40, v)) * 10) / 10;
  A.bpm = v; $('#bpm').value = v;
  if (!keepPhase) { A.offset = findPhase(A.on, A.fps, v); setShift(0); }   // ÷2 and ×2 keep the beats where they were
  lastSwap = null; clickK = null;
}

// ---------- manual beat sync ----------
const taps = [];
function setShift(v) {
  if (A) A.shift = v;
  const el = $('#beatShift'); el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  clickK = null; lastSwap = null;
}
// The moment on the song's clock that the person was hearing when they pressed
const heardNow = () => curTime() - lat() - TAP_COMP;
function tapTempo() {
  if (!A) return;
  const p = performance.now() / 1000;
  if (taps.length && p - taps[taps.length - 1].p > 2) taps.length = 0;
  taps.push({ p, s: playing ? heardNow() : null });
  if (taps.length > 10) taps.shift();
  if (taps.length >= 3) {
    const iv = (taps[taps.length - 1].p - taps[0].p) / (taps.length - 1);
    setBpm(60 / iv, true);
  }
  // line the grid up with where the taps landed (average, so one sloppy tap doesn't throw it)
  const spb = 60 / A.bpm; let sx = 0, sy = 0, n = 0;
  for (const k of taps) if (k.s != null) { const a = 2 * Math.PI * (k.s % spb) / spb; sx += Math.cos(a); sy += Math.sin(a); n++; }
  if (n) { A.offset = ((Math.atan2(sy, sx) / (2 * Math.PI)) * spb + spb) % spb; setShift(0); }
  status(taps.length >= 3 ? `Tap tempo: ${A.bpm} BPM. Keep tapping along to refine it.` : 'Keep tapping along with the beat…');
}
function beatHere() {
  if (!A || !playing) { status('Play the song, then press "Beat is here" right on a beat.'); return; }
  A.offset = heardNow(); setShift(0);
  status('Beat grid moved so a beat lands there. Turn on the click to check it.');
}
// Soft click on every beat, scheduled just ahead so it stays exactly in time (preview only, never recorded)
function scheduleClicks(t) {
  if (!playing || recording || !$('#clickOn').checked) { clickK = null; return; }
  const spb = 60 / A.bpm, off = gridOffset();
  if (clickK == null) clickK = Math.ceil((t - off) / spb);
  while (off + clickK * spb < t + 0.25) {
    const bt = off + clickK * spb;
    if (bt >= t - 0.01) {
      const at = startedAt + bt, o = ac.createOscillator(), gn = ac.createGain();
      o.frequency.value = ((clickK % 4) + 4) % 4 === 0 ? 1700 : 1100;
      gn.gain.setValueAtTime(0.0001, at);
      gn.gain.exponentialRampToValueAtTime(0.45, at + 0.002);
      gn.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
      o.connect(gn); gn.connect(ac.destination);
      o.start(at); o.stop(at + 0.06);
    }
    clickK++;
  }
}
function beatDot(t) {
  const el = $('#beatDot'); if (!el) return;
  const spb = 60 / A.bpm, ph = (((t - lat() - gridOffset()) / spb) % 1 + 1) % 1;
  el.classList.toggle('on', playing && ph < 0.14);
}
async function addImages(key, files) {
  for (const f of files) { try { IM[key].push(await createImageBitmap(f)); } catch (e) {} }
  $('#n-' + key).textContent = IM[key].length; lastSwap = null;
}

// ---------- export ----------
function pickMime() {
  if (!window.MediaRecorder) return '';
  return ['video/mp4;codecs=avc1.64002A,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find(m => MediaRecorder.isTypeSupported(m)) || '';
}
const safeName = s => s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'lyricfy';
function setRecUI(on) {
  const ex = $('#export');
  ex.textContent = on ? 'Cancel' : 'Export video';
  ex.classList.toggle('primary', !on); ex.classList.toggle('danger', on);
  ['#play', '#seek', '#file', '#bpm', '#half', '#dbl', '#lyrFile'].forEach(s => { $(s).disabled = on; });
  $$('input[name=aspect], .tabs button').forEach(e => { e.disabled = on; });
  updateTapUI();
}
// Preferred export: H.264 video + AAC audio written straight into a normal MP4 (plays everywhere:
// Windows Photos, phones, WhatsApp). The old MediaRecorder route is kept as a fallback.
let X = null;
const EXPORT_FPS = 60;
async function pickWebCodecs() {
  if (!window.VideoEncoder || !window.AudioEncoder || !window.VideoFrame || !window.AudioData || !window.Mp4Muxer) return null;
  const sr = track.buffer.sampleRate;
  try {
    const a = { codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: 2, bitrate: 192e3 };
    if (!(await AudioEncoder.isConfigSupported(a)).supported) return null;
    for (const codec of ['avc1.64002A', 'avc1.4D002A', 'avc1.42002A']) {
      const v = { codec, width: W, height: H, bitrate: 8e6, framerate: EXPORT_FPS, latencyMode: 'quality' };
      const r = await VideoEncoder.isConfigSupported(v);
      if (r.supported) return { v: r.config || v, a };
    }
  } catch (e) {}
  return null;
}
function captureFrame(t) {
  const x = X; if (!x || x.err || x.done || t < 0) return;
  const target = Math.floor(t * EXPORT_FPS);
  if (target < x.next || x.venc.encodeQueueSize > 60) return;
  const base = new VideoFrame(cv, { timestamp: 0 });
  // If the page was slow, repeat the picture so the video keeps a steady frame rate
  for (let i = Math.max(x.next, target - 10); i <= target; i++) {
    const f = new VideoFrame(base, { timestamp: Math.round(i * 1e6 / EXPORT_FPS), duration: Math.round(1e6 / EXPORT_FPS) });
    x.venc.encode(f, { keyFrame: x.n % (EXPORT_FPS * 2) === 0 }); x.n++; f.close();
  }
  base.close(); x.next = target + 1;
}
async function startExportWC(cfg) {
  const target = new Mp4Muxer.ArrayBufferTarget();
  const muxer = new Mp4Muxer.Muxer({
    target, fastStart: 'in-memory', firstTimestampBehavior: 'offset',
    video: { codec: 'avc', width: W, height: H, frameRate: EXPORT_FPS },
    audio: { codec: 'aac', sampleRate: cfg.a.sampleRate, numberOfChannels: 2 }
  });
  const x = X = { muxer, target, cfg, next: 0, n: 0, err: null, done: false, tag: mode, name: track.name };
  x.venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { x.err = e; } });
  x.venc.configure(cfg.v);
  cancelRec = false; wordIdx = 0; lastSwap = null; resetDet(); streamK = -2;
  recording = true; setRecUI(true);
  await play(0);
  status(`Recording in real time (${fmt(track.buffer.duration)}). Keep this tab open and on screen until the song ends.`);
}
async function finishExportWC() {
  const x = X; if (!x || x.done) return;
  x.done = true;
  status('Finishing the video…');
  try {
    await x.venc.flush(); x.venc.close();
    if (x.err) throw x.err;
    // Audio goes in straight from the decoded song, so it is clean and perfectly in step
    const b = track.buffer, sr = b.sampleRate, n = b.length, ch0 = b.getChannelData(0), ch1 = b.numberOfChannels > 1 ? b.getChannelData(1) : ch0;
    const aenc = new AudioEncoder({ output: (c, m) => x.muxer.addAudioChunk(c, m), error: e => { x.err = e; } });
    aenc.configure(x.cfg.a);
    const STEP = 4096;
    for (let p = 0; p < n; p += STEP) {
      const len = Math.min(STEP, n - p), d = new Float32Array(len * 2);
      d.set(ch0.subarray(p, p + len), 0); d.set(ch1.subarray(p, p + len), len);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: len, numberOfChannels: 2, timestamp: Math.round(p / sr * 1e6), data: d });
      aenc.encode(ad); ad.close();
      if (aenc.encodeQueueSize > 40) await new Promise(r => setTimeout(r, 0));
    }
    await aenc.flush(); aenc.close();
    if (x.err) throw x.err;
    x.muxer.finalize();
    const blob = new Blob([x.target.buffer], { type: 'video/mp4' });
    download(blob, `${safeName(x.name)}-${x.tag}.mp4`);
    status(`Saved MP4 (${(blob.size / 1e6).toFixed(1)} MB).`);
  } catch (e) {
    status('Export failed: ' + (e && e.message ? e.message : e));
  }
  X = null; recording = false; setRecUI(false);
}
async function startExport() {
  if (!track.buffer || recording) return;
  stopTap();
  ensureCtx(); await ac.resume(); pause();
  const cfg = await pickWebCodecs();
  if (cfg) { try { await startExportWC(cfg); return; } catch (e) { X = null; recording = false; setRecUI(false); status('Standard export failed (' + (e.message || e) + '), trying the basic recorder…'); } }
  if (!window.MediaRecorder || !cv.captureStream) { status("This browser can't record video. Use Chrome or Edge."); return; }
  const stream = cv.captureStream(60);
  recDest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
  const mime = pickMime(), chunks = [], tag = mode;
  try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 16e6, audioBitsPerSecond: 256e3 } : {}); }
  catch (e) { status("Couldn't start the recorder in this browser."); return; }
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onerror = () => status('Recording failed. Try again, or switch to Chrome.');
  rec.onstop = () => {
    recording = false; setRecUI(false);
    stream.getVideoTracks().forEach(t => t.stop());
    if (cancelRec) { status('Export cancelled.'); return; }
    const type = rec.mimeType || mime || 'video/webm', ext = type.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type });
    download(blob, `${safeName(track.name)}-${tag}.${ext}`);
    status(`Saved ${ext.toUpperCase()} (${(blob.size / 1e6).toFixed(1)} MB). This browser can't make a standard MP4, so it may not open everywhere.`);
  };
  cancelRec = false; wordIdx = 0; lastSwap = null; resetDet(); streamK = -2;
  recording = true; setRecUI(true);
  rec.start(500);
  await play(0);
  status(`Recording in real time (${fmt(track.buffer.duration)}). Keep this tab open and on screen until the song ends.`);
}
function onSongEnd() {
  updatePlayBtn();
  if (tap) stopTap();
  if (recording && X) setTimeout(finishExportWC, 150);
  else if (recording && rec && rec.state !== 'inactive') setTimeout(() => rec.stop(), 150);
}
function cancelExport() {
  cancelRec = true; pause();
  if (X) {
    const x = X; X = null; x.done = true;
    try { x.venc.close(); } catch (e) {}
    recording = false; setRecUI(false); status('Export cancelled.');
    return;
  }
  if (rec && rec.state !== 'inactive') rec.stop();
}

// ---------- events ----------
$('#side').addEventListener('input', e => {
  const el = e.target;
  if (el.type === 'file') return;
  readSettings(); readLyricSettings();
  if (el.id === 'drop') buildDropMask();
  if (el.name === 'aspect') setAspect(el.value);
  if (['words', 'split', 'upper'].includes(el.id) || el.dataset.fg !== undefined) lastSwap = null;
  if (el.id === 'lyr') parseTextarea();
  if (el.closest('#lyricSecs')) lyrCache.clear();
});
$('#file').addEventListener('change', e => { loadFile(e.target.files[0]); e.target.value = ''; });
$('#bpm').addEventListener('change', () => setBpm(parseFloat($('#bpm').value)));
$('#half').addEventListener('click', () => A && setBpm(A.bpm / 2, true));
$('#dbl').addEventListener('click', () => A && setBpm(A.bpm * 2, true));
$('#tapTempo').addEventListener('pointerdown', e => { e.preventDefault(); tapTempo(); });
$('#beatHere').addEventListener('click', beatHere);
$('#beatShift').addEventListener('input', e => { if (A) { A.shift = +e.target.value; clickK = null; lastSwap = null; } });
$$('input[data-img]').forEach(inp => inp.addEventListener('change', () => { addImages(inp.dataset.img, [...inp.files]); inp.value = ''; }));
$$('[data-clear]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.clear; IM[k] = []; $('#n-' + k).textContent = '0'; lastSwap = null; }));
$('#play').addEventListener('click', () => { playing ? pause() : play(pauseAt); });
$('#export').addEventListener('click', () => { recording ? cancelExport() : startExport(); });
const seek = $('#seek');
seek.addEventListener('pointerdown', () => { seeking = true; });
seek.addEventListener('input', () => { seeking = true; if (track.buffer) $('#time').textContent = `${fmt(seek.value / 1000 * track.buffer.duration)} / ${fmt(track.buffer.duration)}`; });
seek.addEventListener('change', () => { seekTo(seek.value / 1000 * (track.buffer ? track.buffer.duration : 0)); seeking = false; });

cv.addEventListener('pointerdown', e => { if (tap) { e.preventDefault(); doTap(); } });
cv.addEventListener('click', () => {
  if (recording || tap) return;
  if (!track.buffer) $('#file').click(); else (playing ? pause() : play(pauseAt));
});
const stage = $('#stage');
stage.addEventListener('dragover', e => { e.preventDefault(); if (!recording) stage.classList.add('drag'); });
stage.addEventListener('dragleave', () => stage.classList.remove('drag'));
stage.addEventListener('drop', e => {
  e.preventDefault(); stage.classList.remove('drag');
  const f = [...e.dataTransfer.files].find(f => /^(audio|video)\//.test(f.type) || /\.(mp3|wav|ogg|m4a|flac|aac|mp4)$/i.test(f.name));
  if (f) loadFile(f);
});
const isTyping = el => el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' ||
  (el.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'file', 'color', 'button'].includes(el.type));
document.addEventListener('keydown', e => {
  if (!$('#gate').hidden) return;
  const typing = isTyping(e.target);
  if (e.code === 'KeyT' && !typing && !tap && !recording && !e.repeat && A && playing) { e.preventDefault(); tapTempo(); return; }
  if (tap && !typing) {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) doTap(); return; }
    if (e.code === 'Backspace') { e.preventDefault(); undoTap(); return; }
    if (e.code === 'Escape') { e.preventDefault(); stopTap(); return; }
  }
  if (e.code !== 'Space' || typing || e.target.tagName === 'BUTTON') return;
  if (!track.buffer || recording) return;
  e.preventDefault(); playing ? pause() : play(pauseAt);
});
document.addEventListener('keyup', e => { if (tap && e.code === 'Space' && !isTyping(e.target)) e.preventDefault(); });
$$('.tabs button').forEach(b => b.addEventListener('click', () => {
  if (recording) return;
  stopTap();
  mode = b.dataset.mode;
  $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  $('#flashSecs').hidden = mode !== 'flash';
  $('#flashWarn').hidden = mode !== 'flash';
  $('#lyricSecs').hidden = mode === 'flash';
  readLyricSettings(); showCoverUI();
  streamK = -2; lastSwap = null;
}));

// ---------- init ----------
initGate();
readSettings(); readLyricSettings();
setAspect('16:9');
bump();
async function loadLocalFace([f, w]) {
  const ff = new FontFace(f, `url(${faceFile(f, w)}) format("woff2")`, { weight: String(w), display: 'swap' });
  await ff.load(); document.fonts.add(ff);
}
async function loadFonts() {
  let local = false;
  if (location.protocol !== 'file:') { try { await loadLocalFace(FACES[0]); local = true; } catch (e) {} }
  if (local) await Promise.all(FACES.slice(1).map(fw => loadLocalFace(fw).catch(() => {})));
  else {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = GOOGLE_FONTS_CSS;
    const done = new Promise(r => { l.onload = r; l.onerror = r; });
    document.head.appendChild(l); await done;
    const toLoad = FONTS.map(f => fontStr(80, f)).concat(Object.values(LFONTS).map(f => fontStr(80, f)), ['400 40px Inter', '600 40px Inter']);
    await Promise.all(toLoad.map(s => document.fonts.load(s).catch(() => {})));
  }
  lastSwap = null; lyrCache.clear();
}
loadFonts();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
requestAnimationFrame(frame);
