'use strict';
// Cover mode: a lyric video for covers with several singers.
// Each singer has a photo and a colour. Every lyric line is tagged with who sings it; that line
// is drawn in their colour and their photo shows while they sing, then fades out until their next line.

const COVER_COLS = ['#ff4d6d', '#4dc9ff', '#ffd23f', '#5dff8a', '#c07dff', '#ff9b3d'];
const SG = { list: [], names: true };
const isCover = () => mode === 'cover';
const cvState = [];          // per singer: smoothed visibility and position for the photo
let cvLast = 0;

function setSingerCount(n) {
  while (SG.list.length < n) {
    const i = SG.list.length;
    SG.list.push({ name: `Singer ${i + 1}`, color: COVER_COLS[i % COVER_COLS.length], img: null, url: '' });
  }
  SG.list.length = n;
  cvState.length = 0;
  LY.lines.forEach(l => { if (l.s) { l.s = l.s.filter(k => k < n); if (!l.s.length) l.s = null; } });
  renderSingers(); renderList();
}
function renderSingers() {
  $('#slist').innerHTML = SG.list.map((s, i) => {
    const thumb = s.url ? `<img src="${s.url}" alt="">` : `<span style="background:${s.color}">${esc((s.name.trim()[0] || '?').toUpperCase())}</span>`;
    return `<div class="srow" data-s="${i}">
      <label class="sph" title="Add a photo">${thumb}<input type="file" accept="image/*" hidden data-sph="${i}"></label>
      <input type="text" class="sname" value="${esc(s.name)}" maxlength="24" data-sname="${i}" aria-label="Name of singer ${i + 1}">
      <input type="color" value="${s.color}" data-scol="${i}" aria-label="Colour of singer ${i + 1}">
    </div>`;
  }).join('');
}
$('#scount').addEventListener('change', e => setSingerCount(+e.target.value));
$('#snames').addEventListener('change', e => { SG.names = e.target.checked; });
$('#slist').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.sname != null) { SG.list[+t.dataset.sname].name = t.value; renderList(); }
  else if (t.dataset.scol != null) {
    const i = +t.dataset.scol; SG.list[i].color = t.value;
    const sp = t.closest('.srow').querySelector('.sph span'); if (sp) sp.style.background = t.value;
    $$(`#llist .sgchip[data-k="${i}"]`).forEach(c => c.style.setProperty('--c', t.value));
  }
});
$('#slist').addEventListener('change', async e => {
  const t = e.target; if (t.dataset.sph == null) return;
  const f = t.files[0]; t.value = ''; if (!f) return;
  const s = SG.list[+t.dataset.sph];
  try { s.img = await createImageBitmap(f); } catch (err) { status("Couldn't open that image."); return; }
  if (s.url) URL.revokeObjectURL(s.url);
  s.url = URL.createObjectURL(f);
  renderSingers();
});

// little colour buttons on every row of the lyric list
function singerChips(l) {
  if (!isCover()) return '';
  return '<span class="sgchips">' + SG.list.map((s, k) =>
    `<button class="sgchip${l.s && l.s.includes(k) ? ' on' : ''}" data-act="sing" data-k="${k}" style="--c:${s.color}" title="${esc(s.name)}"></button>`).join('') + '</span>';
}
function toggleSinger(l, k) {
  const a = (l.s || []).slice(), at = a.indexOf(k);
  if (at >= 0) a.splice(at, 1); else a.push(k);
  l.s = a.length ? a.sort((x, y) => x - y) : null;
}

// ---- colours ----
const mixWhite = (hex, p) => {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (255 - v) * p));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
// Colours for word j of n in a line: [normal, highlighted]. Lines shared by several singers split their words between them in order.
function wordCols(l, j, n) {
  const s = isCover() && LY.lines[l.i] ? LY.lines[l.i].s : null;
  if (!s || !s.length || !SG.list[s[0]]) return [L.col, L.hi];
  const k = s[Math.min(s.length - 1, Math.floor(j / Math.max(1, n) * s.length))], c = (SG.list[k] || SG.list[s[0]]).color;
  return [c, mixWhite(c, 0.6)];
}

// ---- photos ----
function drawAvatar(s, cx, cy, d, a, pulse) {
  const r = d / 2 * (1 + 0.035 * pulse);
  g.save();
  g.globalAlpha = a;
  g.shadowColor = s.color; g.shadowBlur = d * 0.12;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = s.color; g.fill();
  g.shadowBlur = 0;
  g.beginPath(); g.arc(cx, cy, r - d * 0.03, 0, Math.PI * 2); g.clip();
  if (s.img) {
    const w = s.img.width, h = s.img.height, sc = Math.max(d / w, d / h);
    g.drawImage(s.img, cx - w * sc / 2, cy - h * sc / 2, w * sc, h * sc);
  } else {
    g.fillStyle = '#15151f'; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.fillStyle = s.color; g.font = `700 ${Math.round(d * 0.5)}px Inter, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((s.name.trim()[0] || '?').toUpperCase(), cx, cy + d * 0.02);
  }
  g.restore();
  if (SG.names && s.name.trim()) {
    g.save(); g.globalAlpha = a; g.fillStyle = s.color; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = d * 0.05;
    g.font = `700 ${Math.round(Math.min(W, H) * 0.036)}px Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillText(s.name.trim().toUpperCase(), cx, cy + d / 2 + d * 0.06);
    g.restore();
  }
}
// Draws the photos of whoever is singing at time t (T = timed lines, k = current line index)
function drawSingers(T, k, t, now, pulse) {
  const n = SG.list.length;
  const on = new Set();
  if (k >= 0 && t < T[k].end) { const s = LY.lines[T[k].i].s; if (s) s.forEach(x => { if (x < n) on.add(x); }); }
  const dt = clamp(now - cvLast, 0, 0.1); cvLast = now;
  const bandH = H * 0.36, midY = H * 0.075 + bandH * 0.46;
  const slots = [...on].sort((a, b) => a - b);
  const cnt = Math.max(1, slots.length);
  const d = Math.min(bandH * 0.78, cnt === 1 ? W * 0.5 : W * 0.84 / cnt / 1.1);
  const gap = d * 1.1;
  for (let i = 0; i < n; i++) {
    const st = cvState[i] || (cvState[i] = { a: 0, x: W / 2, d });
    const want = on.has(i) ? 1 : 0;
    if (want) {
      const x = W / 2 + (slots.indexOf(i) - (cnt - 1) / 2) * gap;
      if (st.a < 0.02) { st.x = x; st.d = d; }
      const m = 1 - Math.exp(-dt * 14);
      st.x += (x - st.x) * m; st.d += (d - st.d) * m;
    }
    st.a += (want - st.a) * (1 - Math.exp(-dt * (want ? 14 : 9)));
    if (st.a > 0.02) drawAvatar(SG.list[i], st.x, midY, st.d * (0.9 + 0.1 * st.a), st.a, pulse);
  }
}

// ---- tab switch ----
function showCoverUI() {
  $('#coverSecs').hidden = !isCover();
  renderList();
}
setSingerCount(2);
