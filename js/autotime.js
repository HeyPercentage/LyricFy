'use strict';
// Auto-timing: Whisper listens to the vocals (in your browser) and times your lyrics line by line or word by word.
// With no lyrics pasted, it writes a rough draft instead.

const AT = { worker: null, busy: false, cancelled: false, stem: null, stemName: '', jobs: new Map(), nextId: 1, dl: {}, startedAt: 0, tick: null };
const SR16 = 16000;

// ---------- UI ----------
function atUI() {
  const can = !!track.buffer && !AT.busy && !recording;
  $('#atRun').disabled = !can;
  $('#atRun').textContent = LY.lines.length ? 'Auto-time lyrics' : 'Transcribe a draft';
  $('#atCancel').hidden = !AT.busy;
  $('#stemFile').disabled = AT.busy;
  $('#stemClear').disabled = AT.busy || !AT.stem;
}
function atMsg(text, pct) {
  $('#atMsg').textContent = text;
  const bar = $('#atBar');
  bar.hidden = pct == null;
  if (pct != null) bar.firstElementChild.style.width = `${Math.round(clamp(pct) * 100)}%`;
}
function atModel() {
  const size = $('#atModel').value, lang = $('#atLang').value;
  return `onnx-community/whisper-${size}${lang === 'en' ? '.en' : ''}_timestamped`;
}
function clearStem() {
  AT.stem = null; AT.stemName = '';
  $('#stemInfo').textContent = 'None (uses the full song)';
  atUI();
}

// ---------- worker ----------
function getWorker() {
  if (AT.worker) return AT.worker;
  const w = new Worker('js/whisper-worker.js', { type: 'module' });
  w.onmessage = ({ data }) => {
    if (data.type === 'download') {
      AT.dl[data.file] = { loaded: data.done ? (AT.dl[data.file] || {}).total || data.loaded : data.loaded, total: data.total || (AT.dl[data.file] || {}).total || 0 };
      let got = 0, all = 0;
      for (const f of Object.values(AT.dl)) { got += f.loaded; all += f.total; }
      if (all > 0 && got < all) atMsg(`Downloading the model (first time only): ${(got / 1e6).toFixed(0)} of ${(all / 1e6).toFixed(0)} MB`, got / all);
    } else if (data.type === 'status') atMsg(data.text, null);
    else {
      const job = AT.jobs.get(data.id); if (!job) return;
      AT.jobs.delete(data.id);
      data.type === 'result' ? job.resolve(data) : job.reject(new Error(data.message));
    }
  };
  w.onerror = e => { for (const j of AT.jobs.values()) j.reject(new Error(e.message || 'The speech model crashed.')); AT.jobs.clear(); killWorker(); };
  return (AT.worker = w);
}
function killWorker() { if (AT.worker) { AT.worker.terminate(); AT.worker = null; } }
function ask(model, audio, language) {
  const id = AT.nextId++;
  return new Promise((resolve, reject) => {
    AT.jobs.set(id, { resolve, reject });
    getWorker().postMessage({ id, model, audio, language }, [audio.buffer]);
  });
}

// ---------- audio prep ----------
async function to16k(buf) {
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * SR16), SR16);
  const s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start();
  return (await off.startRendering()).getChannelData(0);
}
const rms = (a, s = 0, e = a.length) => { let x = 0; for (let i = s; i < e; i++) x += a[i] * a[i]; return Math.sqrt(x / Math.max(1, e - s)); };
// Whisper hears 30 seconds at a time, so cut the song into ~25 s pieces at the quietest moments.
function splitPieces(pcm) {
  const hop = SR16 / 10, frames = Math.floor(pcm.length / hop), en = new Float32Array(frames);
  for (let i = 0; i < frames; i++) en[i] = rms(pcm, i * hop, (i + 1) * hop);
  const out = []; let p = 0;
  while (p < frames) {
    if (frames - p <= 280) { out.push([p * hop, pcm.length]); break; }
    let best = p + 250, bv = Infinity;
    for (let f = p + 150; f <= p + 280 && f < frames; f++) { const v = en[f] + (en[f - 1] || 0) + (en[f + 1] || 0); if (v < bv) { bv = v; best = f; } }
    out.push([p * hop, best * hop]); p = best;
  }
  return out;
}

// ---------- matching Whisper's words to your lyrics ----------
const normW = s => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]/gu, '');
function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
function wordScore(a, b) {
  if (!a || !b) return -0.8;
  const s = a === b ? 1 : 1 - lev(a, b) / Math.max(a.length, b.length);
  return s >= 0.75 ? 2 * s : s >= 0.5 ? s - 0.2 : -0.8;
}
// Lines up the two word lists in order (like a diff), so repeated choruses still land in the right place.
function alignWords(lw, rw) {
  const n = lw.length, m = rw.length, GAP = -0.4, W1 = m + 1;
  const S = new Float32Array((n + 1) * W1), B = new Uint8Array((n + 1) * W1);
  for (let i = 1; i <= n; i++) { S[i * W1] = i * GAP; B[i * W1] = 1; }
  for (let j = 1; j <= m; j++) { S[j] = j * GAP; B[j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const d = S[(i - 1) * W1 + j - 1] + wordScore(lw[i - 1].n, rw[j - 1].n), u = S[(i - 1) * W1 + j] + GAP, l = S[i * W1 + j - 1] + GAP;
    if (d >= u && d >= l) { S[i * W1 + j] = d; B[i * W1 + j] = 0; }
    else if (u >= l) { S[i * W1 + j] = u; B[i * W1 + j] = 1; }
    else { S[i * W1 + j] = l; B[i * W1 + j] = 2; }
  }
  const match = new Array(n).fill(-1);
  for (let i = n, j = m; i > 0 || j > 0;) {
    const b = B[i * W1 + j];
    if (i > 0 && j > 0 && b === 0) { if (wordScore(lw[i - 1].n, rw[j - 1].n) > 0) match[i - 1] = j - 1; i--; j--; }
    else if (i > 0 && (b === 1 || j === 0)) i--;
    else j--;
  }
  return match;
}
// Words Whisper didn't hear get a time spread between the nearest words it did hear.
function fillTimes(times) {
  const n = times.length, known = [];
  times.forEach((t, i) => { if (t != null) known.push(i); });
  if (!known.length) return null;
  const out = times.slice();
  for (let i = 0; i < known[0]; i++) out[i] = Math.max(0, out[known[0]] - (known[0] - i) * 0.35);
  for (let k = 0; k < known.length - 1; k++) {
    const a = known[k], b = known[k + 1];
    for (let i = a + 1; i < b; i++) out[i] = out[a] + (out[b] - out[a]) * (i - a) / (b - a);
  }
  const last = known[known.length - 1];
  for (let i = last + 1; i < n; i++) out[i] = out[last] + (i - last) * 0.35;
  for (let i = 1; i < n; i++) if (out[i] < out[i - 1]) out[i] = out[i - 1];
  return out;
}
const r2 = x => Math.round(x * 100) / 100;

function applyToLyrics(heard, wordMode) {
  const lw = [];
  LY.lines.forEach((l, li) => l.text.split(/\s+/).filter(Boolean).forEach((w, wi) => lw.push({ n: normW(w), li, wi })));
  const match = alignWords(lw, heard);
  const hits = match.filter(j => j >= 0).length;
  const times = fillTimes(match.map(j => (j >= 0 ? heard[j].start : null)));
  if (!times) return 0;
  LY.lines.forEach(l => { l.t = null; l.w = null; });
  lw.forEach((o, k) => {
    const l = LY.lines[o.li];
    if (o.wi === 0) { l.t = r2(times[k]); l.w = []; }
    l.w.push(r2(times[k]));
  });
  if (!wordMode) LY.lines.forEach(l => { l.w = null; });
  bump();
  return lw.length ? hits / lw.length : 0;
}
function draftFromWords(heard, wordMode) {
  const lines = []; let cur = null;
  heard.forEach((h, i) => {
    const gap = i ? h.start - heard[i - 1].end : 99, n = cur ? cur.words.length : 0;
    if (!cur || gap > 0.7 || (n >= 8 && gap > 0.25) || n >= 12) { cur = { words: [], w: [] }; lines.push(cur); }
    cur.words.push(h.text); cur.w.push(r2(h.start));
  });
  applyLyrics(lines.map(l => ({ text: l.words.join(' '), t: l.w[0], w: wordMode ? l.w : null })));
  return lines.length;
}

// ---------- run ----------
async function runAutoTime() {
  if (AT.busy || !track.buffer || recording) return;
  const hasLyrics = LY.lines.length > 0;
  if (hasLyrics && LY.lines.some(l => l.t != null) && !confirm('Replace the current timing with auto-timing?')) return;
  stopTap(); pause();
  AT.busy = true; AT.cancelled = false; AT.dl = {}; atUI();
  AT.startedAt = performance.now();
  const wordMode = $('#atMode').value === 'word', model = atModel(), lang = $('#atLang').value;
  try {
    atMsg('Preparing the audio…', 0);
    const pcm = await to16k(AT.stem || track.buffer);
    const pieces = splitPieces(pcm), heard = [];
    let device = '';
    for (let i = 0; i < pieces.length; i++) {
      if (AT.cancelled) return;
      const [a, b] = pieces[i];
      if (AT.stem && rms(pcm, a, b) < 0.003) continue;          // silent part of the vocal stem
      const label = `Listening: part ${i + 1} of ${pieces.length}`;
      if (i > 0 || device) atMsg(label, i / pieces.length);
      const res = await ask(model, pcm.slice(a, b), lang === 'auto' || lang === 'en' ? null : lang);
      if (AT.cancelled) return;
      device = res.device;
      atMsg(label, (i + 1) / pieces.length);
      for (const c of res.chunks) {
        const text = (c.text || '').trim();
        if (c.start == null || !text || /^[[(♪*].*[\])♪*]$/.test(text) || !normW(text)) continue;
        heard.push({ text, n: normW(text), start: c.start + a / SR16, end: (c.end != null ? c.end : c.start) + a / SR16 });
      }
    }
    const secs = Math.round((performance.now() - AT.startedAt) / 1000);
    if (!heard.length) { atMsg("Whisper didn't hear any words. Try uploading the vocal stem, or the Small model.", null); return; }
    if (hasLyrics) {
      const pct = Math.round(applyToLyrics(heard, wordMode) * 100);
      const tip = pct < 50 ? ' Tip: the vocal stem or the Small model should help.' : '';
      atMsg(`Done in ${secs} s. Matched ${pct}% of your words to the vocals${wordMode ? ', timed word by word' : ''}. Press play to check, and nudge any line that's off.${tip}`, null);
      status('Auto-timing finished.');
    } else {
      const n = draftFromWords(heard, wordMode);
      atMsg(`Done in ${secs} s. Wrote a ${n}-line draft. Fix any misheard words in the lyrics box (the timing stays as long as each line keeps the same number of words).`, null);
      status('Draft lyrics written.');
    }
  } catch (e) {
    console.error(e);
    killWorker();
    atMsg(`Auto-timing failed: ${e.message || e}. Check your internet connection for the first download, or try Chrome on a computer.`, null);
  } finally {
    AT.busy = false; atUI();
  }
}
function cancelAutoTime() {
  if (!AT.busy) return;
  AT.cancelled = true; killWorker();
  for (const j of AT.jobs.values()) j.reject(new Error('cancelled'));
  AT.jobs.clear();
  AT.busy = false; atUI(); atMsg('Cancelled.', null);
}

// ---------- controls ----------
$('#atRun').addEventListener('click', runAutoTime);
$('#atCancel').addEventListener('click', cancelAutoTime);
$('#stemClear').addEventListener('click', clearStem);
$('#stemFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  ensureCtx();
  try {
    AT.stem = await ac.decodeAudioData(await f.arrayBuffer());
    AT.stemName = f.name;
    let info = `${f.name} · ${fmt(AT.stem.duration)}`;
    if (track.buffer && Math.abs(AT.stem.duration - track.buffer.duration) > 1.5) info += ' (length differs from the song: make sure it starts at the same time)';
    $('#stemInfo').textContent = info;
  } catch (err) { status("Couldn't read that vocal file."); }
  atUI();
});
