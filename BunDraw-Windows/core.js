'use strict';
const VERSION = '1.3.6';
const WAVE_RATE = 100;
const $ = id => document.getElementById(id);
const uid = () => crypto.randomUUID().toUpperCase();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
const hexOf = c => '#' + [c.r, c.g, c.b].map(v => clamp(Math.round(v * 255), 0, 255).toString(16).padStart(2, '0')).join('');
const rgbaOf = h => ({ r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255, a: 1 });
const sameColor = (a, b) => Math.abs(a.r - b.r) < .003 && Math.abs(a.g - b.g) < .003 && Math.abs(a.b - b.b) < .003;

/* ---------------- model ---------------- */
let S = null; // the open project
const newLayer = name => ({ id: uid(), name, visible: true, opacity: 1, locked: false, strokes: [], rev: 0 });
const newFrame = () => ({ id: uid(), layers: [newLayer('Dough')], rev: 0 });
function newProject(w, h, fps, name = 'Untitled') {
  return { id: 'p' + Date.now(), name, w, h, fps, bg: { r: 1, g: 1, b: 1, a: 1 }, frames: [newFrame()], cur: 0, layer: 0, sel: new Set([0]),
    images: new Map(), audioPath: null, audioVolume: null, clipStart: null, clipEnd: null, backgroundImage: null };
}
const curFrame = () => S.frames[S.cur];
const curLayer = () => { const f = curFrame(); return f.layers[clamp(S.layer, 0, f.layers.length - 1)]; };
function touch(f, l) { f.rev++; if (l) l.rev++; layerCache.delete(l && l.id); }
function makeStroke(o) {
  return { id: uid(), pts: o.pts, color: o.color, size: o.size ?? 6, opacity: o.opacity ?? 1, brush: o.brush || 'inkPen', sensitivity: o.sensitivity ?? 1, fill: o.fill || 0, img: o.img || null };
}
const cloneStroke = (s, o = {}) => Object.assign({}, s, { pts: s.pts.slice() }, o);

/* ---------------- history ---------------- */
const H = { undo: [], redo: [], limit: 200 };
function act(doFn, undoFn) { doFn(); H.undo.push({ doFn, undoFn }); if (H.undo.length > H.limit) H.undo.shift(); H.redo.length = 0; onChange(); }
function undo() { const a = H.undo.pop(); if (!a) return; a.undoFn(); H.redo.push(a); onChange(); }
function redo() { const a = H.redo.pop(); if (!a) return; a.doFn(); H.undo.push(a); onChange(); }
function setStrokes(f, l, list) { const old = l.strokes; act(() => { l.strokes = list; touch(f, l); }, () => { l.strokes = old; touch(f, l); }); }
function addStrokes(f, l, arr) { setStrokes(f, l, l.strokes.concat(arr)); }
let onChange = () => {};
const setOnChange = fn => { onChange = fn; };

/* ---------------- rendering ---------------- */
const layerCache = new Map(), frameCache = new Map();
function drawPaper(ctx) {
  ctx.fillStyle = `rgba(${Math.round(S.bg.r * 255)},${Math.round(S.bg.g * 255)},${Math.round(S.bg.b * 255)},${S.bg.a ?? 1})`; ctx.fillRect(0, 0, S.w, S.h);
  const im = S.backgroundImage && S.images.get(String(S.backgroundImage).toUpperCase()), bm = im && getBmp(im);
  if (bm) { const k = Math.max(S.w / bm.width, S.h / bm.height), dw = bm.width * k, dh = bm.height * k; ctx.drawImage(bm, (S.w - dw) / 2, (S.h - dh) / 2, dw, dh); }
}
function renderLayerInto(cv, l) {
  const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
  for (const s of l.strokes) Engine.drawStroke(x, s, S.w, S.h, S.images);
}
function layerCanvas(l) {
  let c = layerCache.get(l.id);
  if (!c || c.rev !== l.rev) { if (!c) c = { cv: mk(S.w, S.h) }; c.rev = l.rev; renderLayerInto(c.cv, l); layerCache.set(l.id, c); }
  return c.cv;
}
let scratchCv = null;
function frameCanvas(f, paper = true) {
  const key = f.id + (paper ? 'p' : 'n'), hit = frameCache.get(key);
  if (hit && hit.rev === f.rev && hit.sig === sigOf(f)) { frameCache.delete(key); frameCache.set(key, hit); return hit.cv; }
  const cv = hit ? hit.cv : mk(S.w, S.h), x = cv.getContext('2d'); x.clearRect(0, 0, S.w, S.h);
  if (paper) drawPaper(x);
  for (const l of f.layers) {
    if (!l.visible || !l.strokes.length) continue;
    let src;
    if (f === curFrame()) src = layerCanvas(l);
    else { if (!scratchCv || scratchCv.width !== S.w || scratchCv.height !== S.h) scratchCv = mk(S.w, S.h); renderLayerInto(scratchCv, l); src = scratchCv; }
    x.globalAlpha = l.opacity ?? 1; x.drawImage(src, 0, 0); x.globalAlpha = 1;
  }
  frameCache.set(key, { rev: f.rev, sig: sigOf(f), cv });
  while (frameCache.size > 40) frameCache.delete(frameCache.keys().next().value);
  return cv;
}
const sigOf = f => f.layers.map(l => (l.visible ? 1 : 0) + ':' + (l.opacity ?? 1)).join('|') + '|' + (S.backgroundImage || '') + hexOf(S.bg);
function resetCaches() { layerCache.clear(); frameCache.clear(); }

/* ---------------- geometry helpers ---------------- */
function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function strokeBBox(s) {
  const n = s.pts.length / 3; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) { const x = s.pts[i * 3], y = s.pts[i * 3 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const pad = (s.fill === 2 || s.fill === 3) ? 0 : s.size * specOf(s.brush).sizeScale / 2 + 1;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}
function strokeHit(s, px, py, pad) { // click hit test
  const n = s.pts.length / 3, P = i => [s.pts[i * 3], s.pts[i * 3 + 1]];
  if (s.fill === 3) return n >= 4 && pointInPoly(px, py, [P(0), P(1), P(2), P(3)]);
  if (s.fill === 2) { for (let i = 0; i + 2 < n; i += 4) { const a = P(i), c = P(i + 2); if (px >= Math.min(a[0], c[0]) && px <= Math.max(a[0], c[0]) && py >= Math.min(a[1], c[1]) && py <= Math.max(a[1], c[1])) return true; } return false; }
  const reach = s.size * specOf(s.brush).sizeScale / 2 + pad;
  if (n === 1) return Math.hypot(P(0)[0] - px, P(0)[1] - py) <= reach;
  for (let i = 1; i < n; i++) {
    const a = P(i - 1), b = P(i), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; let t = l2 > 0 ? ((px - a[0]) * dx + (py - a[1]) * dy) / l2 : 0; t = clamp(t, 0, 1);
    if (Math.hypot(a[0] + dx * t - px, a[1] + dy * t - py) <= reach) return true;
  }
  return false;
}
/** Does the stroke touch the rectangle r={x,y,w,h}? */
function strokeTouchesRect(s, r) {
  const b = strokeBBox(s); if (b.x > r.x + r.w || b.x + b.w < r.x || b.y > r.y + r.h || b.y + b.h < r.y) return false;
  const n = s.pts.length / 3, P = i => [s.pts[i * 3], s.pts[i * 3 + 1]];
  const inR = (x, y, e = 0) => x >= r.x - e && x <= r.x + r.w + e && y >= r.y - e && y <= r.y + r.h + e;
  if (s.fill === 3) return true;
  if (s.fill === 2) { for (let i = 0; i + 2 < n; i += 4) { const a = P(i), c = P(i + 2); if (Math.min(a[0], c[0]) <= r.x + r.w && Math.max(a[0], c[0]) >= r.x && Math.min(a[1], c[1]) <= r.y + r.h && Math.max(a[1], c[1]) >= r.y) return true; } return false; }
  const reach = s.size * specOf(s.brush).sizeScale / 2;
  for (let i = 0; i < n; i++) {
    const a = P(i); if (inR(a[0], a[1], reach)) return true;
    if (i) { const p = P(i - 1), len = Math.hypot(a[0] - p[0], a[1] - p[1]), steps = Math.ceil(len / 3); for (let k = 1; k < steps; k++) { const t = k / steps; if (inR(p[0] + (a[0] - p[0]) * t, p[1] + (a[1] - p[1]) * t, reach)) return true; } }
  }
  return false;
}
function strokeTouchesPoly(s, poly) {
  const n = s.pts.length / 3, P = i => [s.pts[i * 3], s.pts[i * 3 + 1]];
  if (s.fill === 3) { const q = [P(0), P(1), P(2), P(3)]; return q.some(p => pointInPoly(p[0], p[1], poly)) || pointInPoly((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, poly); }
  for (let i = 0; i < n; i++) { const a = P(i); if (pointInPoly(a[0], a[1], poly)) return true; if (i && s.fill !== 2) { const p = P(i - 1); if (pointInPoly((a[0] + p[0]) / 2, (a[1] + p[1]) / 2, poly)) return true; } }
  return false;
}
/** Cuts a stroke along a polygon. Returns {inside:[strokes], outside:[strokes]} */
function splitStroke(s, poly) {
  const n = s.pts.length / 3, P = i => [s.pts[i * 3], s.pts[i * 3 + 1], s.pts[i * 3 + 2]];
  if (n < 2) { const p = P(0); return pointInPoly(p[0], p[1], poly) ? { inside: [s], outside: [] } : { inside: [], outside: [s] }; }
  const runs = []; let cur = null;
  for (let i = 1; i < n; i++) {
    const a = P(i - 1), b = P(i), ts = [0, 1];
    for (let e = 0; e < poly.length; e++) {
      const c = poly[e], d = poly[(e + 1) % poly.length], r = [b[0] - a[0], b[1] - a[1]], q = [d[0] - c[0], d[1] - c[1]], den = r[0] * q[1] - r[1] * q[0];
      if (Math.abs(den) < 1e-12) continue;
      const t = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
      if (t > 1e-6 && t < 1 - 1e-6 && u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k++) {
      const t0 = ts[k], t1 = ts[k + 1]; if (t1 - t0 < 1e-9) continue;
      const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], p0 = at(t0), p1 = at(t1), m = at((t0 + t1) / 2), inside = pointInPoly(m[0], m[1], poly);
      if (cur && cur.inside === inside) cur.pts.push(...p1); else { if (cur) runs.push(cur); cur = { inside, pts: [...p0, ...p1] }; }
    }
  }
  if (cur) runs.push(cur);
  const out = { inside: [], outside: [] }; let keep = false;
  runs.forEach(r => { const side = r.inside ? 'inside' : 'outside', id = (!r.inside && !keep) ? s.id : uid(); if (!r.inside) keep = true; out[side].push(Object.assign({}, s, { id, pts: r.pts })); });
  if (!keep && out.inside.length) { /* nothing outside: inside keeps nothing special */ }
  return out;
}
function splitRegion(s, r) { // bucket-fill rectangles cut by a box
  const n = s.pts.length / 3, ins = [], outs = [];
  const add = (arr, x0, y0, x1, y1) => { if (x1 - x0 > .01 && y1 - y0 > .01) arr.push(x0, y0, 1, x1, y0, 1, x1, y1, 1, x0, y1, 1); };
  for (let i = 0; i + 2 < n; i += 4) {
    const ax = s.pts[i * 3], ay = s.pts[i * 3 + 1], cx = s.pts[(i + 2) * 3], cy = s.pts[(i + 2) * 3 + 1], x0 = Math.min(ax, cx), x1 = Math.max(ax, cx), y0 = Math.min(ay, cy), y1 = Math.max(ay, cy);
    const ix0 = Math.max(x0, r.x), ix1 = Math.min(x1, r.x + r.w), iy0 = Math.max(y0, r.y), iy1 = Math.min(y1, r.y + r.h);
    if (ix1 <= ix0 || iy1 <= iy0) { add(outs, x0, y0, x1, y1); continue; }
    add(ins, ix0, iy0, ix1, iy1); add(outs, x0, y0, x1, iy0); add(outs, x0, iy1, x1, y1); add(outs, x0, iy0, ix0, iy1); add(outs, ix1, iy0, x1, iy1);
  }
  const res = { inside: [], outside: [] };
  if (ins.length) res.inside.push(Object.assign({}, s, { id: uid(), pts: ins }));
  if (outs.length) res.outside.push(Object.assign({}, s, { id: s.id, pts: outs }));
  return res;
}
/** Apply an affine transform [a,b,c,d,e,f] to a stroke (size scales with the average stretch). */
function transformStroke(s, m, scaleSize = true) {
  const pts = s.pts.slice(), k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  for (let i = 0; i < pts.length; i += 3) { const x = pts[i], y = pts[i + 1]; pts[i] = m[0] * x + m[2] * y + m[4]; pts[i + 1] = m[1] * x + m[3] * y + m[5]; }
  return Object.assign({}, s, { pts, size: scaleSize && s.fill !== 2 && s.fill !== 3 ? s.size * k : s.size });
}

/* ---------------- paint bucket ---------------- */
function bucketFill(f, sx, sy, color, opacity, tol = 40) {
  const W = S.w, Hh = S.h; sx |= 0; sy |= 0; if (sx < 0 || sy < 0 || sx >= W || sy >= Hh) return null;
  const ref = frameCanvas(f).getContext('2d').getImageData(0, 0, W, Hh).data, i0 = (sy * W + sx) * 4, tr = ref[i0], tg = ref[i0 + 1], tb = ref[i0 + 2], ta = ref[i0 + 3];
  const seen = new Uint8Array(W * Hh), stack = [sx, sy];
  const match = i => Math.abs(ref[i] - tr) + Math.abs(ref[i + 1] - tg) + Math.abs(ref[i + 2] - tb) + Math.abs(ref[i + 3] - ta) <= tol;
  while (stack.length) { const y = stack.pop(), x = stack.pop(), k = y * W + x; if (x < 0 || y < 0 || x >= W || y >= Hh || seen[k] || !match(k * 4)) continue; seen[k] = 1; stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1); }
  const grown = new Uint8Array(seen); // grow by 1 px to cover anti-aliased edges
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (!seen[y * W + x]) { if ((x > 0 && seen[y * W + x - 1]) || (x < W - 1 && seen[y * W + x + 1]) || (y > 0 && seen[(y - 1) * W + x]) || (y < Hh - 1 && seen[(y + 1) * W + x])) grown[y * W + x] = 1; }
  const pts = []; let open = new Map(); // "x0,x1" -> rect
  const rects = [];
  for (let y = 0; y <= Hh; y++) {
    const runs = new Map();
    if (y < Hh) for (let x = 0; x < W;) { if (!grown[y * W + x]) { x++; continue; } const x0 = x; while (x < W && grown[y * W + x]) x++; runs.set(x0 + ',' + x, [x0, x]); }
    for (const [key, r] of open) if (!runs.has(key)) { rects.push(r); open.delete(key); }
    for (const [key, v] of runs) if (open.has(key)) open.get(key).y1 = y + 1; else open.set(key, { x0: v[0], x1: v[1], y0: y, y1: y + 1 });
    for (const [key, r] of open) if (!runs.has(key)) { rects.push(r); open.delete(key); }
  }
  for (const [, r] of open) rects.push(r);
  if (!rects.length) return null;
  rects.forEach(r => pts.push(r.x0, r.y0, 1, r.x1, r.y0, 1, r.x1, r.y1, 1, r.x0, r.y1, 1));
  return makeStroke({ pts, color, size: 1, opacity, brush: 'inkPen', fill: 2, sensitivity: 0 });
}

/* ---------------- images ---------------- */
let useClock = 0;
function getBmp(im) {
  if (!im) return null; if (im.bmp) { im.used = ++useClock; return im.bmp; }
  if (!im.loading) { im.loading = true; bitmapFromB64(im.b64).then(b => { im.bmp = b; im.loading = false; im.used = ++useClock; evictImages(); invalidateAll(); }).catch(() => { im.loading = false; im.bad = true; }); }
  return null;
}
function evictImages() {
  const all = [...S.images.values()].filter(i => i.bmp); if (all.length <= 36) return;
  all.sort((a, b) => a.used - b.used).slice(0, all.length - 30).forEach(i => { try { i.bmp.close(); } catch (e) { /* ignore */ } i.bmp = null; });
}
function invalidateAll() { frameCache.clear(); layerCache.clear(); if (S && typeof render === 'function') { render(); if (typeof refreshThumbs === 'function') refreshThumbs(); } }
async function warmFrame(f) {
  const ids = new Set(); f.layers.forEach(l => l.strokes.forEach(s => { if (s.fill === 3) ids.add(String(s.img).toUpperCase()); }));
  if (S.backgroundImage) ids.add(String(S.backgroundImage).toUpperCase());
  let missing = false; for (const id of ids) { const im = S.images.get(id); if (im && !im.bmp && !im.bad) { im.bmp = await bitmapFromB64(im.b64).catch(() => null); im.used = ++useClock; missing = missing || !!im.bmp; } }
  if (missing) { frameCache.clear(); layerCache.clear(); }
}
async function bitmapFromB64(b64) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return createImageBitmap(new Blob([u])); }
async function registerImage(canvasOrBlobUrl, type = 'image/png', q) {
  const cv = canvasOrBlobUrl, url = cv.toDataURL(type, q), b64 = url.split(',')[1], id = uid();
  S.images.set(id, { b64, bmp: await createImageBitmap(cv), w: cv.width, h: cv.height }); return id;
}
function imageStroke(id, x0, y0, x1, y1, opacity = 1) {
  return makeStroke({ pts: [x0, y0, 1, x1, y0, 1, x1, y1, 1, x0, y1, 1], color: { r: 0, g: 0, b: 0, a: 1 }, size: 1, opacity, brush: 'inkPen', fill: 3, img: id, sensitivity: 0 });
}

/* ---------------- Mac-compatible file format ---------------- */
function asMap(v) { const m = new Map(); if (!v) return m; if (Array.isArray(v)) { for (let i = 0; i + 1 < v.length; i += 2) m.set(String(v[i]).toUpperCase(), v[i + 1]); } else Object.keys(v).forEach(k => m.set(k.toUpperCase(), v[k])); return m; }
function toMac(P = S) {
  const used = new Set(); if (P.backgroundImage) used.add(String(P.backgroundImage).toUpperCase());
  const frames = P.frames.map(f => {
    const strokes = [];
    f.layers.forEach(l => { strokes.push(l.id, l.strokes.map(s => { const o = { id: s.id, points: s.pts, color: s.color, size: s.size, opacity: s.opacity, brush: s.brush, sensitivity: s.sensitivity };
      if (s.fill) o.fill = s.fill; if (s.img) { o.img = s.img; used.add(String(s.img).toUpperCase()); } return o; })); });
    return { id: f.id, layers: f.layers.map(l => ({ id: l.id, name: l.name, visible: l.visible, opacity: l.opacity ?? 1, locked: !!l.locked })), strokes };
  });
  const out = { version: 2, name: P.name, width: P.w, height: P.h, fps: P.fps, background: P.bg, frames };
  if (P.audioPath) out.audioPath = P.audioPath; if (P.audioVolume != null) out.audioVolume = P.audioVolume;
  if (P.clipStart != null) { out.clipStart = P.clipStart; out.clipEnd = P.clipEnd; } if (P.backgroundImage) out.backgroundImage = P.backgroundImage;
  const imgs = []; P.images.forEach((im, id) => { if (used.has(id.toUpperCase())) imgs.push(id, im.b64); }); if (imgs.length) out.images = imgs;
  return out;
}
async function fromMac(o, keepId) {
  const P = { id: keepId || 'p' + Date.now(), name: o.name || 'Untitled', w: o.width, h: o.height, fps: o.fps || 12, bg: o.background || { r: 1, g: 1, b: 1, a: 1 }, frames: [], cur: 0, layer: 0, sel: new Set([0]),
    images: new Map(), audioPath: o.audioPath || null, audioVolume: o.audioVolume ?? null, clipStart: o.clipStart ?? null, clipEnd: o.clipEnd ?? null, backgroundImage: o.backgroundImage || null };
  for (const [id, b64] of asMap(o.images)) P.images.set(id, { b64, bmp: null });
  (o.frames || []).forEach(fr => {
    const sm = asMap(fr.strokes), f = { id: fr.id || uid(), layers: [], rev: 0 };
    (fr.layers || []).forEach(li => f.layers.push({ id: li.id || uid(), name: li.name || 'Layer', visible: li.visible !== false, opacity: li.opacity ?? 1, locked: !!li.locked, rev: 0,
      strokes: (sm.get(String(li.id).toUpperCase()) || []).map(s => ({ id: s.id || uid(), pts: s.points || [], color: s.color || { r: 0, g: 0, b: 0, a: 1 }, size: s.size ?? 6, opacity: s.opacity ?? 1, brush: s.brush || 'roundBrush', sensitivity: s.sensitivity ?? 1, fill: s.fill || 0, img: s.img || null })) }));
    if (!f.layers.length) f.layers.push(newLayer('Dough')); P.frames.push(f);
  });
  if (!P.frames.length) P.frames.push(newFrame());
  return P;
}
const isMacFile = o => !!(o && o.width && o.frames && o.frames[0] && 'strokes' in o.frames[0]);

/* ---------------- storage (project library) ---------------- */
const db = {
  open() { return new Promise((res, rej) => { const r = indexedDB.open('bundraw', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async put(o) { const d = await this.open(); return new Promise(res => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').put(o); t.oncomplete = res; }); },
  async all() { const d = await this.open(); return new Promise(res => { const r = d.transaction('p').objectStore('p').getAll(); r.onsuccess = () => res(r.result); }); },
  async del(id) { const d = await this.open(); return new Promise(res => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').delete(id); t.oncomplete = res; }); }
};
function libraryRecord() {
  const t = mk(220, Math.round(220 * S.h / S.w)), x = t.getContext('2d'); x.drawImage(frameCanvas(S.frames[0]), 0, 0, t.width, t.height);
  return { id: S.id, name: S.name, w: S.w, h: S.h, count: S.frames.length, modified: Date.now(), thumb: t.toDataURL('image/png'), data: toMac() };
}
let asTimer = null;
function autosaveSoon() { clearTimeout(asTimer); asTimer = setTimeout(() => { if (S) db.put(libraryRecord()); }, 1500); }

/* ---------------- text ---------------- */
const FONT_CHOICES = [['System', "'Segoe UI',system-ui,sans-serif"], ['Rounded', "'Arial Rounded MT Bold','Segoe UI Rounded','Varela Round','Segoe UI',sans-serif"], ['Serif', "Georgia,'Times New Roman',serif"], ['Mono', "Consolas,Menlo,monospace"], ['Helvetica Neue', "'Helvetica Neue',Arial,sans-serif"], ['Georgia', 'Georgia,serif'], ['Avenir Next', "'Avenir Next','Segoe UI',sans-serif"], ['Futura', "Futura,'Trebuchet MS',sans-serif"], ['Didot', "Didot,'Bodoni MT',serif"], ['Marker Felt', "'Marker Felt','Segoe Print',cursive"], ['Chalkduster', "Chalkduster,'Segoe Print',cursive"], ['Noteworthy', "Noteworthy,'Segoe Print',cursive"], ['Impact', 'Impact,Haettenschweiler,sans-serif'], ['Courier New', "'Courier New',monospace"]];
const defaultTextStyle = () => ({ font: 'Rounded', size: 72, bold: true, italic: false, underline: false, align: 1, spacing: 0, lineSpacing: 0, outline: false, outlineWidth: 6, outlineColor: '#000000', shadow: false });
function renderText(text, st, colorHex, scale = 2) {
  const fam = (FONT_CHOICES.find(f => f[0] === st.font) || FONT_CHOICES[1])[1], lines = String(text).split('\n'), fs = st.size * scale;
  const font = `${st.italic ? 'italic ' : ''}${st.bold ? 'bold ' : ''}${fs}px ${fam}`, m = mk(8, 8).getContext('2d'); m.font = font; m.letterSpacing = st.spacing * scale + 'px';
  const widths = lines.map(l => m.measureText(l).width), lh = fs * 1.2 + st.lineSpacing * scale, pad = (st.outline ? st.outlineWidth * scale : 0) + (st.shadow ? fs * .15 : 0) + fs * .1 + 4;
  const w = Math.ceil(Math.max(...widths, 1) + pad * 2), h = Math.ceil(lh * lines.length + pad * 2), cv = mk(w, h), x = cv.getContext('2d');
  x.font = font; x.letterSpacing = st.spacing * scale + 'px'; x.textBaseline = 'top'; x.lineJoin = 'round';
  lines.forEach((ln, i) => {
    const lw = widths[i], ox = st.align === 0 ? pad : st.align === 2 ? w - pad - lw : (w - lw) / 2, oy = pad + i * lh + (lh - fs * 1.2) / 2;
    if (st.shadow) { x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = fs * .08; x.shadowOffsetX = fs * .05; x.shadowOffsetY = fs * .06; x.fillStyle = colorHex; x.fillText(ln, ox, oy); x.restore(); }
    if (st.outline) { x.strokeStyle = st.outlineColor; x.lineWidth = st.outlineWidth * scale * 2; x.strokeText(ln, ox, oy); }
    x.fillStyle = colorHex; x.fillText(ln, ox, oy);
    if (st.underline) { x.fillRect(ox, oy + fs * 1.02, lw, Math.max(1, fs * .06)); }
  });
  return { cv, w: w / scale, h: h / scale };
}
