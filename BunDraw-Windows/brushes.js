'use strict';
/* Brush list and stamping engine, ported from the Mac app so strokes look the same. */
const B = (id, name, icon, style, o = {}) => Object.assign({ id, name, icon, style, sizeScale: 1, spacing: .1, hardness: 1, flow: 1, pressureSize: 0, pressureFlow: 0, scatter: 0, sizeJitter: 0, flowJitter: 0, angle: 0, roundness: 1, density: 1, dotScale: .1, bristles: 0, strokeAlpha: 1, multiply: false, isEraser: false }, o);
const BRUSHES = [
  B('hbPencil','HB Pencil','✏️','speckle',{sizeScale:.55,spacing:.15,flow:.85,pressureSize:.35,pressureFlow:.7,density:.8,dotScale:.12}),
  B('softPencil','6B Pencil','🖊️','speckle',{sizeScale:.9,spacing:.14,flow:.7,pressureSize:.5,pressureFlow:1,density:1,dotScale:.1,scatter:.04}),
  B('colorPencil','Color Pencil','🖍️','speckle',{sizeScale:.75,spacing:.13,flow:.75,pressureSize:.3,pressureFlow:.8,density:1,dotScale:.1}),
  B('charcoal','Charcoal','⬛','speckle',{sizeScale:1.7,spacing:.12,flow:.6,pressureSize:.5,pressureFlow:.9,density:1.1,dotScale:.08,scatter:.12,sizeJitter:.15,flowJitter:.4}),
  B('chalk','Chalk','🧂','speckle',{sizeScale:1.3,spacing:.15,flow:.8,pressureFlow:.6,density:.8,dotScale:.14,scatter:.05,flowJitter:.3}),
  B('inkPen','Ink Pen','🖋️','hard',{sizeScale:.8,spacing:.06,pressureSize:1}),
  B('technicalPen','Tech Pen','📐','hard',{sizeScale:.6,spacing:.08}),
  B('calligraphy','Calligraphy','🪶','ellipse',{sizeScale:1.6,spacing:.05,angle:35,roundness:.22,pressureSize:.4}),
  B('marker','Marker','🔶','ellipse',{sizeScale:1.6,spacing:.06,angle:-30,roundness:.6,strokeAlpha:.9}),
  B('highlighter','Highlighter','🟨','ellipse',{sizeScale:2.6,spacing:.06,angle:0,roundness:.35,strokeAlpha:.4,multiply:true}),
  B('roundBrush','Round Brush','🍞','soft',{sizeScale:1.2,spacing:.07,hardness:.75,flow:.9,pressureSize:.8,pressureFlow:.3}),
  B('softBrush','Soft Brush','☁️','soft',{sizeScale:1.8,spacing:.08,hardness:.1,flow:.45,pressureSize:.5,pressureFlow:.7}),
  B('flatBrush','Flat Brush','▬','ellipse',{sizeScale:1.6,spacing:.06,angle:25,roundness:.4,pressureSize:.5}),
  B('bristleBrush','Bristle','🧹','bristle',{sizeScale:1.5,spacing:.07,flow:.85,pressureSize:.5,bristles:16,dotScale:.045,flowJitter:.3}),
  B('oilPaint','Oil Paint','🫒','bristle',{sizeScale:1.9,spacing:.06,flow:.95,pressureSize:.4,bristles:26,dotScale:.06,flowJitter:.35}),
  B('watercolor','Watercolor','💧','soft',{sizeScale:2,spacing:.08,hardness:.45,flow:.22,pressureSize:.3,pressureFlow:.7,sizeJitter:.1,flowJitter:.3,strokeAlpha:.8}),
  B('dryBrush','Dry Brush','🌾','bristle',{sizeScale:1.7,spacing:.06,flow:.55,pressureFlow:.8,bristles:14,dotScale:.035,flowJitter:.6}),
  B('sumiInk','Sumi Ink','🈶','soft',{sizeScale:1.4,spacing:.05,hardness:.85,flow:.95,pressureSize:1,strokeAlpha:.92}),
  B('airbrush','Airbrush','💨','soft',{sizeScale:3,spacing:.05,hardness:0,flow:.1,pressureSize:.2,pressureFlow:1}),
  B('splatter','Splatter','💥','splatter',{sizeScale:3,spacing:1.2,flow:.95,scatter:.3,sizeJitter:.5}),
  B('sponge','Sponge','🧽','speckle',{sizeScale:2,spacing:.35,flow:.85,density:1,dotScale:.2,scatter:.25,sizeJitter:.25,flowJitter:.4}),
  B('dottedPen','Dotted Pen','⚫','hard',{sizeScale:.8,spacing:1.8}),
  B('hardEraser','Hard Eraser','🧼','hard',{spacing:.08,isEraser:true}),
  B('softEraser','Soft Eraser','🫧','soft',{sizeScale:1.2,spacing:.08,hardness:.2,flow:.6,isEraser:true}),
  B('pencilEraser','Grain Eraser','🩹','speckle',{spacing:.12,flow:.9,density:1.2,dotScale:.12,isEraser:true})
];
const BRUSH_BY_ID = Object.fromEntries(BRUSHES.map(b => [b.id, b]));
const specOf = id => BRUSH_BY_ID[id] || BRUSH_BY_ID.roundBrush;
const PAINT_BRUSHES = BRUSHES.filter(b => !b.isEraser), ERASERS = BRUSHES.filter(b => b.isEraser);

const Engine = (() => {
  const PI2 = Math.PI * 2;
  function seedOf(id) { let h = 2166136261 >>> 0; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h || 1; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rgb = c => `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;

  function diameter(s, spec, p) { const sens = clamp(s.sensitivity ?? 1, 0, 1) * spec.pressureSize, pp = clamp(p, .08, 1); return Math.max(.6, s.size * spec.sizeScale * ((1 - sens) + sens * pp)); }
  function flowAmount(s, spec, p) { const sens = clamp(s.sensitivity ?? 1, 0, 1) * spec.pressureFlow, pp = clamp(p, .05, 1); return spec.flow * ((1 - sens) + sens * pp); }

  function makeState(s, spec) {
    const r = rng(seedOf(String(s.id))), base = spec.isEraser ? { r: 0, g: 0, b: 0 } : s.color;
    const st = { r, rgb: rgb(base), color: `rgb(${rgb(base)})`, dir: 0, nextAt: 0, dist: 0, dabs: 0, bu: [], ba: [], br: [] };
    if (spec.style === 'bristle' && spec.bristles > 0) for (let i = 0; i < spec.bristles; i++) {
      st.bu.push(-1 + 2 * (i + .1 + r() * .8) / spec.bristles); st.ba.push(.55 + .45 * r()); st.br.push(.7 + .8 * r());
    }
    return st;
  }
  const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, PI2); ctx.fill(); };

  function placeDab(ctx, spec, st, cx, cy, dIn, flowIn) {
    let d = dIn, flow = flowIn, r = st.r;
    if (spec.sizeJitter > 0) d *= 1 + (r() * 2 - 1) * spec.sizeJitter;
    if (spec.flowJitter > 0) flow *= 1 - r() * spec.flowJitter;
    if (spec.scatter > 0) { cx += (r() * 2 - 1) * d * spec.scatter; cy += (r() * 2 - 1) * d * spec.scatter; }
    d = Math.max(.5, d); flow = clamp(flow, .01, 1);
    ctx.fillStyle = st.color;
    switch (spec.style) {
      case 'hard': ctx.globalAlpha = flow; dot(ctx, cx, cy, d / 2); break;
      case 'ellipse': { ctx.save(); ctx.globalAlpha = flow; ctx.translate(cx, cy); ctx.rotate(spec.angle * Math.PI / 180);
        ctx.beginPath(); ctx.ellipse(0, 0, d / 2, Math.max(.25, d * spec.roundness / 2), 0, 0, PI2); ctx.fill(); ctx.restore(); break; }
      case 'soft': { const h = clamp(spec.hardness, 0, .98), g = ctx.createRadialGradient(cx, cy, 0, cx, cy, d / 2);
        g.addColorStop(0, `rgba(${st.rgb},1)`); g.addColorStop(h, `rgba(${st.rgb},1)`); g.addColorStop(1, `rgba(${st.rgb},0)`);
        ctx.globalAlpha = flow; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, PI2); ctx.fill(); break; }
      case 'speckle': { const dr = Math.max(.4, d * spec.dotScale), ratio = d / dr, n = Math.min(140, Math.max(2, Math.floor(spec.density * ratio * ratio * .25)));
        for (let i = 0; i < n; i++) { const ang = r() * PI2, rr = (d / 2) * Math.sqrt(r()), rad = dr * (.5 + r() * .8); ctx.globalAlpha = flow * (.35 + .65 * r()); dot(ctx, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, rad); } break; }
      case 'bristle': { const perp = st.dir + Math.PI / 2, ox = Math.cos(perp), oy = Math.sin(perp);
        for (let i = 0; i < st.bu.length; i++) { const off = st.bu[i] * d / 2, rad = Math.max(.4, d * spec.dotScale * st.br[i]); ctx.globalAlpha = flow * st.ba[i]; dot(ctx, cx + ox * off, cy + oy * off, rad); } break; }
      case 'splatter': { ctx.globalAlpha = flow; dot(ctx, cx, cy, d * (.08 + .1 * r()));
        for (let i = 0; i < 8; i++) { const ang = r() * PI2, rr = d * .6 * r(), q = r(); ctx.globalAlpha = flow * (.6 + .4 * r()); dot(ctx, cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, Math.max(.4, d * (.012 + .06 * q * q))); } break; }
    }
  }
  function firstDab(ctx, s, spec, st, p) { const d = diameter(s, spec, p.pr); placeDab(ctx, spec, st, p.x, p.y, d, flowAmount(s, spec, p.pr)); st.nextAt = Math.max(.5, d * spec.spacing); st.dabs++; }
  function stampSegment(ctx, s, spec, st, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, seg = Math.hypot(dx, dy); if (seg < .0001) return;
    if (seg > .4) st.dir = Math.atan2(dy, dx);
    while (st.nextAt <= st.dist + seg) {
      if (st.dabs > 60000) break;
      const t = (st.nextAt - st.dist) / seg, pr = a.pr + (b.pr - a.pr) * t, d = diameter(s, spec, pr);
      placeDab(ctx, spec, st, a.x + dx * t, a.y + dy * t, d, flowAmount(s, spec, pr)); st.dabs++; st.nextAt += Math.max(.5, d * spec.spacing);
    }
    st.dist += seg;
  }
  /** Quadratic smoothing through midpoints. pts is the flat [x,y,p,...] array. */
  function smoothedPath(pts) {
    const n = Math.floor(pts.length / 3); if (!n) return [];
    const P = i => ({ x: pts[i * 3], y: pts[i * 3 + 1], pr: pts[i * 3 + 2] });
    if (n <= 2) return Array.from({ length: n }, (_, i) => P(i));
    const out = [P(0)]; let prev = P(0), prevP = prev.pr;
    for (let i = 1; i < n - 1; i++) {
      const c = P(i), nx = P(i + 1), ex = (c.x + nx.x) / 2, ey = (c.y + nx.y) / 2, ep = (c.pr + nx.pr) / 2;
      const len = Math.hypot(c.x - prev.x, c.y - prev.y) + Math.hypot(ex - c.x, ey - c.y), steps = Math.max(2, Math.min(14, Math.floor(len / 2)));
      for (let k = 1; k <= steps; k++) { const t = k / steps, mt = 1 - t; out.push({ x: mt * mt * prev.x + 2 * mt * t * c.x + t * t * ex, y: mt * mt * prev.y + 2 * mt * t * c.y + t * t * ey, pr: prevP + (ep - prevP) * t }); }
      prev = { x: ex, y: ey }; prevP = ep;
    }
    out.push(P(n - 1)); return out;
  }
  function stampPath(ctx, path, s, spec) {
    if (!path.length) return; const st = makeState(s, spec); firstDab(ctx, s, spec, st, path[0]);
    for (let i = 1; i < path.length; i++) stampSegment(ctx, s, spec, st, path[i - 1], path[i]);
    ctx.globalAlpha = 1;
  }
  function bounds(path, s, spec) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; path.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
    const maxD = s.size * spec.sizeScale * (1 + spec.sizeJitter), pad = maxD * ((spec.style === 'splatter' ? 1.8 : .75) + spec.scatter) + 4;
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  }
  const mkc = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };

  /** Draws a finished stroke (any kind) into ctx. images: Map id -> {bmp}. */
  function drawStroke(ctx, s, W, H, images) {
    const n = Math.floor(s.pts.length / 3); if (!n) return;
    const css = `rgb(${rgb(s.color)})`;
    if (s.fill === 3) {
      const im = images && images.get(String(s.img).toUpperCase()), bm = im && getBmp(im); if (!bm || n < 4) return;
      const p = i => [s.pts[i * 3], s.pts[i * 3 + 1]], a = p(0), b = p(1), d = p(3), w = bm.width, h = bm.height;
      ctx.save(); ctx.globalAlpha = s.opacity; ctx.imageSmoothingQuality = 'high';
      ctx.transform((b[0] - a[0]) / w, (b[1] - a[1]) / w, (d[0] - a[0]) / h, (d[1] - a[1]) / h, a[0], a[1]); ctx.drawImage(bm, 0, 0); ctx.restore(); return;
    }
    if (s.fill === 2) {
      ctx.save(); ctx.globalAlpha = s.opacity; ctx.fillStyle = css; ctx.beginPath();
      for (let i = 0; i + 3 < n; i += 4) { ctx.moveTo(s.pts[i * 3], s.pts[i * 3 + 1]); for (let k = 1; k < 4; k++) ctx.lineTo(s.pts[(i + k) * 3], s.pts[(i + k) * 3 + 1]); ctx.closePath(); }
      ctx.fill('nonzero'); ctx.restore(); return;
    }
    if (s.fill === 1 && n > 2) {
      ctx.save(); ctx.globalAlpha = s.opacity; ctx.fillStyle = css; ctx.beginPath(); ctx.moveTo(s.pts[0], s.pts[1]);
      for (let i = 1; i < n; i++) ctx.lineTo(s.pts[i * 3], s.pts[i * 3 + 1]); ctx.closePath(); ctx.fill('nonzero'); ctx.restore();
    }
    const spec = specOf(s.brush), path = smoothedPath(s.pts); if (!path.length) return;
    const groupAlpha = (spec.isEraser ? 1 : s.opacity) * spec.strokeAlpha;
    if (!spec.isEraser && !spec.multiply && groupAlpha > .999) { ctx.save(); stampPath(ctx, path, s, spec); ctx.restore(); return; }
    const b = bounds(path, s, spec), x0 = Math.max(0, Math.floor(b.x)), y0 = Math.max(0, Math.floor(b.y)), x1 = Math.min(W, Math.ceil(b.x + b.w)), y1 = Math.min(H, Math.ceil(b.y + b.h));
    if (x1 <= x0 || y1 <= y0) return;
    const tmp = mkc(x1 - x0, y1 - y0), t = tmp.getContext('2d'); t.translate(-x0, -y0); stampPath(t, path, s, spec);
    ctx.save(); ctx.globalAlpha = groupAlpha;
    ctx.globalCompositeOperation = spec.isEraser ? 'destination-out' : spec.multiply ? 'multiply' : 'source-over';
    ctx.drawImage(tmp, x0, y0); ctx.restore();
  }

  /** Incremental stamping while the pen is down (one per mirrored copy). */
  function Live(stroke, spec, W, H) {
    const cv = mkc(W, H), ctx = cv.getContext('2d'), st = makeState(stroke, spec); let last = null;
    return {
      cv, spec, stroke,
      add(x, y, pr) {
        const p = { x, y, pr };
        if (!last) firstDab(ctx, stroke, spec, st, p); else stampSegment(ctx, stroke, spec, st, last, p);
        last = p; ctx.globalAlpha = 1;
      }
    };
  }
  return { drawStroke, smoothedPath, Live, diameter, mkc };
})();
