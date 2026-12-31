'use strict';
// Flash mode: beat-synced strobe visuals.

// ================= FLASH MODE =================
function splitLines(parts, n) {
  const target = parts.join(' ').length / n, out = []; let cur = [];
  for (const p of parts) {
    cur.push(p);
    if (out.length < n - 1 && cur.join(' ').length >= target) { out.push(cur.join(' ')); cur = []; }
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}
function layoutText(word, font) {
  if (!word) return null;
  const w = S.upper ? word.toUpperCase() : word;
  const parts = w.split(/\s+/); let best = null;
  g.font = fontStr(100, font);
  for (let lines = 1; lines <= Math.min(3, parts.length); lines++) {
    const ls = splitLines(parts, lines);
    const mw = Math.max(...ls.map(l => g.measureText(l).width)) || 1;
    const size = Math.min(100 * (W * 0.9) / mw, (H * 0.8) / (ls.length * 1.08), H * 0.62);
    if (!best || size > best.size) best = { lines: ls, size };
  }
  return best;
}
function newContent(idx, spb) {
  C.word = S.words.length ? S.words[wordIdx++ % S.words.length] : '';
  C.font = pick(activeFonts());
  C.inv = S.invBeat && Math.abs(idx) % 2 === 1 && (!S.safe || S.swap * spb >= 0.34);
  C.textCol = Math.random() < 0.3 ? 'ac' : 'fg';
  C.type = 'text'; C.img = null;
  const r = Math.random();
  if (S.shapes && (r < 0.25 || (!C.word && !IM.any.length))) { C.type = 'shape'; C.shape = pick(SHAPES); C.seed = Math.random(); }
  else if (IM.any.length && (r < 0.65 || !C.word)) { C.type = 'image'; C.img = pick(IM.any); }
  C.dropImg = IM.drop.length ? pick(IM.drop) : null;
  C.layout = layoutText(C.word, C.font);
}
function colors() {
  const p = PALETTES[S.pal]; let bg = p.bg, fg = p.fg;
  if (C.inv) [bg, fg] = [fg, bg];
  const tc = C.textCol === 'ac' && !C.inv ? p.ac : fg;
  return { bg, fg, tc };
}
function drawCover(img, bw) {
  if (bw) g.filter = 'grayscale(1) contrast(1.6)';
  drawCoverTo(g, img, W, H);
  g.filter = 'none';
}
function drawText(Lt, font, color, scr) {
  g.font = fontStr(Lt.size, font); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  const lh = Lt.size * 1.08, y0 = H / 2 - (Lt.lines.length - 1) * lh / 2;
  Lt.lines.forEach((ln, i) => {
    const s = scr > 0 ? [...ln].map(ch => ch !== ' ' && Math.random() < scr ? GLY[Math.floor(Math.random() * GLY.length)] : ch).join('') : ln;
    g.fillText(s, W / 2, y0 + i * lh);
  });
}
function drawShape(type, fg, bg, ph, seed, lvl) {
  const m = Math.min(W, H), R = Math.hypot(W, H) / 2;
  g.fillStyle = fg; g.strokeStyle = fg;
  if (type === 'checker') {
    const c = Math.round(m / (5 + Math.floor(seed * 6))), shift = (ph * 2 * c) % (2 * c);
    for (let j = -1; j * c < H + c; j++) for (let i = -2; i * c < W + 2 * c; i++)
      if (((i + j) & 1) === 0) g.fillRect(i * c + shift, j * c, c, c);
  } else if (type === 'circles') {
    const step = m / 9; let k = 0;
    for (let r = R + step * (1 - ph); r > 0; r -= step, k++) { g.fillStyle = k % 2 ? bg : fg; g.beginPath(); g.arc(W / 2, H / 2, r, 0, Math.PI * 2); g.fill(); }
  } else if (type === 'rings') {
    const step = m / 8; g.lineWidth = m / 36;
    for (let r = step * ph + step * 0.3; r < R; r += step) { g.beginPath(); g.arc(W / 2, H / 2, r, 0, Math.PI * 2); g.stroke(); }
  } else if (type === 'stripes') {
    const sw = m / 12; g.save(); g.translate(W / 2, H / 2); g.rotate(seed > 0.5 ? Math.PI / 4 : -Math.PI / 4);
    for (let x = -R - 2 * sw + ph * 2 * sw; x < R; x += 2 * sw) g.fillRect(x, -R, sw, 2 * R);
    g.restore();
  } else if (type === 'dots') {
    const sp = m / 8, rad = sp * 0.42 * (0.35 + 0.65 * Math.min(1, lvl * 1.4));
    for (let y = (H % sp) / 2; y < H + sp; y += sp) for (let x = (W % sp) / 2; x < W + sp; x += sp) { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); }
  } else if (type === 'bars') {
    const n = 48, bw = W / n, maxBin = freq ? freq.length * 0.6 : 1;
    for (let i = 0; i < n; i++) {
      const bin = Math.floor(Math.exp(Math.log(2) + (Math.log(maxBin) - Math.log(2)) * i / n));
      const v = freq && playing ? freq[Math.min(freq.length - 1, bin)] / 255 : 0.05;
      const h = H * 0.9 * v + 6;
      g.fillRect(i * bw + bw * 0.12, H / 2 - h / 2, bw * 0.76, h);
    }
  }
}
function glitch(s) {
  if (s <= 0) return;
  bx.globalCompositeOperation = 'source-over'; bx.drawImage(cv, 0, 0);
  const n = 3 + Math.floor(s * 10);
  for (let i = 0; i < n; i++) {
    const y = Math.random() * H, h = Math.min(H - y, 4 + Math.random() * H * 0.12 * s), dx = (Math.random() - 0.5) * W * 0.15 * s;
    if (h >= 1) g.drawImage(buf, 0, y, W, h, dx, y, W, h);
  }
}
function rgbSplit(s) {
  if (s <= 0) return;
  const o = Math.round(W * 0.012 * s) + 1;
  bx.globalCompositeOperation = 'source-over'; bx.drawImage(cv, 0, 0);
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  for (const [c, dx] of [['#ff0000', -o], ['#00ff00', 0], ['#0000ff', o]]) {
    cx.globalCompositeOperation = 'source-over'; cx.drawImage(buf, 0, 0);
    cx.globalCompositeOperation = 'multiply'; cx.fillStyle = c; cx.fillRect(0, 0, W, H);
    g.drawImage(chan, dx, 0);
  }
  g.globalCompositeOperation = 'source-over';
}
function triggerFlash(now) {
  if (!S.fx.length) return;
  if (S.safe && now - lastFlash < 0.34) return;
  lastFlash = flashAt = now;
  flashFx = [pick(S.fx)];
  if (Math.random() < 0.3) flashFx.push(pick(S.fx));
}
function renderFlash(now, beatPos, drop, bass) {
  const f = Math.max(0, 1 - (now - flashAt) / 0.14) * S.inten;
  const has = fx => f > 0 && flashFx.includes(fx);
  const { bg, fg, tc } = colors();
  const hitOn = hit && hit.until > now;
  resetCtx();
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  g.save();
  let sx = 0, sy = 0, sc = 1;
  if (has('shake')) { sx = (Math.random() - 0.5) * W * 0.05 * f; sy = (Math.random() - 0.5) * H * 0.05 * f; }
  if (drop) { sx += (Math.random() - 0.5) * W * 0.012 * S.inten; sy += (Math.random() - 0.5) * H * 0.012 * S.inten; }
  if (has('zoom')) sc = 1 + 0.14 * f;
  if (sx || sy || sc !== 1) { g.translate(W / 2 + sx, H / 2 + sy); g.scale(sc, sc); g.translate(-W / 2, -H / 2); g.fillStyle = bg; g.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2); }
  const ph = ((beatPos % 1) + 1) % 1;
  let onPhoto = false;
  if (drop && C.dropImg) { drawCover(C.dropImg, S.bwImg); onPhoto = true; }
  else if (C.type === 'image' && C.img) { drawCover(C.img, S.bwImg); onPhoto = true; }
  else if (C.type === 'shape') drawShape(C.shape, fg, bg, ph, C.seed, bass);
  if (hitOn) { drawCover(hit.img, S.bwImg); onPhoto = true; }
  if (onPhoto && C.layout) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, H); }
  if (C.type !== 'shape' && C.layout) drawText(C.layout, C.font, onPhoto ? '#ffffff' : tc, drop ? 0.1 + 0.3 * S.inten : 0);
  g.restore();

  const fspd = S.safe ? Math.max(S.flickSpd, 10) : S.flickSpd;
  if (S.flick > 0 && Math.floor(frameN / fspd) % 2 === 0) { g.globalAlpha = S.flick * 0.6; g.fillStyle = fg; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  if (has('strobe')) { g.globalAlpha = Math.min(1, f * 0.9); g.fillStyle = fg; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  if (flashFx.includes('invert') && now - flashAt < 0.09 && S.inten > 0) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  if (has('glitch') || drop) glitch(drop ? Math.max(f, 0.5 * S.inten) : f);
  if (has('rgb') || drop) rgbSplit(drop ? Math.max(f, 0.4 * S.inten) : f);
}
function flashFrame(t, now, bass, kH, sH, hH) {
  const spb = 60 / A.bpm, beatPos = (t - gridOffset()) / spb;
  const drop = S.drop > 0 && inDropAt(t);
  const idx = Math.floor(beatPos / S.swap);
  if (idx !== lastSwap) { newContent(idx, spb); lastSwap = idx; }
  if (kH || (drop && sH)) triggerFlash(now);
  if (kH && IM.kick.length) hit = { img: pick(IM.kick), until: now + 0.16 };
  if (sH && IM.snare.length) hit = { img: pick(IM.snare), until: now + 0.14 };
  if (hH && IM.hat.length && !(hit && hit.until > now)) hit = { img: pick(IM.hat), until: now + 0.07 };
  renderFlash(now, beatPos, drop, bass);
}
