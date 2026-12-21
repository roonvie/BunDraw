'use strict';
/* The 38 shapes (same list and geometry as the Mac app). */
const SHAPE_LIST = [
  ['rectangle','Rectangle'],['roundedRect','Rounded Rectangle'],['ellipse','Ellipse'],['semicircle','Semicircle'],['triangle','Triangle'],['rightTriangle','Right Triangle'],
  ['diamond','Diamond'],['parallelogram','Parallelogram'],['trapezoid','Trapezoid'],['pentagon','Pentagon'],['hexagon','Hexagon'],['octagon','Octagon'],
  ['line','Line'],['arrow','Arrow'],['rightArrow','Arrow Right'],['leftArrow','Arrow Left'],['upArrow','Arrow Up'],['downArrow','Arrow Down'],['doubleArrow','Double Arrow'],['spiral','Spiral'],['wave','Wave'],['zigzag','Zigzag'],
  ['star','Star'],['star4','4-Point Star'],['star6','6-Point Star'],['burst','Starburst'],['heart','Heart'],['teardrop','Teardrop'],['moon','Crescent Moon'],['cloud','Cloud'],
  ['speechBubble','Speech Bubble'],['bun','Bun'],['flower','Flower'],['gear','Gear'],['lightning','Lightning'],['plus','Plus'],['crossX','Cross'],['check','Check Mark']
];
const SHAPE_GROUPS = [
  ['Basic', ['rectangle','roundedRect','ellipse','semicircle','triangle','rightTriangle','diamond','parallelogram','trapezoid','pentagon','hexagon','octagon']],
  ['Lines and arrows', ['line','arrow','rightArrow','leftArrow','upArrow','downArrow','doubleArrow','spiral','wave','zigzag']],
  ['Stars and symbols', ['star','star4','star6','burst','heart','teardrop','moon','cloud','speechBubble','bun','flower','gear','lightning','plus','crossX','check']]
];
const SHAPE_NAME = Object.fromEntries(SHAPE_LIST);
const OPEN_SHAPES = new Set(['line','arrow','spiral','wave','zigzag']);

const Shapes = (() => {
  const PI = Math.PI;
  const poly = v => v.map(p => [p[0], p[1]]);
  const ring = (n, start, inner) => Array.from({ length: n }, (_, i) => {
    const t = start + i * 2 * PI / n, r = (inner != null && i % 2 === 1) ? inner * .5 : .5;
    return [.5 + r * Math.cos(t), .5 + r * Math.sin(t)];
  });
  const arc = (cx, cy, rx, ry, a0, a1, steps = 10) => Array.from({ length: steps + 1 }, (_, k) => { const t = a0 + (a1 - a0) * k / steps; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });
  const fit = pts => {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    pts.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    const w = Math.max(1e-9, x1 - x0), h = Math.max(1e-9, y1 - y0);
    return pts.map(p => [(p[0] - x0) / w, (p[1] - y0) / h]);
  };
  const RA = [[0,.3],[.55,.3],[.55,0],[1,.5],[.55,1],[.55,.7],[0,.7]];
  function unit(kind, w, h) {
    const U = (points, closed = true, curved = false) => ({ points, closed, curved });
    switch (kind) {
      case 'rectangle': return U(poly([[0,0],[1,0],[1,1],[0,1]]));
      case 'roundedRect': { const m = Math.min(w, h) * .2, rx = m / w, ry = m / h;
        return U([...arc(1 - rx, ry, rx, ry, -PI / 2, 0, 8), ...arc(1 - rx, 1 - ry, rx, ry, 0, PI / 2, 8), ...arc(rx, 1 - ry, rx, ry, PI / 2, PI, 8), ...arc(rx, ry, rx, ry, PI, 1.5 * PI, 8)]); }
      case 'ellipse': return U(arc(.5, .5, .5, .5, 0, 2 * PI, 96), true, true);
      case 'semicircle': return U(arc(.5, 1, .5, 1, PI, 2 * PI, 64));
      case 'triangle': return U(poly([[.5,0],[1,1],[0,1]]));
      case 'rightTriangle': return U(poly([[0,0],[0,1],[1,1]]));
      case 'diamond': return U(poly([[.5,0],[1,.5],[.5,1],[0,.5]]));
      case 'parallelogram': return U(poly([[.25,0],[1,0],[.75,1],[0,1]]));
      case 'trapezoid': return U(poly([[.2,0],[.8,0],[1,1],[0,1]]));
      case 'pentagon': return U(ring(5, -PI / 2));
      case 'hexagon': return U(ring(6, 0));
      case 'octagon': return U(ring(8, PI / 8));
      case 'star': return U(ring(10, -PI / 2, .42));
      case 'star4': return U(ring(8, -PI / 2, .38));
      case 'star6': return U(ring(12, -PI / 2, .55));
      case 'burst': return U(ring(32, -PI / 2, .8));
      case 'heart': { const n = 120, raw = Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 2 * PI;
          return [16 * Math.pow(Math.sin(t), 3), -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; });
        return U(fit(raw), false, true); }
      case 'teardrop': { const n = 120, raw = Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 2 * PI; return [Math.sin(t) * Math.pow(Math.sin(t / 2), 1.6), -Math.cos(t)]; });
        return U(fit(raw), false, true); }
      case 'moon': { const d = .42, rr = .82, ix = (d * d + 1 - rr * rr) / (2 * d), iy = Math.sqrt(Math.max(0, 1 - ix * ix)), a0 = Math.atan2(iy, ix), b0 = Math.atan2(iy, ix - d), raw = [];
        for (let k = 0; k <= 80; k++) { const t = a0 + (2 * PI - 2 * a0) * k / 80; raw.push([Math.cos(t), Math.sin(t)]); }
        for (let k = 0; k <= 60; k++) { const t = (2 * PI - b0) - (2 * PI - 2 * b0) * k / 60; raw.push([d + rr * Math.cos(t), rr * Math.sin(t)]); }
        return U(fit(raw), false, true); }
      case 'cloud': { const cs = [[.24,.66,.2],[.4,.42,.27],[.68,.42,.23],[.82,.66,.18],[.52,.72,.24]], edge = [];
        cs.forEach((c, i) => { for (let k = 0; k < 140; k++) { const t = k / 140 * 2 * PI, x = c[0] + c[2] * Math.cos(t), y = c[1] + c[2] * Math.sin(t);
          if (!cs.some((o, j) => j !== i && Math.hypot(x - o[0], y - o[1]) < o[2] - 1e-6)) edge.push([x, y]); } });
        edge.sort((a, b) => Math.atan2(a[1] - .6, a[0] - .5) - Math.atan2(b[1] - .6, b[0] - .5));
        return U(fit(edge), true, true); }
      case 'speechBubble': return U([...arc(.88, .12, .12, .12, -PI / 2, 0, 8), ...arc(.88, .66, .12, .12, 0, PI / 2, 8), [.52,.78], [.25,1], [.32,.78], ...arc(.12, .66, .12, .12, PI / 2, PI, 8), ...arc(.12, .12, .12, .12, PI, 1.5 * PI, 8)]);
      case 'bun': { const n = 120, raw = Array.from({ length: n }, (_, i) => { const t = i / n * 2 * PI, c = Math.cos(t), s = Math.sin(t), e = s < 0 ? 2 : 5;
          return [(c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 2 / e), (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 2 / e)]; });
        return U(fit(raw), true, true); }
      case 'flower': { const n = 180, raw = Array.from({ length: n }, (_, i) => { const t = i / n * 2 * PI, r = .62 + .38 * Math.cos(5 * t); return [r * Math.cos(t - PI / 2), r * Math.sin(t - PI / 2)]; });
        return U(fit(raw), true, true); }
      case 'gear': { const teeth = 8, pitch = 2 * PI / teeth, pts = [];
        for (let i = 0; i < teeth; i++) for (const [da, r] of [[.05,.36],[.2,.5],[.5,.5],[.65,.36]]) { const t = i * pitch + da * pitch; pts.push([.5 + r * Math.cos(t), .5 + r * Math.sin(t)]); }
        return U(pts); }
      case 'lightning': return U(poly([[.55,0],[.15,.55],[.45,.55],[.3,1],[.85,.4],[.55,.4],[.8,0]]));
      case 'plus': return U(poly([[.35,0],[.65,0],[.65,.35],[1,.35],[1,.65],[.65,.65],[.65,1],[.35,1],[.35,.65],[0,.65],[0,.35],[.35,.35]]));
      case 'crossX': return U(poly([[0,.14],[.14,0],[.5,.36],[.86,0],[1,.14],[.64,.5],[1,.86],[.86,1],[.5,.64],[.14,1],[0,.86],[.36,.5]]));
      case 'check': return U(poly([[0,.55],[.13,.42],[.38,.67],[.87,.12],[1,.25],[.38,.95]]));
      case 'rightArrow': return U(poly(RA));
      case 'leftArrow': return U(poly(RA.map(p => [1 - p[0], p[1]])));
      case 'upArrow': return U(poly(RA.map(p => [p[1], 1 - p[0]])));
      case 'downArrow': return U(poly(RA.map(p => [p[1], p[0]])));
      case 'doubleArrow': return U(poly([[0,.5],[.25,.1],[.25,.35],[.75,.35],[.75,.1],[1,.5],[.75,.9],[.75,.65],[.25,.65],[.25,.9]]));
      case 'spiral': { const n = 240, raw = Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 5 * PI, r = t / (5 * PI); return [r * Math.cos(t), r * Math.sin(t)]; });
        return U(fit(raw), false, true); }
      case 'wave': return U(Array.from({ length: 101 }, (_, i) => { const x = i / 100; return [x, .5 - .4 * Math.sin(4 * PI * x)]; }), false, true);
      case 'zigzag': return U(poly([[0,.8],[.17,.2],[.33,.8],[.5,.2],[.67,.8],[.83,.2],[1,.8]]), false, false);
    }
    return U([]);
  }
  function densify(v, closed) {
    if (v.length < 2) return v;
    const out = [], count = closed ? v.length : v.length - 1;
    for (let i = 0; i < count; i++) { const p = v[i], q = v[(i + 1) % v.length], steps = Math.max(1, Math.floor(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2));
      for (let s = 0; s < steps; s++) { const t = s / steps; out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
    out.push(closed ? v[0] : v[v.length - 1]); return out;
  }
  /** Outline points for a drag from a to b. */
  function outline(kind, a, b, constrain, fromCenter) {
    let end = b, dx = b[0] - a[0], dy = b[1] - a[1];
    if (kind === 'line' || kind === 'arrow') {
      if (constrain) { const ang = Math.round(Math.atan2(dy, dx) / (PI / 4)) * (PI / 4), len = Math.hypot(dx, dy); end = [a[0] + Math.cos(ang) * len, a[1] + Math.sin(ang) * len]; }
      const start = fromCenter ? [2 * a[0] - end[0], 2 * a[1] - end[1]] : a;
      if (kind === 'line') return densify([start, end], false);
      const ang = Math.atan2(end[1] - start[1], end[0] - start[0]), len = Math.hypot(end[0] - start[0], end[1] - start[1]), head = Math.min(Math.max(len * .25, 12), 80);
      const h1 = [end[0] - Math.cos(ang - .45) * head, end[1] - Math.sin(ang - .45) * head], h2 = [end[0] - Math.cos(ang + .45) * head, end[1] - Math.sin(ang + .45) * head];
      return densify([start, end, h1, end, h2], false);
    }
    if (constrain) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = dx < 0 ? -m : m; dy = dy < 0 ? -m : m; }
    const r = fromCenter ? { x: a[0] - Math.abs(dx), y: a[1] - Math.abs(dy), w: Math.abs(dx) * 2, h: Math.abs(dy) * 2 } : { x: Math.min(a[0], a[0] + dx), y: Math.min(a[1], a[1] + dy), w: Math.abs(dx), h: Math.abs(dy) };
    const u = unit(kind, Math.max(1, r.w), Math.max(1, r.h));
    let pts = u.points.map(p => [r.x + p[0] * r.w, r.y + p[1] * r.h]);
    if (u.curved) { if (u.closed && pts.length) pts.push(pts[0]); return pts; }
    return densify(pts, u.closed);
  }
  const previewCache = {};
  function preview(kind) { return previewCache[kind] || (previewCache[kind] = outline(kind, [0, 0], [100, 100], false, false)); }
  return { outline, preview };
})();
