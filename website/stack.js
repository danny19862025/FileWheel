/* Adapted from "Agent Layer Stack" by InstaLanding.ai, MIT licence.
   https://instalanding.ai/components/agent-layer-stack
   The MIT terms are the same as in this repository's LICENSE file. */
(() => {
'use strict';

/* Content */
const INTRO = { head: tr("From one drag to a *finished copy*."), body: tr("This is what happens when you drop a file. Follow the tour, or pick a layer.") };
const LAYERS = [
  { tag: 'photo.png', pattern: 'dots', title: tr("Your file"), head: tr("Pick up *any file*."),
    body: tr("Drag one file or many from your file manager. FileWheel knows ten kinds, from photos to subtitles.") },
  { tag: 'Drop target', pattern: 'grid', title: tr("Drop target"), head: tr("Move to the *screen edge*."),
    body: tr("A small target floats there, on top of your other windows. You can also drop files on the main window.") },
  { tag: 'Convert / Tools / Actions', pattern: 'circuit', title: tr("The wheel"), head: tr("Land on a *format*."),
    body: tr("The wheel opens around your pointer and only offers what works for that file."), metric: 'Shift / Ctrl / Alt' },
  { tag: 'ImageMagick, FFmpeg', pattern: 'stripes', title: tr("Local engine"), head: tr("Your own PC does *the work*."),
    body: tr("Free tools on your computer convert the file. Nothing is uploaded, so it works offline too.") },
  { tag: 'photo.webp', pattern: 'grid', title: tr("New copy"), head: tr("The copy lands *next to it*."),
    body: tr("The new file is saved beside the original, and the original stays as it was.") }
];
const N = LAYERS.length;
const INTERVAL = 5;                                   // seconds per stop on the tour
const CAM = { tilt: 34, rotation: 40, sway: 5, parallax: 3 };
const PLATE = { size: 320, thick: 14, radius: 18, spread: 110, closed: 17, lift: 28 };
const CELL = 40, GRID = .55;                          // floor grid
const PORTS = 3, PACKETS = 3;                         // light pulses between plates
const FONT = "Archivo, system-ui, sans-serif";
const THEMES = {
  dark: { bg: [9,10,13,1], plate: [24,27,35,1], edge: [5,6,8,1], text: [244,245,247,1], muted: [244,245,247,.56], acc: [252,146,89,1] }
};

/* Helpers */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [0, 1, 2, 3].map(i => lerp(a[i], b[i], t));
const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(c[3] * a, 0, 1).toFixed(3)})`;
const pad = n => (n < 10 ? '0' : '') + n;
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const WHITE = [255, 255, 255, 1];
const $ = (s, r = document) => r.querySelector(s);
// Damped spring, two half-steps per frame
const spring = (x, v, to, k, c, dt) => {
  const h = dt / 2;
  for (let i = 0; i < 2; i++) { v += (-k * (x - to) - c * v) * h; x += v * h; }
  return [x, v];
};
const random = seed => { let t = seed >>> 0; return () => {
  t = t + 0x6D2B79F5 >>> 0; let e = t;
  e = Math.imul(e ^ e >>> 15, e | 1); e ^= e + Math.imul(e ^ e >>> 7, e | 61);
  return ((e ^ e >>> 14) >>> 0) / 4294967296; }; };

/* Build the text and controls */
const root = $('.sf'), stage = $('.stage'), canvas = $('.stage canvas'), ctx = canvas.getContext('2d');
const slot = $('.slot'), list = $('.list'), fill = $('.fill'), now = $('.now');
const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

const words = text => {
  let i = 0;
  return text.split(/(\*[^*]+\*)/).filter(Boolean).map(part => {
    const em = part[0] === '*';
    return (em ? part.slice(1, -1) : part).replace(/\S+/g, w =>
      `<span class="w"><span class="wi" style="--i:${i++}">${em ? `<em>${w}</em>` : w}</span></span>`);
  }).join('');
};
const items = [INTRO, ...LAYERS].map((c, i) => {
  const tag = i ? 'h3' : 'h2';
  const el = make('div', 'item', `<${tag}>${words(c.head)}</${tag}><p class="fade" style="--d:1">${c.body}</p>` +
    (c.metric ? `<div class="fade metric mono" style="--d:2">${c.metric}</div>` : ''));
  el.dataset.state = 'off';
  slot.append(el);
  return el;
});

const ICON = '<svg class="bars2" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><rect x="1" y=".8" width="2" height="6.4" rx=".4" fill="currentColor"/><rect x="5" y=".8" width="2" height="6.4" rx=".4" fill="currentColor"/></svg>' +
  '<svg class="play" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1.6 .7 L7.2 4 L1.6 7.3 Z" fill="currentColor"/></svg>';
const pauses = [list, $('.bars-row')].map(parent => {
  const b = make('button', 'pause', ICON); b.type = 'button'; b.onclick = togglePause; parent.append(b); return b;
});
const buildSteps = (ol, html) => LAYERS.map((l, i) => {
  const li = make('li'), b = make('button', 'step', html(l, i));
  b.type = 'button';
  b.addEventListener('pointerenter', e => e.pointerType === 'mouse' && hover(i, 'list'));
  b.addEventListener('pointerleave', e => e.pointerType === 'mouse' && unhover('list'));
  b.addEventListener('focus', () => b.matches(':focus-visible') && hover(i, 'list', false));
  b.addEventListener('blur', () => unhover('list'));
  b.addEventListener('click', () => pin(i));
  b.addEventListener('keydown', e => {
    const to = { ArrowDown: (i + 1) % N, ArrowRight: (i + 1) % N, ArrowUp: (i - 1 + N) % N, ArrowLeft: (i - 1 + N) % N, Home: 0, End: N - 1 }[e.key];
    if (e.key === 'Escape') { S.locked = null; render(); }
    else if (to != null) { e.preventDefault(); ol.children[to].firstChild.focus(); }
  });
  li.append(b); ol.append(li);
  return b;
});
const rows = buildSteps($('.list ol'), (l, i) =>
  `<svg class="bead" width="13" height="13" viewBox="0 0 13 13" aria-hidden="true"><path d="M6.5 1.2 L11.8 6.5 L6.5 11.8 L1.2 6.5 Z"/></svg><span class="n mono">${pad(i + 1)}</span><span class="t">${l.title}</span>`);
const segs = buildSteps($('.bars ol'), l =>
  `<span class="sr">${l.title}</span><span class="bar" aria-hidden="true"></span><span class="bar-fill" aria-hidden="true"></span>`);
const segFills = segs.map(b => $('.bar-fill', b));

/* State */
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none)').matches;
// cycle -1 is the intro; a hovered layer beats a pinned one, which beats the tour
const S = { cycle: -1, hover: null, hoverSrc: '', locked: null, paused: still, reading: false, theme: 'dark', shownItem: -1 };
const shown = () => S.hover ?? S.locked ?? S.cycle;
const held = () => S.paused || S.locked != null || S.reading;

function render() {
  const q = shown(), item = q + 1;
  if (item !== S.shownItem) {
    items.forEach((el, i) => {
      el.dataset.state = i === item ? 'on' : i === S.shownItem ? 'out' : 'off';
      el.setAttribute('aria-hidden', i !== item);
    });
    S.shownItem = item;
  }
  for (const set of [rows, segs]) set.forEach((b, i) => {
    b.classList.toggle('on', i === q);
    b.classList.toggle('past', q >= 0 && i < q);
    b.setAttribute('aria-pressed', S.locked === i);
    i === q ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current');
  });
  now.classList.toggle('show', q >= 0);
  now.children[0].textContent = pad(Math.max(0, q) + 1);
  now.children[1].textContent = LAYERS[Math.max(0, q)].title;
  for (const b of pauses) {
    b.setAttribute('aria-pressed', held());
    b.setAttribute('aria-label', held() ? tr("Play the tour") : tr("Pause the tour"));
  }
}
function hover(i, src, reading = true) { S.hoverSrc = src; S.hover = i; if (reading) S.reading = true; render(); }
function unhover(src) {
  if (S.hoverSrc !== src) return;
  S.hoverSrc = '';
  if (S.hover != null) { S.cycle = S.hover; A.tour = 0; }
  S.hover = null; render();
}
function pin(i) { S.locked = S.locked === i ? null : i; S.paused = false; S.cycle = i; A.tour = 0; render(); }
function togglePause() {
  if (S.locked != null || S.reading) { S.locked = null; S.reading = false; S.paused = false; }
  else S.paused = !S.paused;
  render();
}
root.addEventListener('pointerleave', () => { S.reading = false; render(); });

/* Animation values */
const G = { w: PLATE.size, t: PLATE.thick, r: PLATE.radius };
const A = { e: 0, ev: 0, yaw: 0, yawV: 0, pitch: 0, pitchV: 0, parX: 0, parY: 0, time: 0, tour: 0,
  z: LAYERS.map((_, i) => i * PLATE.closed), zv: LAYERS.map(() => 0), act: LAYERS.map(() => 0), av: LAYERS.map(() => 0),
  over: false, px: 0, py: 0, drag: null, hit: -1, cam: null, zr: null, rest: null, w: 0, h: 0, dpr: 1, last: 0 };
let compact = false;
const pal = JSON.parse(JSON.stringify(THEMES.dark));

function step(dt, real) {
  A.time += dt;
  // The stack opens as the section scrolls into view
  const box = root.getBoundingClientRect(), vh = innerHeight || 800;
  const open = smooth(.06, .6, (vh - box.top) / Math.max(1, Math.min(box.height, vh)));
  [A.e, A.ev] = spring(A.e, A.ev, open, 64, 13.5, dt);
  const ready = smooth(.2, .7, A.e), active = shown();
  for (let i = 0; i < N; i++) {                       // i = 0 is the bottom plate
    [A.act[i], A.av[i]] = spring(A.act[i], A.av[i], +(active === N - 1 - i), 170, 24, dt);
    const to = i * lerp(PLATE.closed, PLATE.spread, clamp(A.e, -.05, 1.12)) + clamp(A.act[i], 0, 1.2) * PLATE.lift * ready;
    const k = 240 - i / (N - 1) * 110;
    [A.z[i], A.zv[i]] = spring(A.z[i], A.zv[i], to, k, 2 * Math.sqrt(k) * .82, dt);
    if (i && A.z[i] < A.z[i - 1] + G.t + 1) { A.z[i] = A.z[i - 1] + G.t + 1; A.zv[i] = Math.max(A.zv[i], A.zv[i - 1]); }
  }
  if (!A.drag) {
    [A.yaw, A.yawV] = spring(A.yaw, A.yawV, 0, 26, 8.5, dt);
    [A.pitch, A.pitchV] = spring(A.pitch, A.pitchV, 0, 26, 8.5, dt);
  }
  const ease = Math.min(1, dt * 3.5), par = still ? 0 : CAM.parallax;
  A.parX += ((A.over ? A.px * par : 0) - A.parX) * ease;
  A.parY += ((A.over ? A.py * par * .6 : 0) - A.parY) * ease;

  // Tour clock
  const running = S.hover == null && !held() && A.e > .55;
  if (running && (A.tour += real) >= INTERVAL) {
    A.tour = 0; S.cycle = S.cycle + 1 > N - 1 ? -1 : S.cycle + 1; render();
  }
  const q = shown(), part = q === S.cycle && !S.reading ? clamp(A.tour / INTERVAL, 0, 1) : 1;
  const len = q < 0 ? 20 * part : 20 + q * 31 + part * (q < N - 1 ? 31 : 20);
  fill.style.transition = running ? 'none' : 'transform .5s cubic-bezier(.2,.8,.2,1)';
  fill.style.transform = `scaleY(${clamp(len / 164, 0, 1).toFixed(4)})`;
  segFills.forEach((el, i) => {
    el.style.transform = `scaleX(${(i === q ? part : +(i < q)).toFixed(4)})`;
    el.style.opacity = i === q ? 1 : 0;
  });

  // Cross-fade the canvas palette when the theme changes
  const to = THEMES[S.theme];
  for (const k in pal) for (let i = 0; i < 4; i++) {
    const d = to[k][i] - pal[k][i];
    pal[k][i] = Math.abs(d) < (i === 3 ? .002 : .4) ? to[k][i] : pal[k][i] + d * .16;
  }
}

/* Projection */
const project = (c, x, y, z) => ({ x: c.cx + (x * c.ct - y * c.st) * c.s, y: c.cy - ((x * c.st + y * c.ct) * c.sp + z * c.cp) * c.s });
const unproject = (c, px, py, z) => {
  const u = (px - c.cx) / c.s, v = ((c.cy - py) / c.s - z * c.cp) / c.sp;
  return { x: u * c.ct + v * c.st, y: -u * c.st + v * c.ct };
};
// Draw directly in plate space at height z; flip = y grows towards the viewer (for text)
const onPlane = (c, z, flip, dx = 0) => {
  const a = c.s * c.dpr, f = flip ? -1 : 1;
  ctx.setTransform(c.ct * a, -c.st * c.sp * a, -c.st * a * f, -c.ct * c.sp * a * f, c.cx * c.dpr + dx, (c.cy - z * c.cp * c.s) * c.dpr);
};
const onScreen = c => ctx.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
const rounded = (x, y, w, h, r) => {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};
const plate = () => { ctx.beginPath(); rounded(-G.w / 2, -G.w / 2, G.w, G.w, G.r); };
const hairline = (c, color) => { onScreen(c); ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.stroke(); };

// Only the blurred shadow lands on canvas; the shape itself is drawn far off-screen
function shadow(c, z, size, color, blur) {
  ctx.save();
  onPlane(c, z, false, 3e4);
  ctx.beginPath(); rounded(-size / 2, -size / 2, size, size, G.r);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowColor = color; ctx.shadowBlur = Math.max(0, blur) * c.dpr; ctx.shadowOffsetX = -3e4;
  ctx.fillStyle = '#000'; ctx.fill();
  ctx.restore();
}

/* Plate patterns */
const circuit = (() => {
  const rnd = random(2 * 7919 + 13), g = G.w / 22, lim = G.w / 2 - g * 1.5;
  const snap = v => Math.round(v / g) * g, traces = [], pads = [], chips = [];
  for (let i = 0, n = 2 + Math.floor(rnd() * 2); i < n; i++) {
    const w = g * (4 + Math.floor(rnd() * 4)), h = g * (3 + Math.floor(rnd() * 3));
    chips.push([snap(-lim + rnd() * (2 * lim - w)), snap(-lim + rnd() * (2 * lim - h)), w, h]);
  }
  const dir = [[1, 0], [0, 1], [-1, 0], [0, -1]], out = (x, y) => Math.abs(x) > lim || Math.abs(y) > lim;
  for (let i = 0; i < 18; i++) {
    let x = snap(-lim + rnd() * 2 * lim), y = snap(-lim + rnd() * 2 * lim), d = Math.floor(rnd() * 4);
    const line = [[x, y]], runs = 2 + Math.floor(rnd() * 3);
    for (let j = 0; j < runs; j++) {
      const len = g * (2 + Math.floor(rnd() * 6));
      let nx = x + dir[d][0] * len, ny = y + dir[d][1] * len;
      if (out(nx, ny)) break;
      line.push([x = nx, y = ny]);
      const turn = (d + (rnd() < .5 ? 1 : 3)) % 4;
      nx = x + (dir[d][0] + dir[turn][0]) * g; ny = y + (dir[d][1] + dir[turn][1]) * g;
      if (out(nx, ny)) break;
      line.push([x = nx, y = ny]); d = turn;
    }
    if (line.length > 1) { traces.push(line); pads.push(line[0], [x, y]); }
  }
  return { g, traces, pads, chips };
})();

function pattern(c, z, kind, color) {
  const h = G.w / 2;
  onPlane(c, z); ctx.beginPath();
  if (kind === 'dots') {
    const s = G.w / 20, r = G.w * .0045;
    for (let x = -h + s; x < h - .5; x += s) for (let y = -h + s; y < h - .5; y += s) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
    ctx.fillStyle = color; ctx.fill();
  } else if (kind === 'circuit') {
    for (const t of circuit.traces) t.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p));
    for (const p of circuit.chips) rounded(...p, circuit.g * .45);
    ctx.lineJoin = 'round'; hairline(c, color);
    onPlane(c, z); ctx.beginPath();
    const r = circuit.g * .32;
    for (const [x, y] of circuit.pads) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
    ctx.fillStyle = color; ctx.fill();
  } else {
    if (kind === 'stripes') for (let x = -h - G.w; x < h; x += G.w / 26) { ctx.moveTo(x, -h); ctx.lineTo(x + G.w, h); }
    else for (let v = -h + G.w / 12; v < h - .5; v += G.w / 12) { ctx.moveTo(v, -h); ctx.lineTo(v, h); ctx.moveTo(-h, v); ctx.lineTo(h, v); }
    hairline(c, color);
  }
}

const ports = Array.from({ length: PORTS }, (_, i) => {
  const a = i * 2.39996 + .9, r = (.13 + .17 * (i / (PORTS - 1))) * G.w;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, seed: i * .618034 % 1 };
});
const sparks = new Map();
function spark(color, hot) {
  const rgb = color.slice(0, 3).map(Math.round).join(), key = rgb + hot;
  if (sparks.has(key)) return sparks.get(key);
  const s = document.createElement('canvas'); s.width = s.height = 64;
  const x = s.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, hot ? '#fff' : `rgba(${rgb},1)`); g.addColorStop(.14, `rgba(${rgb},.95)`);
  g.addColorStop(.38, `rgba(${rgb},.32)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  sparks.set(key, s); return s;
}

/* Floor */
function floor(c, z, zr, light) {
  const { w, h } = A, lim = Math.hypot(G.w, G.w) * 10;
  const pts = [[0, 0], [w, 0], [0, h], [w, h]].map(p => unproject(c, ...p, z));
  const lo = k => Math.max(-lim, Math.floor(Math.min(...pts.map(p => p[k])) / CELL) * CELL);
  const hi = k => Math.min(lim, Math.ceil(Math.max(...pts.map(p => p[k])) / CELL) * CELL);
  const x0 = lo('x'), x1 = hi('x'), y0 = lo('y'), y1 = hi('y');
  const o = project(c, 0, 0, z), far = Math.max(1, ...[[0, 0], [w, 0], [0, h], [w, h]].map(p => Math.hypot(p[0] - o.x, p[1] - o.y)));
  const alpha = .06 + (light ? .28 : .3) * GRID;
  const ink = k => {
    const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, far);
    g.addColorStop(0, css(pal.text, Math.min(1, alpha * k)));
    g.addColorStop(.32, css(pal.text, Math.min(1, alpha * k * .8)));
    g.addColorStop(1, css(pal.text, Math.min(1, alpha * k * .34)));
    return g;
  };
  onPlane(c, z); ctx.beginPath();
  for (let x = x0; x <= x1 + .5; x += CELL) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
  for (let y = y0; y <= y1 + .5; y += CELL) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
  hairline(c, ink(1));
  const nx = Math.round((x1 - x0) / CELL), ny = Math.round((y1 - y0) / CELL);
  if ((nx + 1) * (ny + 1) <= 9000) {
    ctx.beginPath();
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const p = project(c, x0 + i * CELL, y0 + j * CELL, z);
      if (p.x < -3 || p.y < -3 || p.x > w + 3 || p.y > h + 3) continue;
      ctx.moveTo(p.x + 1.05, p.y); ctx.arc(p.x, p.y, 1.05, 0, TAU);
    }
    ctx.fillStyle = ink(1.9); ctx.fill();
  }
  onPlane(c, z); plate();
  ctx.setLineDash([3, 5]); hairline(c, css(pal.text, Math.min(1, alpha * 1.5))); ctx.setLineDash([]);

  // Fade the grid out at the edges of the stage
  const inner = n => compact ? clamp(n * .2, 40, 110) : clamp(n * .2, 56, 170);
  const fade = compact ? { l: 0, r: 0, t: inner(h), b: inner(h) } : { l: inner(w), r: 36, t: 36, b: 36 };
  const wipe = (size, a, b, horizontal) => {
    a = clamp(a, 0, size * .45) / size; b = clamp(b, 0, size * .45) / size;
    if (a + b <= 0) return;
    const g = horizontal ? ctx.createLinearGradient(0, 0, size, 0) : ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, a ? 'rgba(0,0,0,0)' : '#000');
    if (a) { g.addColorStop(a * .45, 'rgba(0,0,0,.32)'); g.addColorStop(a, '#000'); }
    if (b) { g.addColorStop(1 - b, '#000'); g.addColorStop(1 - b * .45, 'rgba(0,0,0,.32)'); }
    g.addColorStop(1, b ? 'rgba(0,0,0,0)' : '#000');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  };
  ctx.save(); onScreen(c); ctx.globalCompositeOperation = 'destination-in';
  wipe(w, fade.l, fade.r, true); wipe(h, fade.t, fade.b, false);
  ctx.restore();
  shadow(c, z, G.w * .9, light ? 'rgba(26,28,44,.2)' : 'rgba(0,0,0,.75)', 14 + (zr[0] - G.t - z) * c.s * .3);
}

/* Draw one frame */
function draw() {
  const { w, h, dpr } = A;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (w < 4 || h < 4) return;
  const light = S.theme === 'light', half = G.w / 2, diag = Math.hypot(G.w, G.w);

  // Camera: fit the open stack inside the stage, then add sway, parallax and drag
  const inset = compact ? { l: 20, t: 0, r: 20, b: 0 } : { l: 28, t: 64, r: 64, b: 64 };
  const iw = Math.max(40, w - inset.l - inset.r), ih = Math.max(40, h - inset.t - inset.b), m = clamp(iw * .04, 12, 36);
  const fw = Math.max(40, iw - m * 2), fh = Math.max(40, ih - m * 2), sway = still ? 0 : CAM.sway;
  const tilt = clamp(CAM.tilt + A.pitch + A.parY + Math.sin(A.time * .27) * sway * .22, 6, 85) * RAD;
  const turn = (CAM.rotation + A.yaw + A.parX + Math.sin(A.time * .33) * sway) * RAD;
  const tall = (N - 1) * PLATE.spread + G.t + PLATE.lift;
  const c = A.cam = { ct: Math.cos(turn), st: Math.sin(turn), sp: Math.sin(tilt), cp: Math.cos(tilt), dpr,
    s: Math.max(.05, Math.min(fw / diag, fh / (diag * Math.sin(CAM.tilt * RAD) + tall * Math.cos(CAM.tilt * RAD)))),
    cx: inset.l + m + fw / 2, cy: inset.t + ih / 2 };
  const mid = (A.z[0] - G.t + A.z[N - 1]) / 2, ready = smooth(.2, .7, A.e);
  const zr = A.zr = A.z.map(z => z - mid);
  A.rest = zr.map((z, i) => z - clamp(A.act[i], 0, 1.2) * PLATE.lift * ready);

  floor(c, -((N - 1) * PLATE.spread + G.t) / 2 - G.t - diag * .16, zr, light);

  const lx = -c.ct * half, ly = c.st * half;          // light comes from the left of the screen
  const dim = smooth(.25, .7, A.e) * .9, acc = pal.acc;
  for (let i = 0; i < N; i++) {
    const layer = LAYERS[N - 1 - i], num = N - i, z = zr[i], on = A.act[i];
    const haze = dim * (1 - clamp(on, 0, 1)) * .44, tone = col => haze > .001 ? mix(col, pal.bg, haze) : col;

    // Side walls
    const rim = mix(light ? mix(pal.edge, WHITE, .55) : mix(pal.edge, pal.text, .17), acc, .55 * on);
    onPlane(c, z);
    const side = ctx.createLinearGradient(lx, ly, -lx, -ly);
    side.addColorStop(0, css(tone(rim))); side.addColorStop(.5, css(tone(mix(rim, pal.edge, .65)))); side.addColorStop(1, css(tone(pal.edge)));
    ctx.fillStyle = side;
    const slices = clamp(Math.ceil(G.t * c.cp * c.s / .7), 2, 32);
    for (let k = slices; k >= 1; k--) { onPlane(c, z - G.t * k / slices); plate(); ctx.fill(); }

    // Top face
    onPlane(c, z); plate();
    const face = ctx.createLinearGradient(lx, ly, -lx, -ly);
    face.addColorStop(0, css(tone(mix(light ? WHITE : mix(pal.plate, pal.text, .075), acc, .08 * on))));
    face.addColorStop(.55, css(tone(pal.plate)));
    face.addColorStop(1, css(tone(mix(pal.plate, pal.edge, light ? .16 : .42))));
    ctx.fillStyle = face; ctx.fill();

    ctx.save(); ctx.clip();
    if (on > .005) { ctx.fillStyle = css(acc, .05 * on); ctx.fill(); }
    if (i < N - 1) {                                  // contact shadow from the plate above
      const gap = zr[i + 1] - G.t - z, near = clamp(1 - gap / (diag * .6), 0, 1);
      if (near > .01) shadow(c, z, G.w * .94, light ? `rgba(26,28,44,${.12 * near})` : `rgba(0,0,0,${.4 * near})`, 6 + gap * c.s * .4);
    }
    pattern(c, z, layer.pattern, css(tone(mix(pal.text, acc, .3 + .7 * on)), (light ? .16 : .12) + .3 * on));
    if (on > .02) {                                   // scanning band
      const y = lerp(half, -half, still ? .5 : A.time * .38 % 1.5 - .25), len = G.w * .16;
      onPlane(c, z);
      const g = ctx.createLinearGradient(0, y + len, 0, y);
      g.addColorStop(0, css(acc, 0)); g.addColorStop(.9, css(acc, (light ? .14 : .2) * on)); g.addColorStop(1, css(acc, 0));
      ctx.fillStyle = g; ctx.fillRect(-half, y, G.w, len);
    }
    onPlane(c, z, true);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.font = `600 ${(G.w * .04).toFixed(2)}px ${FONT}`;
    ctx.fillStyle = css(tone(mix(pal.muted, acc, on)), light ? 1 : .95);
    ctx.fillText(`${pad(num)}  ${layer.tag}`, -half + G.w * .065, half - G.w * .07);
    ctx.textAlign = 'right';
    ctx.font = `600 ${(G.w * .16).toFixed(2)}px ${FONT}`;
    ctx.fillStyle = css(tone(pal.text), (light ? .07 : .05) + .08 * on);
    ctx.fillText(pad(num), half - G.w * .06, -half + G.w * .21);
    ctx.restore();

    // Ports
    const p = G.w * .046;
    for (const t of ports) {
      onPlane(c, z); ctx.beginPath(); rounded(t.x - p / 2, t.y - p / 2, p, p, p * .22);
      ctx.fillStyle = css(tone(mix(pal.plate, pal.edge, .55))); ctx.fill();
      hairline(c, css(tone(acc), .3 + .6 * on));
    }

    // Outline, with a glow when active
    onPlane(c, z); plate();
    hairline(c, css(tone(light ? mix(pal.edge, pal.text, .12) : mix(pal.text, pal.plate, .8))));
    if (on > .01) {
      ctx.save();
      ctx.shadowColor = ctx.strokeStyle = css(acc, .9 * on); ctx.shadowBlur = 22 * on * dpr; ctx.lineWidth = 1.25; ctx.stroke();
      ctx.restore();
    }

    // Beams and packets travelling down from the next plate
    if (i === N - 1) continue;
    const top = zr[i + 1] - G.t;
    if (top - z <= 4) continue;
    const vis = smooth(.12, .55, A.e), amt = .45 + .55 * Math.max(clamp(on, 0, 1), clamp(A.act[i + 1], 0, 1));
    onScreen(c);
    for (const t of ports) {
      const a = project(c, t.x, t.y, z), b = project(c, t.x, t.y, top), g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      g.addColorStop(0, css(acc, .06 * vis)); g.addColorStop(.5, css(acc, .5 * vis * amt)); g.addColorStop(1, css(acc, .06 * vis));
      ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      if (vis < .01) continue;
      const img = spark(acc, !light), size = (light ? 15 : 22) * (.75 + .35 * amt);
      ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      for (let k = 0; k < PACKETS; k++) {
        const f = (A.time * (still ? .3 : 1) * .45 + k / PACKETS + t.seed + i * .173) % 1, glow = Math.sin(Math.PI * f) * vis * amt;
        for (let j = 0; j < 3; j++) {
          const q = clamp(f - j * .05, 0, 1), d = size * (1 - j * .2);
          ctx.globalAlpha = glow * (1 - j * .34);
          ctx.drawImage(img, lerp(b.x, a.x, q) - d / 2, lerp(b.y, a.y, q) - d / 2, d, d);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
  canvas.classList.add('ready');
}

/* Pointer: hover, pin, drag to turn */
const point = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
function pick(x, y, keep = -1) {
  if (!A.cam) return -1;
  const inside = z => { const p = unproject(A.cam, x, y, z); return Math.abs(p.x) <= G.w / 2 && Math.abs(p.y) <= G.w / 2; };
  for (let i = N - 1; i >= 0; i--) {
    const l = N - 1 - i;
    if (inside(A.zr[i]) || inside(A.zr[i] - G.t) || l === keep && (inside(A.rest[i]) || inside(A.rest[i] - G.t))) return l;
  }
  return -1;
}
stage.addEventListener('pointermove', e => {
  const p = point(e), d = A.drag;
  A.over = true; A.px = p.x / Math.max(1, p.w) * 2 - 1; A.py = p.y / Math.max(1, p.h) * 2 - 1;
  if (d) {
    const dx = p.x - d.x, dy = p.y - d.y;
    d.moved = Math.max(d.moved, Math.abs(dx) + Math.abs(dy));
    if (d.moved > 4) {
      const t = performance.now(), dt = Math.max(1, t - d.t) / 1000;
      const yaw = d.yaw + dx * .32, pitch = e.pointerType === 'mouse' ? clamp(d.pitch + dy * .14, -16, 22) : A.pitch;
      d.vx = lerp(d.vx, (yaw - A.yaw) / dt, .5); d.vy = lerp(d.vy, (pitch - A.pitch) / dt, .5); d.t = t;
      A.yaw = yaw; A.pitch = pitch; A.yawV = A.pitchV = 0;
      stage.style.cursor = 'grabbing';
    }
    return;
  }
  const hit = pick(p.x, p.y, A.hit);
  if (hit !== A.hit) { A.hit = hit; if (e.pointerType === 'mouse') hit >= 0 ? hover(hit, 'stage') : unhover('stage'); }
  stage.style.cursor = hit >= 0 ? 'pointer' : 'grab';
});
stage.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const p = point(e);
  A.drag = { x: p.x, y: p.y, yaw: A.yaw, pitch: A.pitch, moved: 0, t: performance.now(), vx: 0, vy: 0, hit: pick(p.x, p.y, e.pointerType === 'mouse' ? A.hit : -1) };
  stage.setPointerCapture(e.pointerId);
});
const release = e => {
  const d = A.drag;
  if (!d) return;
  A.drag = null;
  if (d.moved < 6) {
    if (e.type === 'pointerup') { if (d.hit >= 0) pin(d.hit); else { S.locked = null; render(); } }
  } else { A.yawV = clamp(d.vx, -420, 420); A.pitchV = clamp(d.vy, -200, 200); }
  stage.style.cursor = 'grab';
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);
stage.addEventListener('pointerleave', () => { A.over = false; A.hit = -1; unhover('stage'); });

/* Layout and loop */
function layout() {
  const w = root.offsetWidth;
  compact = w < 900;
  root.classList.toggle('compact', compact);
  root.style.setProperty('--stage-h', Math.round(clamp(w * 1.08, 340, 600)) + 'px');
  const k = compact ? .64 : clamp((w - 184) * .4 / 420, .7, 1);
  root.style.setProperty('--head', Math.round(56 * k * 10) / 10 + 'px');
  if (!compact) {
    root.style.setProperty('--slot-h', slot.offsetHeight + 'px');
    root.style.setProperty('--list-h', list.offsetHeight + 'px');
  }
  const sw = stage.offsetWidth, sh = stage.offsetHeight, dpr = Math.min(touch ? 1.75 : 2, devicePixelRatio || 1);
  if (sw !== A.w || sh !== A.h || dpr !== A.dpr) {
    A.w = sw; A.h = sh; A.dpr = dpr;
    canvas.width = Math.max(1, Math.round(sw * dpr)); canvas.height = Math.max(1, Math.round(sh * dpr));
    draw();
  }
}
let raf = 0;
const frame = t => {
  const dt = A.last ? Math.max(0, (t - A.last) / 1000) : 1 / 60;
  A.last = t;
  step(Math.min(1 / 30, dt), Math.min(.25, dt)); draw();
  raf = requestAnimationFrame(frame);
};
render(); layout();
// Re-measure on the next frame: resizing things inside the observer itself triggers a "ResizeObserver loop" error
let queued = 0;
const relayout = () => { queued ||= requestAnimationFrame(() => { queued = 0; layout(); }); };
const ro = new ResizeObserver(relayout);
[root, stage, slot, list].forEach(el => ro.observe(el));
addEventListener('resize', relayout);
new IntersectionObserver(([e]) => {                   // sleep while off-screen
  if (e.isIntersecting && !raf) { A.last = 0; raf = requestAnimationFrame(frame); }
  else if (!e.isIntersecting) { cancelAnimationFrame(raf); raf = 0; }
}, { rootMargin: '200px 0px' }).observe(root);
})();
