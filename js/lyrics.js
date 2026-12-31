'use strict';
// Lyrics mode: lyric timing, tapping, file import/export and lyric rendering.

// ================= LYRIC MODE =================
const disp = l => (L.caps || L.style === 'slant') ? l.text.toUpperCase() : l.text;
const fontFor = () => LFONTS[L.font === 'default' ? STYLE_FONT[L.style] : L.font] || LFONTS.inter;
const baseSize = () => Math.min(W, H) * 0.085 * L.size;

function bump() {
  LY.ver++; timedCache = null; lyrCache.clear();
  const n = LY.lines.filter(l => l.t != null).length;
  $('#lcount').textContent = LY.lines.length ? `${n} of ${LY.lines.length} lines timed` : 'No lines yet.';
  $('#lrcOut').disabled = n === 0;
  $('#lclear').disabled = n === 0;
  if (sel != null && sel >= LY.lines.length) sel = null;
  renderList(); updateTapUI();
}
const wordCount = s => s.split(/\s+/).filter(Boolean).length;
// Each line: { text, t: start time or null, w: start time of every word (word-by-word timing) or null }
function parseTextarea() {
  const texts = $('#lyr').value.split(/\r?\n/).map(s => s.trim()).filter(s => s && !/^\[[^\]]*\]$/.test(s));
  const old = LY.lines;
  LY.lines = texts.map((text, i) => {
    const o = old[i], t = o ? o.t : null;
    return { text, t, w: t != null && o.w && o.w.length === wordCount(text) ? o.w : null, s: o ? o.s : null };
  });
  bump();
}
function applyLyrics(list) {
  $('#lyr').value = list.map(l => l.text).join('\n');
  LY.lines = list.map(l => ({ text: l.text, t: l.t == null ? null : l.t, w: l.w && l.w.length === wordCount(l.text) ? l.w : null }));
  bump();
}
function getTimed() {
  if (timedCache) return timedCache;
  const T = LY.lines.map((l, i) => ({ text: l.text, t: l.t, w: l.w, i })).filter(l => l.t != null).sort((a, b) => a.t - b.t);
  const dur = track.buffer ? track.buffer.duration : 1e9;
  T.forEach((l, k) => {
    const ws = l.text.split(/\s+/).filter(Boolean);
    const nx = T[k + 1] ? T[k + 1].t : dur;
    if (l.w && l.w.length === ws.length) {           // real word-by-word timing
      let prev = l.t;
      l.wt = l.w.map(x => (prev = Math.max(prev, x)));
      l.end = Math.min(nx, Math.max(l.t + 1.5, l.wt[l.wt.length - 1] + 1.4));
      return;
    }
    l.end = Math.min(nx, l.t + Math.max(2.5, ws.length * 0.55 + 2));
    const span = Math.max(0.05, Math.min((l.end - l.t) * 0.85, ws.length * 0.5 + 0.4));
    let tot = 0; const cum = ws.map(w => (tot += w.length + 1));
    l.wt = ws.map((w, j) => l.t + span * ((cum[j] - (w.length + 1)) / tot));
  });
  return (timedCache = T);
}
function layoutWords(text, fam, wt, box, base, maxRows) {
  const words = text.split(/\s+/).filter(Boolean);
  let size = base, res = null;
  for (let k = 0; k < 18; k++) {
    const font = `${wt} ${Math.round(size)}px "${fam}", sans-serif`;
    g.font = font;
    const sp = g.measureText(' ').width;
    const ws = words.map(w => ({ text: w, width: g.measureText(w).width }));
    const rows = []; let row = [], rw = 0;
    for (const o of ws) {
      const need = row.length ? rw + sp + o.width : o.width;
      if (row.length && need > box.w) { rows.push({ items: row, w: rw }); row = [o]; rw = o.width; }
      else { row.push(o); rw = need; }
    }
    if (row.length) rows.push({ items: row, w: rw });
    const lh = size * 1.2, th = rows.length * lh, mw = Math.max(0, ...ws.map(o => o.width));
    res = { font, size, words: [] };
    let y = box.y + (box.h - th) / 2 + lh / 2;
    for (const r of rows) {
      let x = box.x + (box.w - r.w) / 2;
      for (const o of r.items) { res.words.push({ text: o.text, width: o.width, x, y }); x += o.width + sp; }
      y += lh;
    }
    if ((rows.length <= maxRows && th <= box.h && mw <= box.w) || size < 12) break;
    size *= 0.9;
  }
  return res;
}
function cachedLayout(key, fn) {
  let v = lyrCache.get(key);
  if (!v) { v = fn(); lyrCache.set(key, v); }
  return v;
}
function cardRect() {
  if (W > H) { const s = H * 0.62; return { x: W * 0.08, y: (H - s) / 2, s }; }
  const s = W * 0.72; return { x: (W - s) / 2, y: H * 0.09, s };
}
function textBox(full) {
  let b = { x: W * 0.08, y: H * 0.1, w: W * 0.84, h: H * 0.8 };
  if (isCover() && !full) return { x: W * 0.08, y: H * 0.44, w: W * 0.84, h: H * 0.48 };
  if (L.bg === 'card' && cover.img) {
    const c = cardRect();
    if (W > H) { const x = c.x + c.s + W * 0.05; b = { x, y: H * 0.12, w: W * 0.93 - x, h: H * 0.76 }; }
    else { const y = c.y + c.s + H * 0.04; b = { x: W * 0.08, y, w: W * 0.84, h: H * 0.92 - y }; }
  }
  if (L.viz !== 'off') b.h = Math.min(b.y + b.h, H * 0.84) - b.y;
  return b;
}
function buildCover() {
  if (!cover.img) { cover.blur = null; return; }
  const c = document.createElement('canvas');
  c.width = Math.round(W / 4); c.height = Math.round(H / 4);
  const x = c.getContext('2d');
  x.filter = 'blur(12px) brightness(0.5) saturate(1.3)';
  drawCoverTo(x, cover.img, c.width, c.height, 1.2);
  cover.blur = c;
}
function setCover(img, user) {
  cover.img = img; cover.user = !!(img && user);
  buildCover(); lyrCache.clear();
  $('#coverInfo').textContent = img ? (user ? 'Your image' : 'Cover from the MP3') : 'No cover art';
}
function drawLyricBg(now, pulse) {
  const useCover = cover.img && L.bg !== 'gradient';
  if (!useCover) {
    g.fillStyle = '#07070c'; g.fillRect(0, 0, W, H);
    const R = Math.max(W, H) * 0.6, cols = [L.hi, L.glow, L.glow];
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const x = W * (0.5 + 0.38 * Math.sin(now * 0.13 + i * 2.1)), y = H * (0.5 + 0.38 * Math.cos(now * 0.1 + i * 1.7));
      const gr = g.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, hexA(cols[i], 0.18 + 0.12 * pulse)); gr.addColorStop(1, hexA(cols[i], 0));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    g.globalCompositeOperation = 'source-over';
    return;
  }
  if (L.bg === 'photo') {
    drawCoverTo(g, cover.img, W, H, 1.06 + 0.04 * Math.sin(now * 0.12) + 0.015 * pulse);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, W, H);
    return;
  }
  const z = 1.08 + 0.03 * Math.sin(now * 0.1);
  g.drawImage(cover.blur, (W - W * z) / 2, (H - H * z) / 2, W * z, H * z);
  if (L.bg === 'card') {
    const c = cardRect(), s = c.s * (1 + 0.02 * pulse), x = c.x + (c.s - s) / 2, y = c.y + (c.s - s) / 2;
    g.save();
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = c.s * 0.08; g.shadowOffsetY = c.s * 0.03;
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, s, s, c.s * 0.04); else g.rect(x, y, s, s);
    g.fillStyle = '#000'; g.fill();
    g.shadowColor = 'transparent'; g.clip();
    drawCoverTo(g, cover.img, s, s, 1, x, y);
    g.restore();
  }
}
function drawViz() {
  if (L.viz === 'off' || !playing) return;
  const y0 = H * 0.865, h = H * 0.095, x0 = W * 0.15, w = W * 0.7;
  g.save(); g.globalAlpha = 0.8; g.fillStyle = L.col; g.strokeStyle = L.col;
  if (L.viz === 'bars') {
    const n = 40, bw = w / n, maxBin = freq.length * 0.55;
    for (let i = 0; i < n; i++) {
      const bin = Math.floor(Math.exp(Math.log(2) + (Math.log(maxBin) - Math.log(2)) * i / n));
      const v = freq[Math.min(freq.length - 1, bin)] / 255, bh = Math.max(h * 0.05, v * v * h);
      g.fillRect(x0 + i * bw + bw * 0.18, y0 + h - bh, bw * 0.64, bh);
    }
  } else {
    an.getByteTimeDomainData(timeData);
    g.lineWidth = Math.max(3, H * 0.004); g.lineJoin = 'round'; g.beginPath();
    const n = timeData.length;
    for (let i = 0; i < n; i += 4) {
      const x = x0 + w * i / n, y = y0 + h / 2 + (timeData[i] - 128) / 128 * h * 0.9;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}
function drawWord(o, font, color, alpha, scale = 1, blur = 0, dy = 0, skew = false) {
  if (alpha <= 0.003) return;
  g.save();
  g.globalAlpha = alpha;
  g.translate(o.x + o.width / 2, o.y + dy);
  if (scale !== 1) g.scale(scale, scale);
  if (skew) g.transform(1, 0, -0.22, 1, 0, 0);
  if (blur > 0.3) g.filter = `blur(${blur.toFixed(1)}px)`;
  g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(o.text, 0, 0);
  g.restore();
}
function drawIntro(box, base, a) {
  if (a <= 0) return;
  const f = LFONTS.anton;
  const lay = cachedLayout('intro', () => layoutWords(L.title.toUpperCase(), f[0], f[1], { x: box.x, y: box.y + box.h * 0.1, w: box.w, h: box.h * 0.58 }, base * 2.4, 3));
  g.save(); g.globalAlpha = a; g.shadowBlur = lay.size * 0.1;
  g.font = lay.font; g.fillStyle = L.col; g.textAlign = 'left'; g.textBaseline = 'middle';
  for (const o of lay.words) g.fillText(o.text, o.x, o.y);
  if (L.artist) {
    const s = Math.round(base * 0.6);
    g.font = `600 ${s}px Inter, sans-serif`; g.fillStyle = L.hi; g.textAlign = 'center';
    g.fillText(L.artist.toUpperCase(), box.x + box.w / 2, L.title ? box.y + box.h * 0.8 : box.y + box.h / 2);
  }
  g.restore();
}
function drawLine(l, t, box, base, now) {
  const [fam, wt] = fontFor();
  const fade = clamp((l.end - t) / 0.25);
  let cur = -1; for (let j = 0; j < l.wt.length; j++) if (l.wt[j] <= t) cur = j;
  if (L.style === 'big') {
    if (cur < 0) return;
    const word = disp(l).split(/\s+/).filter(Boolean)[cur] || '';
    const hiC = wordCols(l, cur, l.wt.length)[1];
    const lay = cachedLayout(`${l.i}|big|${cur}`, () => layoutWords(word, fam, wt, box, base * 3, 1));
    const p = clamp((t - l.wt[cur]) / 0.15);
    g.shadowBlur = lay.size * 0.1;
    for (const o of lay.words) drawWord(o, lay.font, hiC, fade, 1 + 0.3 * (1 - easeOut(p)));
    return;
  }
  const lay = cachedLayout(`${l.i}|main`, () => layoutWords(disp(l), fam, wt, box, base, 3));
  g.shadowBlur = lay.size * 0.12;
  if (L.style === 'type') {
    const total = lay.words.reduce((a, o) => a + o.text.length, 0);
    const span = Math.max(0.4, l.wt[l.wt.length - 1] - l.t + 0.35);
    let n = Math.floor(clamp((t - l.t) / span) * total + 1e-4);
    g.save(); g.globalAlpha = fade; g.font = lay.font; g.fillStyle = L.col; g.textAlign = 'left'; g.textBaseline = 'middle';
    let cx = null, cy = null, wi = 0, caret = L.hi;
    for (const o of lay.words) {
      if (n <= 0) break;
      const sub = o.text.slice(0, n);
      const wc = wordCols(l, wi++, lay.words.length); g.fillStyle = wc[0]; caret = wc[1];
      g.fillText(sub, o.x, o.y);
      cx = o.x + (sub.length < o.text.length ? g.measureText(sub).width : o.width); cy = o.y;
      n -= o.text.length;
    }
    if (cx == null && lay.words.length) { cx = lay.words[0].x; cy = lay.words[0].y; }
    if (cx != null && Math.floor(now * 2.5) % 2 === 0) {
      g.shadowBlur = 0; g.fillStyle = caret;
      g.fillRect(cx + lay.size * 0.06, cy - lay.size * 0.45, Math.max(2, lay.size * 0.07), lay.size * 0.9);
    }
    g.restore();
    return;
  }
  lay.words.forEach((o, j) => {
    const st = l.wt[j], wc = wordCols(l, j, lay.words.length), col = j === cur ? wc[1] : wc[0];
    if (L.style === 'blur') {
      const p = t < st ? 0 : clamp((t - st) / 0.25);
      drawWord(o, lay.font, col, fade * (0.35 + 0.65 * p), 1, (1 - p) * lay.size * 0.14);
      return;
    }
    if (t < st) return;
    if (L.style === 'slant') {
      const p = clamp((t - st) / 0.14), e = easeOut(p);
      drawWord(o, lay.font, col, fade * Math.min(1, p * 3), 1 + 0.6 * (1 - e), 0, -(1 - e) * lay.size * 0.25, true);
    } else {
      const p = clamp((t - st) / 0.18), e = easeOut(p);
      drawWord(o, lay.font, col, fade * Math.min(1, p * 2.5), 1 + 0.35 * (1 - e));
    }
  });
}
function drawStream(T, k, t, box, base, now) {
  if (k !== streamK) { streamAt = (streamK === -2 || Math.abs(k - streamK) > 1) ? now - 1 : now; streamK = k; }
  const tr = easeOut(clamp((now - streamAt) / 0.4));
  const rowH = box.h * 0.28, gap = rowH * 0.9, cy = box.y + box.h / 2, cxm = box.x + box.w / 2;
  const [fam, wt] = fontFor();
  for (let d = -2; d <= 2; d++) {
    const j = k + d; if (j < 0 || j >= T.length) continue;
    const l = T[j];
    const lay = cachedLayout(`${l.i}|stream`, () => layoutWords(disp(l), fam, wt, { x: box.x, y: -rowH / 2, w: box.w, h: rowH }, base, 2));
    let mul, al;
    if (d === 0) { mul = 0.62 + 0.38 * tr; al = 0.35 + 0.65 * tr; }
    else if (d === -1) { mul = 1 - 0.38 * tr; al = 1 - 0.65 * tr; }
    else { mul = 0.62; al = Math.abs(d) === 2 ? 0.12 : 0.35; }
    const y = cy + d * gap + (1 - tr) * gap;
    g.save();
    g.translate(cxm, y); g.scale(mul, mul); g.translate(-cxm, 0);
    g.globalAlpha = al; g.font = lay.font; g.textAlign = 'left'; g.textBaseline = 'middle'; g.shadowBlur = lay.size * 0.1;
    lay.words.forEach((o, wi) => {
      const wc = wordCols(l, wi, lay.words.length);
      g.fillStyle = d === 0 && l.wt[wi] <= t ? wc[1] : wc[0];
      g.fillText(o.text, o.x, o.y);
    });
    g.restore();
  }
}
// Pulse that follows the beat grid (set by hand with the sync controls) instead of live kick detection
function gridPulse(tt) {
  if (!A) return 0;
  const per = 60 / A.bpm * L.pulseEvery;
  return Math.exp(-((((tt - gridOffset()) % per) + per) % per) * 7);
}
function renderLyrics(t, now) {
  const pulse = L.pulse === 'off' ? 0 : L.pulse === 'grid' ? gridPulse(lyrTime()) : Math.exp(-(now - pulseAt) * 7);
  resetCtx();
  drawLyricBg(now, pulse);
  drawViz();
  const T = getTimed(), box = textBox(), base = baseSize();
  g.save();
  const mx = box.x + box.w / 2, my = box.y + box.h / 2, s = 1 + 0.035 * pulse;
  g.translate(mx, my); g.scale(s, s); g.translate(-mx, -my);
  g.shadowColor = 'rgba(0,0,0,.55)';
  let k = -1; for (let j = 0; j < T.length; j++) { if (T[j].t <= t) k = j; else break; }
  const first = T[0];
  const intro = L.intro && (L.title || L.artist) && (!first || t < first.t - 0.1);
  if (intro) drawIntro(isCover() ? textBox(true) : box, base, clamp(Math.min(t / 0.6, first ? (first.t - 0.1 - t) / 0.5 : 1)));
  if (!T.length && !intro && !recording) {
    g.fillStyle = '#8d8d9c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${Math.round(Math.min(W, H) * 0.035)}px Inter, sans-serif`;
    g.fillText(LY.lines.length ? 'Press "Start tapping" to time your lyrics' : 'Paste your lyrics in the panel', W / 2, H / 2);
  }
  if (L.style === 'stream') { if (!(intro && k < 0)) drawStream(T, k, t, box, base, now); }
  else if (k >= 0 && t < T[k].end) drawLine(T[k], t, box, base, now);
  g.restore();
  if (isCover()) { resetCtx(); drawSingers(T, k, t, now, pulse); }
}

// lyric list + tapping
function renderList() {
  const el = $('#llist');
  curRow = -1;
  if (!LY.lines.length) { el.innerHTML = '<p class="muted" style="padding:10px">Your lyric lines show up here.</p>'; return; }
  el.innerHTML = LY.lines.map((l, i) => {
    const no = l.t == null ? ' disabled' : '';
    const wt = l.w ? ' w" title="Timed word by word' : '';
    return `<div class="lrow${i === sel ? ' sel' : ''}${isCover() ? ' cv' : ''}" data-i="${i}"><button class="lt${wt}" data-act="seek"${no}>${l.t == null ? '-:--.--' : fmtT(l.t)}</button><span class="ltx" data-act="sel" title="${esc(l.text)}">${esc(l.text)}</span>${singerChips(l)}<button class="nb" data-act="minus"${no} title="0.1 s earlier">−</button><button class="nb" data-act="plus"${no} title="0.1 s later">+</button></div>`;
  }).join('');
}
function highlightRow() {
  const T = getTimed(), t = lyrTime() - L.offset;
  let idx = -1; for (const l of T) { if (l.t <= t) idx = l.i; else break; }
  if (idx === curRow) return;
  const el = $('#llist');
  const prev = el.querySelector('.lrow.cur'); if (prev) prev.classList.remove('cur');
  curRow = idx;
  const row = el.querySelector(`.lrow[data-i="${idx}"]`);
  if (row) { row.classList.add('cur'); if (playing) el.scrollTop = row.offsetTop - el.clientHeight / 2 + row.offsetHeight / 2; }
}
function updateTapUI() {
  $('#tapIdle').hidden = !!tap;
  $('#tapLive').hidden = !tap;
  const can = !!track.buffer && LY.lines.length > 0 && !recording && !AT.busy;
  $('#tapStart').disabled = !can;
  $('#tapFrom').disabled = !can || sel == null;
  if (tap) $('#tapNext').textContent = LY.lines[tap.i] ? LY.lines[tap.i].text : '';
  atUI();
}
function startTap(from = 0) {
  if (!track.buffer || !LY.lines.length || recording) return;
  for (let i = from; i < LY.lines.length; i++) { LY.lines[i].t = null; LY.lines[i].w = null; }
  tap = { i: from }; bump();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const prev = from > 0 ? LY.lines[from - 1].t : null;
  play(prev != null ? Math.max(0, prev) : 0);
  status('Tapping: hit Space or TAP the moment each line starts.');
}
function doTap() {
  if (!tap || !playing) return;
  let t = Math.max(0, curTime() - lat() - TAP_COMP);
  const prev = tap.i > 0 ? LY.lines[tap.i - 1].t : null;
  if (prev != null && t <= prev) t = prev + 0.05;
  LY.lines[tap.i].t = Math.round(t * 100) / 100; LY.lines[tap.i].w = null;
  tap.i++;
  if (tap.i >= LY.lines.length) { tap = null; status('All lines timed. Press play to check it, then export.'); }
  bump();
}
function undoTap() {
  if (!tap || tap.i === 0) return;
  tap.i--; LY.lines[tap.i].t = null; LY.lines[tap.i].w = null; bump();
  const p = tap.i > 0 ? LY.lines[tap.i - 1].t : 0;
  play(Math.max(0, p || 0));
}
function stopTap() {
  if (!tap) return;
  tap = null; updateTapUI(); status('Tapping stopped.');
}

// file parsing
function parseLRC(s) {
  const lines = [], meta = {};
  for (const raw of s.split(/\r?\n/)) {
    const m = raw.match(/^\s*((?:\[\d+:\d+(?:[.:]\d+)?\])+)(.*)$/);
    if (m) {
      const text = m[2].replace(/<\d+:\d+(?:[.:]\d+)?>/g, ' ').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      // Enhanced LRC: <mm:ss.xx> before words gives word-by-word timing
      let w = null;
      if (/<\d+:\d+/.test(m[2])) {
        w = []; let cur = null;
        for (const part of m[2].split(/(<\d+:\d+(?:[.:]\d+)?>)/)) {
          const tm = part.match(/^<(\d+):(\d+)(?:[.:](\d+))?>$/);
          if (tm) { cur = +tm[1] * 60 + +tm[2] + (tm[3] ? +('0.' + tm[3]) : 0); continue; }
          for (const _ of part.split(/\s+/).filter(Boolean)) { w.push(cur); if (cur != null) cur += 0.15; }
        }
        if (w.some(x => x == null)) w = null;
      }
      for (const tg of m[1].matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)) {
        const t = +tg[1] * 60 + +tg[2] + (tg[3] ? +('0.' + tg[3]) : 0);
        lines.push({ text, t, w: w && m[1].match(/\[/g).length === 1 ? w : null });
      }
    } else {
      const mm = raw.match(/^\s*\[(ti|ar):(.*)\]\s*$/i);
      if (mm) meta[mm[1].toLowerCase()] = mm[2].trim();
    }
  }
  lines.sort((a, b) => a.t - b.t);
  return { lines, meta };
}
function parseSRT(s) {
  const out = [];
  for (const blk of s.replace(/\r/g, '').split(/\n\s*\n/)) {
    const ls = blk.split('\n'), ti = ls.findIndex(x => /-->/.test(x));
    if (ti < 0) continue;
    const m = ls[ti].match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) continue;
    const text = ls.slice(ti + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\{[^}]+\}/g, '').trim();
    if (text) out.push({ text, t: +m[1] * 3600 + +m[2] * 60 + +m[3] + +('0.' + m[4]) });
  }
  return out;
}
function readID3(ab) {
  try {
    const u = new Uint8Array(ab);
    if (u[0] !== 0x49 || u[1] !== 0x44 || u[2] !== 0x33) return null;
    const ver = u[3]; if (ver < 3) return null;
    const ss = o => ((u[o] & 127) << 21) | ((u[o + 1] & 127) << 14) | ((u[o + 2] & 127) << 7) | (u[o + 3] & 127);
    const be = o => ((u[o] << 24) | (u[o + 1] << 16) | (u[o + 2] << 8) | u[o + 3]) >>> 0;
    let p = 10; const end = Math.min(u.length, 10 + ss(6));
    if (u[5] & 0x40) p += ver === 4 ? ss(10) : be(10) + 4;
    const dec = (d, enc) => {
      let lab = 'utf-8';
      if (enc === 0) lab = 'latin1';
      else if (enc === 1) lab = d[0] === 0xFE && d[1] === 0xFF ? 'utf-16be' : 'utf-16le';
      else if (enc === 2) lab = 'utf-16be';
      try { return new TextDecoder(lab).decode(d).replace(/^﻿/, '').split('\0')[0].trim(); } catch (e) { return ''; }
    };
    const out = {};
    while (p + 10 <= end) {
      const id = String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const fs = ver === 4 ? ss(p + 4) : be(p + 4);
      const d = u.subarray(p + 10, Math.min(end, p + 10 + fs));
      if (id === 'TIT2') out.title = dec(d.subarray(1), d[0]);
      else if (id === 'TPE1') out.artist = dec(d.subarray(1), d[0]);
      else if (id === 'APIC' && !out.pic) {
        const enc = d[0]; let i = 1;
        while (i < d.length && d[i] !== 0) i++;
        const mime = new TextDecoder('latin1').decode(d.subarray(1, i)); i += 2;
        if (enc === 1 || enc === 2) { while (i + 1 < d.length && !(d[i] === 0 && d[i + 1] === 0)) i += 2; i += 2; }
        else { while (i < d.length && d[i] !== 0) i++; i++; }
        out.pic = { mime: /^image\//.test(mime) ? mime : 'image/jpeg', data: d.slice(i) };
      }
      p += 10 + fs;
    }
    return out;
  } catch (e) { return null; }
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}


// lyrics controls
$('#lyrFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const txt = await f.text(); stopTap();
  if (/\.lrc$/i.test(f.name) || /^\s*\[\d+:\d+/m.test(txt)) {
    const r = parseLRC(txt);
    if (!r.lines.length) { status('No timed lines found in that file.'); return; }
    applyLyrics(r.lines);
    if (r.meta.ti) $('#ltitle').value = r.meta.ti;
    if (r.meta.ar) $('#lartist').value = r.meta.ar;
    readLyricSettings();
    status(`Imported ${r.lines.length} timed lines.`);
  } else if (/\.srt$/i.test(f.name) || /-->/.test(txt)) {
    const r = parseSRT(txt);
    if (!r.length) { status('No subtitles found in that file.'); return; }
    applyLyrics(r); status(`Imported ${r.length} timed lines.`);
  } else {
    $('#lyr').value = txt; LY.lines = []; parseTextarea();
    status(`Imported ${LY.lines.length} lines. Now tap to time them.`);
  }
});
$('#lrcOut').addEventListener('click', () => {
  const lines = LY.lines.filter(l => l.t != null).sort((a, b) => a.t - b.t);
  const head = [L.title && `[ti:${L.title}]`, L.artist && `[ar:${L.artist}]`].filter(Boolean);
  const stamp = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
  const body = lines.map(l => {
    const ws = l.text.split(/\s+/).filter(Boolean);
    const words = l.w && l.w.length === ws.length ? ws.map((w, j) => `<${stamp(l.w[j])}>${w}`).join(' ') : l.text;
    return `[${stamp(l.t)}]${words}`;
  });
  download(new Blob([head.concat(body).join('\n') + '\n'], { type: 'text/plain' }), `${safeName(L.title || track.name || 'lyrics')}.lrc`);
});
$('#lclear').addEventListener('click', () => {
  if (!confirm('Clear the timing on every line?')) return;
  stopTap(); LY.lines.forEach(l => { l.t = null; l.w = null; }); bump();
});
$('#llist').addEventListener('click', e => {
  const act = e.target.closest('[data-act]'); if (!act) return;
  const row = act.closest('.lrow'), i = +row.dataset.i, l = LY.lines[i];
  const a = act.dataset.act;
  if (a === 'sing') { toggleSinger(l, +act.dataset.k); act.classList.toggle('on'); }
  else if (a === 'seek' && l.t != null) seekTo(l.t + L.offset - 0.3);
  else if (a === 'minus' || a === 'plus') {
    const d = Math.max(-l.t, a === 'plus' ? 0.1 : -0.1), r = x => Math.round((x + d) * 100) / 100;
    l.t = r(l.t); if (l.w) l.w = l.w.map(r);
    bump();
  }
  else if (a === 'sel') { sel = sel === i ? null : i; renderList(); updateTapUI(); }
});
$('#tapStart').addEventListener('click', () => startTap(0));
$('#tapFrom').addEventListener('click', () => { if (sel != null) startTap(sel); });
$('#tapBtn').addEventListener('pointerdown', e => { e.preventDefault(); doTap(); });
$('#tapUndo').addEventListener('click', e => { e.currentTarget.blur(); undoTap(); });
$('#tapStop').addEventListener('click', stopTap);
$('#coverFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { setCover(await createImageBitmap(f), true); if (L.bg === 'gradient') { $('#lbg').value = 'card'; readLyricSettings(); lyrCache.clear(); } }
  catch (err) { status("Couldn't open that image."); }
});
$('#coverClear').addEventListener('click', () => setCover(null, false));
