'use strict';
// Shared setup: constants, settings, state, audio playback and beat analysis.

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const cv = $('#cv'), g = cv.getContext('2d');
const buf = document.createElement('canvas'), bx = buf.getContext('2d');
const chan = document.createElement('canvas'), cx = chan.getContext('2d');
let W = 1920, H = 1080;


const FONTS = [
  ['Anton',400,'heavy'],['Archivo Black',400,'heavy'],['Bebas Neue',400,'heavy'],['Bowlby One',400,'heavy'],
  ['Bungee',400,'heavy'],['Russo One',400,'heavy'],['Rubik Mono One',400,'heavy'],['Teko',700,'heavy'],['Black Ops One',400,'heavy'],
  ['UnifrakturMaguntia',400,'gothic'],['Pirata One',400,'gothic'],['New Rocker',400,'gothic'],['Metal Mania',400,'gothic'],['Rye',400,'gothic'],
  ['Creepster',400,'grunge'],['Nosifer',400,'grunge'],['Rubik Wet Paint',400,'grunge'],['Rubik Glitch',400,'grunge'],['Permanent Marker',400,'grunge'],
  ['Press Start 2P',400,'retro'],['Silkscreen',700,'retro'],['Monoton',400,'retro'],['Orbitron',900,'retro'],['Righteous',400,'retro'],['Faster One',400,'retro']
];
const LFONTS = {
  anton:['Anton',400], archivo:['Archivo Black',400], bebas:['Bebas Neue',400], inter:['Inter',700], playfair:['Playfair Display',700],
  marker:['Permanent Marker',400], pixel:['Press Start 2P',400], gothic:['UnifrakturMaguntia',400], righteous:['Righteous',400], bungee:['Bungee',400]
};
const STYLE_FONT = { pop:'archivo', slant:'archivo', stream:'inter', type:'playfair', big:'anton', blur:'inter' };
const PALETTES = [
  {n:'Mono',  bg:'#000000', fg:'#ffffff', ac:'#ffffff'},
  {n:'Blood', bg:'#000000', fg:'#ffffff', ac:'#ff1530'},
  {n:'Acid',  bg:'#050505', fg:'#d4ff00', ac:'#ff00d4'},
  {n:'Ice',   bg:'#02050c', fg:'#e9f7ff', ac:'#00aaff'},
  {n:'Vapor', bg:'#14001f', fg:'#ff71ce', ac:'#01cdfe'},
  {n:'Gold',  bg:'#0a0700', fg:'#ffd23f', ac:'#ff6b00'}
];
const SHAPES = ['checker','circles','rings','stripes','dots','bars'];
const GLY = '!@#$%&*?/\\|<>[]{}=+~^░▒▓█';
const TAP_COMP = 0.08;
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = x => 1 - Math.pow(1 - x, 3);
const fontStr = (px, f) => `${f[1]} ${Math.max(1, Math.round(px))}px "${f[0]}", Impact, sans-serif`;
const fmt = s => { s = Math.max(0, s || 0); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
const fmtT = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
const esc = s => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const status = msg => { $('#status').textContent = msg; };
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };

PALETTES.forEach((p, i) => $('#pal').add(new Option(p.n, i)));
$('#pal').value = '1';

// ---------- settings ----------
const S = {}, L = {};
function readSettings() {
  S.split = $('#split').value;
  S.upper = $('#upper').checked;
  S.swap = +$('#swap').value;
  S.sens = +$('#sens').value;
  S.drop = +$('#drop').value / 100;
  S.pal = +$('#pal').value;
  S.fx = $$('[data-fx]').filter(e => e.checked).map(e => e.dataset.fx);
  S.groups = $$('[data-fg]').filter(e => e.checked).map(e => e.dataset.fg);
  S.shapes = $('#shapes').checked;
  S.bwImg = $('#bwimg').checked;
  S.invBeat = $('#invbeat').checked;
  S.flick = +$('#flick').value / 100;
  S.flickSpd = +$('#flickspd').value;
  S.inten = +$('#inten').value / 100;
  S.safe = $('#safe').checked;
  const raw = $('#words').value.trim();
  S.words = !raw ? [] : S.split === 'word' ? raw.split(/\s+/) : raw.split(/\n+/).map(s => s.trim()).filter(Boolean);
}
function readLyricSettings() {
  L.style = $('#lstyle').value;
  L.font = $('#lfont').value;
  L.size = +$('#lsize').value / 100;
  L.caps = $('#lcaps').checked;
  L.col = $('#lcol').value; L.hi = $('#lhi').value; L.glow = $('#lglow').value;
  L.pulse = $('#lpulse').value;
  L.pulseEvery = +$('#lpulseN').value || 1;
  $('#lpulseN').disabled = L.pulse !== 'grid';
  L.bg = $('#lbg').value;
  if (mode === 'cover' && L.bg === 'card') L.bg = 'blur';   // photos take the card's place in Cover mode
  L.viz = $('#lviz').value;
  L.intro = $('#lintro').checked;
  L.title = $('#ltitle').value.trim();
  L.artist = $('#lartist').value.trim();
  L.offset = +$('#loffset').value;
}
const FMT = {
  sens: v => (+v).toFixed(2) + '×', drop: v => v + '%', inten: v => v + '%', lsize: v => v + '%',
  beatShift: v => `${+v > 0 ? '+' : ''}${Math.round(v * 1000)} ms`,
  flick: v => +v === 0 ? 'Off' : v + '%', flickspd: v => `every ${v} frame${v > 1 ? 's' : ''}`,
  loffset: v => +v === 0 ? '0 s' : (+v > 0 ? `${(+v).toFixed(2)} s later` : `${(-v).toFixed(2)} s earlier`)
};
$$('.rng input').forEach(r => {
  const o = r.parentElement.querySelector('output');
  const up = () => { o.textContent = (FMT[r.id] || (v => v))(r.value); };
  r.addEventListener('input', up); up();
});
const activeFonts = () => { const a = FONTS.filter(f => S.groups.includes(f[2])); return a.length ? a : FONTS; };

// ---------- state ----------
const track = { buffer: null, name: '' };
let A = null;
let ac = null, an = null, recDest = null, src = null, freq = null, timeData = null;
let startedAt = 0, pauseAt = 0, playing = false, seeking = false;
let mode = 'flash', recording = false, rec = null, cancelRec = false;
const IM = { any: [], kick: [], snare: [], hat: [], drop: [] };
const C = { word: '', font: FONTS[0], type: 'text', img: null, shape: 'checker', seed: 0, inv: false, textCol: 'fg', layout: null, dropImg: null };
let wordIdx = 0, lastSwap = null, flashAt = -9, lastFlash = -9, flashFx = [], hit = null, frameN = 0;
const D = {};
function resetDet() { for (const k of ['kick', 'snare', 'hat']) D[k] = { avg: 0, last: -9 }; }
resetDet();

// lyrics state
const LY = { lines: [], ver: 0 };
let timedCache = null, lyrCache = new Map(), tap = null, sel = null, curRow = -1;
let streamK = -2, streamAt = 0, pulseAt = -9;
let clickK = null;   // next beat the click track will play
// The beat grid: where beats fall = detected (or tapped) start + the nudge slider
const gridOffset = () => A.offset + (A.shift || 0);
const cover = { img: null, blur: null, user: false };
let autoMeta = { title: '', artist: '' };

// ---------- canvas size ----------
function setAspect(a) {
  if (a === '9:16') { W = 1080; H = 1920; } else { W = 1920; H = 1080; }
  for (const c of [cv, buf, chan]) { c.width = W; c.height = H; }
  C.layout = layoutText(C.word, C.font);
  buildCover(); lyrCache.clear();
}

// ---------- audio ----------
function ensureCtx() {
  if (ac) return;
  ac = new (window.AudioContext || window.webkitAudioContext)();
  an = ac.createAnalyser();
  an.fftSize = 2048; an.smoothingTimeConstant = 0.15; an.minDecibels = -85; an.maxDecibels = -10;
  freq = new Uint8Array(an.frequencyBinCount);
  timeData = new Uint8Array(an.fftSize);
  recDest = ac.createMediaStreamDestination();
  an.connect(ac.destination);
  an.connect(recDest);
}
const curTime = () => playing ? ac.currentTime - startedAt : pauseAt;
const lat = () => ac ? (ac.outputLatency || ac.baseLatency || 0) : 0;
const lyrTime = () => curTime() - (recording ? 0 : lat());
function stopSrc() {
  if (!src) return;
  const s = src; src = null;
  try { s.stop(); } catch (e) {}
  s.disconnect();
}
async function play(from = pauseAt) {
  if (!track.buffer) return;
  ensureCtx(); await ac.resume(); stopSrc();
  from = Math.max(0, Math.min(from, track.buffer.duration - 0.05));
  const s = ac.createBufferSource();
  s.buffer = track.buffer; s.connect(an);
  s.onended = () => { if (src !== s) return; src = null; playing = false; pauseAt = 0; onSongEnd(); };
  s.start(0, from);
  src = s; startedAt = ac.currentTime - from; playing = true; lastSwap = null; clickK = null;
  updatePlayBtn();
}
function pause() {
  if (!playing) return;
  pauseAt = curTime(); stopSrc(); playing = false; updatePlayBtn();
}
function seekTo(x) {
  if (!track.buffer) return;
  x = clamp(x, 0, track.buffer.duration - 0.05);
  if (playing) play(x); else pauseAt = x;
  lastSwap = null;
}
function updatePlayBtn() {
  $('#play').textContent = playing ? '❚❚' : '▶';
  $('#play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
}
function band(lo, hi) {
  const hz = ac.sampleRate / an.fftSize;
  const a = Math.max(1, Math.floor(lo / hz)), b = Math.min(freq.length - 1, Math.ceil(hi / hz));
  let s = 0; for (let i = a; i <= b; i++) s += freq[i];
  return s / ((b - a + 1) * 255);
}
function det(k, v, base, cool, now) {
  const d = D[k], f = 1 + (base - 1) / S.sens;
  const isHit = v > d.avg * f + 0.03 && v > 0.12 && now - d.last > cool;
  d.avg = d.avg * 0.92 + v * 0.08;
  if (isHit) d.last = now;
  return isHit;
}

// ---------- offline analysis: BPM, beat phase, drop sections ----------
async function analyze(b) {
  const sr = 11025, len = Math.max(1, Math.ceil(b.duration * sr));
  const off = new OfflineAudioContext(1, len, sr);
  const s = off.createBufferSource(); s.buffer = b;
  const lp = off.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150;
  s.connect(lp); lp.connect(off.destination); s.start();
  const d = (await off.startRendering()).getChannelData(0);
  const hop = 128, n = Math.floor(d.length / hop), fps = sr / hop;
  const env = new Float32Array(n), on = new Float32Array(n);
  for (let i = 0; i < n; i++) { let sum = 0; const o = i * hop; for (let j = 0; j < hop; j++) { const v = d[o + j]; sum += v * v; } env[i] = Math.sqrt(sum / hop); }
  let mx = 0;
  for (let i = 1; i < n; i++) { on[i] = Math.max(0, env[i] - env[i - 1]); if (on[i] > mx) mx = on[i]; }
  if (mx > 0) for (let i = 0; i < n; i++) on[i] /= mx;
  A = { fps, env, on, bpm: 120, offset: 0, shift: 0, drop: null };
  const r = detectBpm(on, fps);
  A.bpm = r.bpm; A.offset = r.offset;
  buildDropMask();
}
function detectBpm(on, fps) {
  const n = on.length, segN = Math.min(n, Math.round(fps * 150)), st = Math.max(0, Math.floor((n - segN) / 2));
  const seg = on.subarray(st, st + segN);
  const score = bpm => {
    const lag = 60 * fps / bpm, li = Math.floor(lag), fr = lag - li; let s = 0;
    for (let i = 0; i + li + 1 < seg.length; i++) s += seg[i] * (seg[i + li] * (1 - fr) + seg[i + li + 1] * fr);
    return s;
  };
  let best = 120, bs = -1;
  for (let b = 60; b <= 180; b += 0.5) { const v = score(b); if (v > bs) { bs = v; best = b; } }
  if (bs <= 0) return { bpm: 120, offset: 0 };
  if (best < 85 && score(best * 2) > 0.7 * bs) best *= 2;
  else if (best > 170 && score(best / 2) > 0.7 * bs) best /= 2;
  let rb = best, rs = score(best);
  for (let b = best - 0.5; b <= best + 0.5; b += 0.1) { const v = score(b); if (v > rs) { rs = v; rb = b; } }
  const bpm = Math.round(rb * 10) / 10;
  return { bpm, offset: findPhase(on, fps, bpm) };
}
function findPhase(on, fps, bpm) {
  const p = 60 * fps / bpm; let bestP = 0, bs = -1;
  for (let ph = 0; ph < p; ph++) {
    let s = 0; for (let x = ph; x < on.length; x += p) s += on[Math.round(x)] || 0;
    if (s > bs) { bs = s; bestP = ph; }
  }
  return bestP / fps;
}
function buildDropMask() {
  if (!A) return;
  const { env, fps } = A, n = env.length, h = Math.round(fps * 0.75);
  const P = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) P[i + 1] = P[i] + env[i];
  const sm = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - h), b = Math.min(n, i + h); sm[i] = (P[b] - P[a]) / (b - a); }
  const mask = new Uint8Array(n);
  if (S.drop > 0 && n > 1) {
    const sorted = Float32Array.from(sm).sort();
    const thr = sorted[Math.floor((1 - S.drop) * (n - 1))];
    for (let i = 0; i < n; i++) mask[i] = sm[i] >= thr && thr > 0.001 ? 1 : 0;
    let i = 0;
    while (i < n) {
      if (mask[i]) { let j = i; while (j < n && mask[j]) j++; if (j - i < fps * 2) mask.fill(0, i, j); i = j; }
      else i++;
    }
  }
  A.drop = mask;
}
const inDropAt = t => !!(A && A.drop && A.drop[Math.floor(t * A.fps)]);


// ---------- shared drawing helpers ----------
function drawCoverTo(ctx, img, w, h, zoom = 1, ox = 0, oy = 0) {
  const s = Math.max(w / img.width, h / img.height) * zoom, dw = img.width * s, dh = img.height * s;
  ctx.drawImage(img, ox + (w - dw) / 2, oy + (h - dh) / 2, dw, dh);
}

// ---------- shared drawing helpers ----------
function resetCtx() {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.filter = 'none'; g.shadowBlur = 0; g.shadowOffsetY = 0; g.shadowColor = 'transparent';
}

// ---------- shared drawing helpers ----------
function drawIdle(msg, sub) {
  resetCtx();
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const m = Math.min(W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.font = fontStr(m * 0.15, FONTS[0]); g.fillText(msg, W / 2, H / 2 - m * 0.03);
  g.fillStyle = '#8d8d9c'; g.font = `600 ${Math.round(m * 0.032)}px Inter, sans-serif`; g.fillText(sub, W / 2, H / 2 + m * 0.11);
}
