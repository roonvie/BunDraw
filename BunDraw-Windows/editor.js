'use strict';
/* editor: canvas, tools, panels */
const PALETTE_HEX = [0x2B1810,0x4A2C17,0x6B3F1D,0x8B5A2B,0xB0773B,0xD9A066,0xF0C98D,0xF6E3C1,0xFFF8E7,0xFFC857,0xE5533D,0x8E2C2C,0x4C9A4A,0x2E5E4E,0x3F6EA8,0x7A4E9C,0x111111,0xFFFFFF];
const SECRET_HEX = [0xC68642,0xE0AC69,0x7B3F00,0xA0522D,0xDEB887,0x5C3317];
const hexRGBA = n => ({ r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 });
const PHI = (1 + Math.sqrt(5)) / 2;
const E = {
  tool: 'brush', prevTool: 'brush', brush: 'roundBrush', eraser: 'hardEraser', shape: 'rectangle', color: hexRGBA(0x2B1810), color2: hexRGBA(0xFFFFFF), size: 6, opacity: 100,
  zoom: 1, px: 0, py: 0, playing: false, space: false, live: null, sel: null, selPrev: null, tick: null, rect: null, lasso: null, shapePrev: null,
  palette: store.get('BunDrawPalette', null) || PALETTE_HEX.map(hexRGBA), saved: store.get('BunDrawSavedPalettes', []), myColors: store.get('BunDrawMyColors', []), secret: store.get('BunDrawSecret', false),
  o: Object.assign({ onion: true, past: 1, future: 1, onionOp: .3, stab: false, mirrorX: false, mirrorY: false, axisX: .5, axisY: .5, grid: false, gridMode: 0, gridSize: 64, gridV: 7, gridH: 4, guides: false, spiral: false, spiralFlip: 0, inside: false, fillShapes: false, brushesOpen: true, loopClip: false }, store.get('BunDrawOpts', {})),
  loop: true, textStyle: defaultTextStyle()
};
if (E.secret && !E.palette.some(c => sameColor(c, hexRGBA(SECRET_HEX[0])))) E.palette.push(...SECRET_HEX.map(hexRGBA));
const saveOpts = () => store.set('BunDrawOpts', E.o);
let view, vx, stageEl, framesEl, layersEl, lastSig = '';
const R = {}; // element refs

/* ---------------- build ---------------- */
function startEditor(p) {
  if (S) resetCaches(); S = p; H.undo.length = 0; H.redo.length = 0; E.sel = null; E.live = null; E.playing = false; lastSig = '';
  loadAudioFor(S); buildEditor(); resizeView(); fitView(); syncAll();
  if (!localStorage.getItem('BunDrawTourDone')) setTimeout(startTour, 300);
}
function toolBtn(id, icon, title) { const b = h('button', { 'data-tip': title, 'data-tool': id, onclick: () => setTool(id) }, icon); return b; }
function buildEditor() {
  const app = $('app'); app.innerHTML = '';
  R.name = h('input', { value: S.name, onchange: () => { S.name = R.name.value || 'Untitled'; autosaveSoon(); } });
  R.undoB = h('button', { title: 'Undo (Ctrl+Z)', onclick: undo }, '↶'); R.redoB = h('button', { title: 'Redo (Ctrl+Shift+Z)', onclick: redo }, '↷');
  const optB = h('button', { onclick: ev => optionsMenu(ev.currentTarget) }, 'Options ▾'), fileB = h('button', { class: 'gold', onclick: ev => fileMenu(ev.currentTarget) }, 'Save / Export ▾');
  const top = h('div', { class: 'top' }, h('button', { onclick: showHome, title: 'Back to the home screen (your drawing is kept)' }, '⌂ Home'), R.name, h('div', { class: 'spacer' }), R.undoB, R.redoB, optB, fileB);
  R.name.id = 'projName'; R.name.style.width = '190px';

  R.tools = h('div', { class: 'tools' }, toolBtn('brush', '🖌️', 'Brush (B)'), toolBtn('eraser', '🧼', 'Eraser (E)'), toolBtn('shape', '⬠', 'Shapes (U)'), toolBtn('bucket', '🪣', 'Paint bucket (G)'),
    toolBtn('select', '⬚', 'Select (V)'), toolBtn('lasso', '➰', 'Lasso (L)'), toolBtn('text', 'T', 'Text (T)'), toolBtn('picker', '💧', 'Color picker (P)'));
  R.blist = h('div', { class: 'blist' }); R.brushHead = h('div', { class: 'sh' });
  R.sizeR = h('input', { type: 'range', min: 1, max: 120, value: E.size, oninput: () => setSize(+R.sizeR.value) }); R.sizeN = numberField(E.size, 1, 500, setSize);
  R.opR = h('input', { type: 'range', min: 1, max: 100, value: E.opacity, oninput: () => setOpacity(+R.opR.value) }); R.opN = numberField(E.opacity, 1, 100, setOpacity);
  R.colorIn = h('input', { type: 'color', value: hexOf(E.color), oninput: () => { E.color = rgbaOf(R.colorIn.value); drawPalette(); }, onchange: () => { } });
  R.pal = h('div', { class: 'palette' }); R.my = h('div', { class: 'palette' });
  R.palMenuB = h('button', { class: 'ghost', onclick: ev => paletteMenu(ev.currentTarget) }, '🎨 Palettes');
  const left = h('div', { class: 'left' }, R.tools, R.brushHead, R.blist,
    h('div', { class: 'numrow' }, h('b', null, 'Size'), R.sizeN), R.sizeR, h('div', { class: 'numrow' }, h('b', null, 'Opacity %'), R.opN), R.opR,
    h('div', { class: 'sh' }, 'Color'), R.colorIn, h('div', { style: 'height:6px' }), R.pal, h('div', { class: 'row', style: 'margin-top:8px' }, R.palMenuB, h('button', { class: 'ghost', onclick: saveCurrentColor }, '+ Save color')),
    h('div', { class: 'sh' }, 'My colors'), R.my);

  view = h('canvas'); stageEl = h('div', { class: 'stage' }, view); vx = view.getContext('2d');
  R.layersBox = h('div'); layersEl = R.layersBox;
  const right = h('div', { class: 'right' }, h('div', { class: 'sh', style: 'margin-top:0' }, 'Layers', h('span', { class: 'row' }, h('button', { onclick: ev => layerMore(ev.currentTarget) }, '⋯'), h('button', { class: 'gold', onclick: addLayer }, '+ New'))), R.layersBox,
    h('div', { class: 'sh' }, 'Canvas'), h('button', { onclick: ev => canvasMenu(ev.currentTarget), style: 'width:100%' }, 'Paper and background…'));
  const mid = h('div', { class: 'mid' }, left, stageEl, right);

  R.playB = h('button', { class: 'gold', onclick: togglePlay, title: 'Space / Enter' }, '▶');
  R.fps = numberField(S.fps, 1, 60, v => { S.fps = v; if (E.playing) { stopPlayback(); startPlayback(); } autosaveSoon(); }, 54);
  R.loopB = h('input', { type: 'checkbox', checked: true, onchange: () => E.loop = R.loopB.checked });
  R.clipB = h('button', { class: 'ghost', title: 'Play only the traced video part', onclick: () => { E.o.loopClip = !E.o.loopClip; saveOpts(); updateClipBtn(); } }, 'Loop clip');
  R.info = h('span', { class: 'dim' });
  R.copyB = h('button', { class: 'ghost', title: 'Copy this frame to a new next frame', onclick: copyToNext }, '⧉ Copy to next');
  const play = h('div', { class: 'play' }, R.playB, h('span', null, 'FPS'), R.fps, h('label', { class: 'row' }, R.loopB, 'Loop'), R.clipB, R.copyB, R.info);
  framesEl = h('div', { id: 'frames' }); R.wave = h('canvas', { id: 'wave' });
  R.fscroll = h('div', { class: 'fscroll' }, framesEl, R.wave);
  const bottom = h('div', { class: 'bottom' }, play, R.fscroll);
  app.append(h('div', { class: 'screen' }, top, mid, bottom));
  view.onpointerdown = pDown; view.onpointermove = pMove; view.onpointerup = pUp; view.onpointercancel = pUp; view.oncontextmenu = ev => ev.preventDefault();
  view.onwheel = onWheel; R.wave.oncontextmenu = ev => { ev.preventDefault(); audioMenu(ev.clientX, ev.clientY); };
  new ResizeObserver(() => { if (S && view) resizeView(); }).observe(stageEl);
  drawBrushList(); drawPalette(); updateClipBtn(); updateToolButtons();
}
function setTool(t) { if (t === 'picker' && E.tool !== 'picker') E.prevTool = E.tool; E.tool = t; E.sel = E.tool === 'select' || E.tool === 'lasso' ? E.sel : null; updateToolButtons(); drawBrushList(); render(); if (t === 'shape') { const b = R.tools.querySelector('[data-tool=shape]'); popover(b, shapePicker()); } }
function updateToolButtons() { R.tools.querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.tool === E.tool)); view.style.cursor = E.tool === 'picker' ? 'copy' : E.tool === 'text' ? 'text' : 'crosshair'; }
function setSize(v) { E.size = clamp(Math.round(v), 1, 500); R.sizeN.value = E.size; R.sizeR.value = Math.min(120, E.size); }
function setOpacity(v) { E.opacity = clamp(Math.round(v), 1, 100); R.opN.value = E.opacity; R.opR.value = E.opacity; }
function drawBrushList() {
  const eras = E.tool === 'eraser', list = eras ? ERASERS : PAINT_BRUSHES, cur = eras ? E.eraser : E.brush;
  R.brushHead.innerHTML = ''; R.brushHead.append(h('span', null, eras ? 'Erasers' : 'Brushes'), h('button', { class: 'ghost', style: 'padding:2px 8px', onclick: () => { E.o.brushesOpen = !E.o.brushesOpen; saveOpts(); drawBrushList(); } }, E.o.brushesOpen ? 'Hide' : 'Show'));
  R.blist.innerHTML = ''; R.blist.classList.toggle('hidden', !E.o.brushesOpen || (E.tool !== 'brush' && E.tool !== 'eraser' && E.tool !== 'shape'));
  R.brushHead.classList.toggle('hidden', E.tool !== 'brush' && E.tool !== 'eraser' && E.tool !== 'shape');
  if (E.tool === 'shape') { R.brushHead.firstChild.textContent = 'Outline brush'; }
  const pool = E.tool === 'eraser' ? ERASERS : PAINT_BRUSHES, sel = E.tool === 'eraser' ? E.eraser : E.brush;
  pool.forEach(b => R.blist.append(h('button', { class: b.id === sel ? 'sel' : '', 'data-tip': b.name, onclick: () => { if (E.tool === 'eraser') E.eraser = b.id; else E.brush = b.id; drawBrushList(); } }, b.icon)));
}

/* ---------------- colors ---------------- */
function drawPalette() {
  R.colorIn.value = hexOf(E.color); R.pal.innerHTML = ''; R.my.innerHTML = '';
  E.palette.forEach((c, i) => R.pal.append(h('div', { class: 'sw' + (sameColor(c, E.color) ? ' sel' : ''), style: `background:${hexOf(c)}`, title: 'Click to use · right-click to change',
    onclick: () => { E.color = Object.assign({}, c); if (E.tool === 'eraser' || E.tool === 'picker') setTool('brush'); drawPalette(); },
    oncontextmenu: ev => { ev.preventDefault(); showMenu(ev.clientX, ev.clientY, [['Change this color…', () => editSwatch(i)], ['Put the current color here', () => { E.palette[i] = Object.assign({}, E.color); savePalette(); drawPalette(); }], 'sep', ['Reset palette', resetPalette]]); } })));
  E.myColors.forEach((c, i) => R.my.append(h('div', { class: 'sw' + (sameColor(c, E.color) ? ' sel' : ''), style: `background:${hexOf(c)}`, onclick: () => { E.color = Object.assign({}, c); drawPalette(); },
    oncontextmenu: ev => { ev.preventDefault(); showMenu(ev.clientX, ev.clientY, [['Remove', () => { E.myColors.splice(i, 1); store.set('BunDrawMyColors', E.myColors); drawPalette(); }]]); } })));
  if (!E.myColors.length) R.my.append(h('span', { class: 'dim', style: 'font-size:12px' }, 'Nothing saved yet'));
}
const savePalette = () => store.set('BunDrawPalette', E.palette);
function editSwatch(i) { const inp = h('input', { type: 'color', value: hexOf(E.palette[i]), style: 'position:fixed;left:-99px' }); document.body.append(inp); inp.oninput = () => { E.palette[i] = rgbaOf(inp.value); savePalette(); drawPalette(); }; inp.onchange = () => inp.remove(); inp.click(); }
function resetPalette() { E.palette = PALETTE_HEX.map(hexRGBA); if (E.secret) E.palette.push(...SECRET_HEX.map(hexRGBA)); savePalette(); drawPalette(); toast('Palette reset', { icon: '🎨' }); }
function saveCurrentColor() { if (!E.myColors.some(c => sameColor(c, E.color))) { E.myColors.push(Object.assign({}, E.color)); store.set('BunDrawMyColors', E.myColors); } drawPalette(); toast('Color saved', { icon: '🎨' }); }
function paletteMenu(btn) {
  const items = [['Save this palette…', () => { const name = prompt('Name for this palette', 'My palette'); if (name) { E.saved.push({ id: uid(), name, colors: E.palette.map(c => Object.assign({}, c)) }); store.set('BunDrawSavedPalettes', E.saved); toast('Palette saved', { icon: '🎨' }); } }]];
  if (E.saved.length) { items.push('sep'); E.saved.forEach(sp => items.push([`Use “${sp.name}”`, () => { E.palette = sp.colors.map(c => Object.assign({}, c)); savePalette(); drawPalette(); }])); items.push('sep'); E.saved.forEach(sp => items.push([`Delete “${sp.name}”`, () => { E.saved = E.saved.filter(x => x.id !== sp.id); store.set('BunDrawSavedPalettes', E.saved); }])); }
  items.push('sep', ['Reset to the original colors', resetPalette]); menuBelow(btn, items);
}
let typed = '';
function secretWatch(k) { typed = (typed + k).slice(-9); if (typed === 'sourdough' && !E.secret) { E.secret = true; store.set('BunDrawSecret', true); E.palette.push(...SECRET_HEX.map(hexRGBA)); savePalette(); drawPalette(); toast('Secret crust colors unlocked', { icon: '🍞' }); } }

/* ---------------- view ---------------- */
function resizeView() { const r = stageEl.getBoundingClientRect(), d = devicePixelRatio || 1; view.width = Math.max(10, r.width * d); view.height = Math.max(10, r.height * d); view.style.width = r.width + 'px'; render(); }
function fitView() { const r = stageEl.getBoundingClientRect(); E.zoom = Math.min((r.width - 60) / S.w, (r.height - 60) / S.h); E.px = (r.width - S.w * E.zoom) / 2; E.py = (r.height - S.h * E.zoom) / 2; render(); }
function zoom100() { const r = stageEl.getBoundingClientRect(); E.zoom = 1; E.px = (r.width - S.w) / 2; E.py = (r.height - S.h) / 2; render(); }
const toModel = ev => { const r = view.getBoundingClientRect(); return [(ev.clientX - r.left - E.px) / E.zoom, (ev.clientY - r.top - E.py) / E.zoom]; };
const toView = (x, y) => [x * E.zoom + E.px, y * E.zoom + E.py];
function onWheel(ev) { ev.preventDefault(); const r = view.getBoundingClientRect(), cx = ev.clientX - r.left, cy = ev.clientY - r.top, nz = clamp(E.zoom * Math.exp(-ev.deltaY * .0015), .05, 20); E.px = cx - (cx - E.px) * nz / E.zoom; E.py = cy - (cy - E.py) * nz / E.zoom; E.zoom = nz; render(); }

const tintCache = new Map();
function tinted(f, col) { const key = f.id + col, hit = tintCache.get(key), sig = f.rev + sigOf(f); if (hit && hit.sig === sig) return hit.cv; const src = frameCanvas(f, false), c = hit ? hit.cv : mk(S.w, S.h), x = c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, S.w, S.h); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, S.w, S.h); tintCache.set(key, { sig, cv: c }); if (tintCache.size > 12) tintCache.delete(tintCache.keys().next().value); return c; }
let compCv = null;
function render() {
  if (!S || !vx) return; const d = devicePixelRatio || 1;
  vx.setTransform(1, 0, 0, 1, 0, 0); vx.clearRect(0, 0, view.width, view.height);
  vx.setTransform(E.zoom * d, 0, 0, E.zoom * d, E.px * d, E.py * d); vx.imageSmoothingEnabled = E.zoom < 1; vx.imageSmoothingQuality = 'high';
  const f = curFrame();
  vx.save(); vx.shadowColor = 'rgba(0,0,0,.35)'; vx.shadowBlur = 16 * d; vx.fillStyle = '#fff'; vx.fillRect(0, 0, S.w, S.h); vx.restore();
  if (E.playing) { vx.drawImage(frameCanvas(f), 0, 0); return; }
  drawPaper(vx);
  if (E.o.onion) {
    for (let k = E.o.past; k >= 1; k--) if (S.cur - k >= 0) { vx.globalAlpha = E.o.onionOp * (1 - (k - 1) * .3); vx.drawImage(tinted(S.frames[S.cur - k], '#e5533d'), 0, 0); }
    for (let k = 1; k <= E.o.future; k++) if (S.cur + k < S.frames.length) { vx.globalAlpha = E.o.onionOp * (1 - (k - 1) * .3) * .8; vx.drawImage(tinted(S.frames[S.cur + k], '#4c9a4a'), 0, 0); }
    vx.globalAlpha = 1;
  }
  const al = curLayer();
  f.layers.forEach(l => {
    if (!l.visible) return; let src = layerCanvas(l);
    if (l === al && (E.live || E.selPrev)) {
      if (!compCv || compCv.width !== S.w || compCv.height !== S.h) compCv = mk(S.w, S.h);
      const c = compCv.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, S.w, S.h);
      c.drawImage(E.selPrev ? E.selPrev.cv : src, 0, 0);
      if (E.live) E.live.forEach(it => { c.save(); c.globalAlpha = it.alpha; c.globalCompositeOperation = it.spec.isEraser ? 'destination-out' : it.spec.multiply ? 'multiply' : 'source-over'; c.drawImage(it.cv, 0, 0); c.restore(); });
      src = compCv;
    }
    vx.globalAlpha = l.opacity ?? 1; vx.drawImage(src, 0, 0); vx.globalAlpha = 1;
  });
  drawOverlays(d);
}
function drawOverlays(d) {
  const o = E.o, W = S.w, Hh = S.h, lw = 1 / E.zoom;
  vx.save(); vx.lineWidth = lw; vx.strokeStyle = 'rgba(0,0,0,.4)'; vx.strokeRect(0, 0, W, Hh);
  vx.strokeStyle = 'rgba(70,70,70,.35)';
  if (o.grid) { vx.beginPath();
    if (o.gridMode === 0) { const g = Math.max(4, o.gridSize); for (let x = g; x < W; x += g) { vx.moveTo(x, 0); vx.lineTo(x, Hh); } for (let y = g; y < Hh; y += g) { vx.moveTo(0, y); vx.lineTo(W, y); } }
    else { for (let i = 1; i <= o.gridV; i++) { const x = W * i / (o.gridV + 1); vx.moveTo(x, 0); vx.lineTo(x, Hh); } for (let i = 1; i <= o.gridH; i++) { const y = Hh * i / (o.gridH + 1); vx.moveTo(0, y); vx.lineTo(W, y); } }
    vx.stroke(); }
  if (o.guides) { vx.strokeStyle = 'rgba(30,120,220,.55)'; vx.beginPath(); vx.moveTo(W / 2, 0); vx.lineTo(W / 2, Hh); vx.moveTo(0, Hh / 2); vx.lineTo(W, Hh / 2); vx.stroke(); vx.setLineDash([6 * lw, 6 * lw]); vx.beginPath();
    for (const t of [1 / 3, 2 / 3]) { vx.moveTo(W * t, 0); vx.lineTo(W * t, Hh); vx.moveTo(0, Hh * t); vx.lineTo(W, Hh * t); } vx.stroke(); vx.setLineDash([]); }
  if (o.spiral) spiralPath(vx);
  if (o.mirrorX || o.mirrorY) { vx.strokeStyle = '#ff8a3d'; vx.lineWidth = 1.5 * lw; vx.setLineDash([8 * lw, 5 * lw]); vx.beginPath(); if (o.mirrorX) { vx.moveTo(o.axisX * W, 0); vx.lineTo(o.axisX * W, Hh); } if (o.mirrorY) { vx.moveTo(0, o.axisY * Hh); vx.lineTo(W, o.axisY * Hh); } vx.stroke(); vx.setLineDash([]); }
  vx.restore();
  vx.save(); vx.setTransform(d, 0, 0, d, 0, 0);
  if (o.mirrorX || o.mirrorY) axisHandles().forEach(a => { vx.fillStyle = '#ff8a3d'; vx.beginPath(); vx.arc(a.x, a.y, 11, 0, 7); vx.fill(); vx.fillStyle = '#fff'; vx.font = 'bold 13px sans-serif'; vx.textAlign = 'center'; vx.textBaseline = 'middle'; vx.fillText(a.which === 'x' ? '↔' : '↕', a.x, a.y + 1); });
  const sel = selList();
  if (sel.length && !E.playing) { const b = selBox(sel); if (b) { const [x0, y0] = toView(b.x, b.y), [x1, y1] = toView(b.x + b.w, b.y + b.h); vx.strokeStyle = '#2a8cff'; vx.lineWidth = 1.5; vx.setLineDash([6, 4]); vx.strokeRect(x0, y0, x1 - x0, y1 - y0); vx.setLineDash([]); vx.fillStyle = '#fff';
    handlePts(b).forEach(p => { vx.beginPath(); vx.rect(p.x - 5, p.y - 5, 10, 10); vx.fill(); vx.stroke(); }); const r = rotHandle(b); vx.beginPath(); vx.arc(r.x, r.y, 6, 0, 7); vx.fill(); vx.stroke(); } }
  if (E.rect) { const a = toView(E.rect.x0, E.rect.y0), b = toView(E.rect.x1, E.rect.y1); vx.strokeStyle = '#2a8cff'; vx.fillStyle = 'rgba(42,140,255,.12)'; vx.lineWidth = 1.5; vx.setLineDash([5, 4]); vx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); vx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
  if (E.lasso && E.lasso.length > 1) { vx.strokeStyle = '#2a8cff'; vx.fillStyle = 'rgba(42,140,255,.1)'; vx.lineWidth = 1.5; vx.setLineDash([5, 4]); vx.beginPath(); E.lasso.forEach((p, i) => { const v = toView(p[0], p[1]); i ? vx.lineTo(v[0], v[1]) : vx.moveTo(v[0], v[1]); }); vx.closePath(); vx.fill(); vx.stroke(); }
  vx.restore();
}
function spiralPath(c) {
  const W = S.w, Hh = S.h, land = W >= Hh; let rw, rh; const fl = E.o.spiralFlip;
  if (land) { if (W / Hh >= PHI) { rh = Hh; rw = PHI * Hh; } else { rw = W; rh = W / PHI; } } else { if (Hh / W >= PHI) { rw = W; rh = PHI * W; } else { rh = Hh; rw = Hh / PHI; } }
  const ox = (W - rw) / 2, oy = (Hh - rh) / 2, k = land ? rh : rw;
  const map = (ux, uy) => { let x = land ? ux : uy, y = land ? uy : ux; x = ox + x * k; y = oy + y * k; if (fl & 1) x = ox + rw - (x - ox); if (fl & 2) y = oy + rh - (y - oy); return [x, y]; };
  c.save(); c.strokeStyle = 'rgba(230,140,20,.9)'; c.lineWidth = 2 / E.zoom; c.beginPath(); let pos = [0, 0], dir = [0, 1], r = 1, first = true;
  for (let q = 0; q < 12; q++) { const nrm = [dir[1], -dir[0]], cc = [pos[0] + r * nrm[0], pos[1] + r * nrm[1]];
    for (let s = 0; s <= 16; s++) { const t = s / 16 * Math.PI / 2, p = [cc[0] + r * (-nrm[0] * Math.cos(t) + dir[0] * Math.sin(t)), cc[1] + r * (-nrm[1] * Math.cos(t) + dir[1] * Math.sin(t))], m = map(p[0], p[1]); first ? c.moveTo(m[0], m[1]) : c.lineTo(m[0], m[1]); first = false; }
    pos = [cc[0] + r * dir[0], cc[1] + r * dir[1]]; dir = nrm; r /= PHI; }
  c.stroke(); c.strokeStyle = 'rgba(230,140,20,.35)'; c.lineWidth = 1 / E.zoom; const a = map(0, 0), b = map(land ? PHI : 1, land ? 1 : PHI); c.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); c.restore();
}
function axisHandles() { const o = E.o, out = []; if (o.mirrorX) { const p = toView(o.axisX * S.w, 0); out.push({ which: 'x', x: p[0], y: p[1] + 18 }); } if (o.mirrorY) { const p = toView(0, o.axisY * S.h); out.push({ which: 'y', x: p[0] + 18, y: p[1] }); } return out; }

/* ---------------- selection ---------------- */
const selList = () => { if (!E.sel || !S) return []; const l = curFrame().layers.find(x => x.id === E.sel.layerId); if (!l) return []; return l.strokes.filter(s => E.sel.ids.has(s.id)); };
function selBox(list) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; list.forEach(s => { const b = strokeBBox(s); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }); return x1 < x0 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
function handlePts(b) { const xs = [b.x, b.x + b.w / 2, b.x + b.w], ys = [b.y, b.y + b.h / 2, b.y + b.h], out = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (i !== 1 || j !== 1) { const p = toView(xs[i], ys[j]); out.push({ i, j, x: p[0], y: p[1] }); } return out; }
function rotHandle(b) { const p = toView(b.x + b.w / 2, b.y); return { x: p[0], y: p[1] - 28 }; }
function setSel(strokes) { E.sel = strokes.length ? { layerId: curLayer().id, ids: new Set(strokes.map(s => s.id)) } : null; render(); }
function pickRect(r) {
  const l = curLayer(), f = curFrame();
  if (!E.o.inside) { setSel(l.strokes.filter(s => strokeTouchesRect(s, r))); return; }
  cutAndPick([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]], r);
}
function pickPoly(poly) {
  const l = curLayer(); if (poly.length < 3) return;
  if (!E.o.inside) { setSel(l.strokes.filter(s => strokeTouchesPoly(s, poly))); return; }
  cutAndPick(poly, null);
}
function cutAndPick(poly, rect) {
  const l = curLayer(), f = curFrame(), out = [], picked = []; let changed = false;
  l.strokes.forEach(s => {
    const b = strokeBBox(s), px = poly.map(p => p[0]), py = poly.map(p => p[1]), bx0 = Math.min(...px), bx1 = Math.max(...px), by0 = Math.min(...py), by1 = Math.max(...py);
    if (b.x > bx1 || b.x + b.w < bx0 || b.y > by1 || b.y + b.h < by0) { out.push(s); return; }
    if (s.fill === 3 || s.fill === 1 || (s.fill === 2 && !rect)) { if (strokeTouchesPoly(s, poly)) picked.push(s); out.push(s); return; }
    const sp = s.fill === 2 ? splitRegion(s, rect) : splitStroke(s, poly);
    if (!sp.inside.length) { out.push(s); return; }
    changed = true; out.push(...sp.outside, ...sp.inside); picked.push(...sp.inside);
  });
  if (!picked.length) { setSel([]); return; }
  if (changed) setStrokes(f, l, out);
  setSel(picked);
}
function beginTransform() { const l = curLayer(), ids = E.sel.ids, base = l.strokes.filter(s => !ids.has(s.id)), orig = l.strokes.filter(s => ids.has(s.id)); const cv = mk(S.w, S.h); const x = cv.getContext('2d'); base.forEach(s => Engine.drawStroke(x, s, S.w, S.h, S.images)); return { l, base, orig, cv, box: selBox(orig) }; }
function previewTransform(t, m) { const c = t.cv, x = compPrev(t); x.drawImage(t.cv, 0, 0); }
function applyTransformPreview(t, m) { const pv = t.pv || (t.pv = mk(S.w, S.h)), x = pv.getContext('2d'); x.clearRect(0, 0, S.w, S.h); x.drawImage(t.cv, 0, 0); t.cur = t.orig.map(s => transformStroke(s, m)); t.cur.forEach(s => Engine.drawStroke(x, s, S.w, S.h, S.images)); E.selPrev = { cv: pv }; E.sel.ids = new Set(t.cur.map(s => s.id)); render(); }
function commitTransform(t) { E.selPrev = null; if (!t.cur) { render(); return; } const f = curFrame(), l = t.l, list = t.base.concat(t.cur), old = l.strokes; act(() => { l.strokes = list; touch(f, l); }, () => { l.strokes = old; touch(f, l); }); E.sel = { layerId: l.id, ids: new Set(t.cur.map(s => s.id)) }; }
function deleteSelection() { const sel = selList(); if (!sel.length) return false; const f = curFrame(), l = curLayer(), ids = E.sel.ids; setStrokes(f, l, l.strokes.filter(s => !ids.has(s.id))); E.sel = null; undoToast('Deleted'); return true; }

/* ---------------- mirror ---------------- */
function mirrorCopies() { const o = E.o, c = [{ fx: 1, fy: 1 }]; if (o.mirrorX) c.push({ fx: -1, fy: 1 }); if (o.mirrorY) c.push({ fx: 1, fy: -1 }); if (o.mirrorX && o.mirrorY) c.push({ fx: -1, fy: -1 }); return c; }
const mirrorPt = (x, y, c) => [c.fx < 0 ? 2 * E.o.axisX * S.w - x : x, c.fy < 0 ? 2 * E.o.axisY * S.h - y : y];

/* ---------------- pointer handling ---------------- */
let drag = null;
function pressureOf(ev) { return ev.pointerType === 'pen' ? clamp(ev.pressure || .5, .05, 1) : 1; }
function pDown(ev) {
  if (!S || E.playing) return; view.setPointerCapture(ev.pointerId); const m = toModel(ev);
  if (ev.button === 1 || E.space) { drag = { kind: 'pan', x: ev.clientX, y: ev.clientY, px: E.px, py: E.py }; return; }
  if (ev.button !== 0) return;
  const r = view.getBoundingClientRect(), vxp = ev.clientX - r.left, vyp = ev.clientY - r.top;
  for (const a of axisHandles()) if (Math.hypot(a.x - vxp, a.y - vyp) < 15) { drag = { kind: 'axis', which: a.which }; return; }
  const f = curFrame(), l = curLayer(), t = E.tool;
  if (t === 'picker') { pickColorAt(m); return; }
  if (t === 'text') { textSheet(m); return; }
  if (l.locked) { toast('This layer is locked', { icon: '🔒' }); return; }
  if (!l.visible && t !== 'select') { toast('This layer is hidden', { icon: '!' }); return; }
  if (t === 'bucket') { const s = bucketFill(f, m[0], m[1], E.color, E.opacity / 100); if (s) addStrokesInc(f, l, [s]); return; }
  if (t === 'brush' || t === 'eraser') {
    const bid = t === 'eraser' ? E.eraser : E.brush, spec = specOf(bid), copies = mirrorCopies(), pr = pressureOf(ev);
    const items = copies.map(c => { const stroke = makeStroke({ pts: [], color: E.color, size: E.size, opacity: E.opacity / 100, brush: bid, sensitivity: 1 }); return { c, stroke, live: Engine.Live(stroke, spec, S.w, S.h) }; });
    drag = { kind: 'stroke', items, spec, sm: m.slice() };
    items.forEach(it => { const q = mirrorPt(m[0], m[1], it.c); it.stroke.pts.push(q[0], q[1], pr); it.live.add(q[0], q[1], pr); });
    E.live = items.map(it => ({ cv: it.live.cv, spec, alpha: spec.isEraser ? 1 : E.opacity / 100 * spec.strokeAlpha })); render(); return;
  }
  if (t === 'shape') { drag = { kind: 'shape', a: m }; return; }
  if (t === 'select' || t === 'lasso') {
    if (t === 'select' && E.sel && selList().length) {
      const sel = selList(), b = selBox(sel), rh = rotHandle(b);
      if (Math.hypot(rh.x - vxp, rh.y - vyp) < 10) { drag = { kind: 'rotate', t: beginTransform(), start: m, c: [b.x + b.w / 2, b.y + b.h / 2] }; return; }
      for (const hp of handlePts(b)) if (Math.abs(hp.x - vxp) < 8 && Math.abs(hp.y - vyp) < 8) { drag = { kind: 'scale', t: beginTransform(), h: hp, start: m }; return; }
      if (m[0] >= b.x && m[0] <= b.x + b.w && m[1] >= b.y && m[1] <= b.y + b.h) { drag = { kind: 'move', t: beginTransform(), start: m }; return; }
    }
    E.sel = null;
    if (t === 'lasso') { drag = { kind: 'lasso' }; E.lasso = [m]; } else { drag = { kind: 'marquee', a: m, v: [vxp, vyp] }; E.rect = { x0: m[0], y0: m[1], x1: m[0], y1: m[1] }; }
    render();
  }
}
function pMove(ev) {
  if (!drag) return; const m = toModel(ev);
  switch (drag.kind) {
    case 'pan': E.px = drag.px + ev.clientX - drag.x; E.py = drag.py + ev.clientY - drag.y; render(); break;
    case 'axis': { if (drag.which === 'x') E.o.axisX = clamp(m[0] / S.w, .02, .98); else E.o.axisY = clamp(m[1] / S.h, .02, .98); render(); break; }
    case 'stroke': {
      const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
      for (const e2 of (evs.length ? evs : [ev])) {
        const p = toModel(e2), pr = pressureOf(e2); let q = p;
        if (E.o.stab) { drag.sm[0] += (p[0] - drag.sm[0]) * .25; drag.sm[1] += (p[1] - drag.sm[1]) * .25; q = drag.sm; }
        drag.items.forEach(it => { const w = mirrorPt(q[0], q[1], it.c); it.stroke.pts.push(w[0], w[1], pr); it.live.add(w[0], w[1], pr); });
      }
      render(); break; }
    case 'shape': {
      const copies = mirrorCopies(), bid = E.brush, spec = specOf(bid), closed = !OPEN_SHAPES.has(E.shape), pts0 = Shapes.outline(E.shape, drag.a, m, ev.shiftKey, ev.altKey);
      E.live = copies.map(c => { const flat = []; pts0.forEach(p => { const q = mirrorPt(p[0], p[1], c); flat.push(q[0], q[1], 1); });
        const st = makeStroke({ pts: flat, color: E.color, size: E.size, opacity: E.opacity / 100, brush: bid, sensitivity: 0, fill: E.o.fillShapes && closed ? 1 : 0 }), cv = mk(S.w, S.h); Engine.drawStroke(cv.getContext('2d'), st, S.w, S.h, S.images); return { cv, spec: { isEraser: false, multiply: false }, alpha: 1, stroke: st }; });
      render(); break; }
    case 'marquee': E.rect.x1 = m[0]; E.rect.y1 = m[1]; render(); break;
    case 'lasso': E.lasso.push(m); render(); break;
    case 'move': applyTransformPreview(drag.t, [1, 0, 0, 1, m[0] - drag.start[0], m[1] - drag.start[1]]); break;
    case 'rotate': { const a = Math.atan2(m[1] - drag.c[1], m[0] - drag.c[0]) - Math.atan2(drag.start[1] - drag.c[1], drag.start[0] - drag.c[0]), cs = Math.cos(a), sn = Math.sin(a), [cx, cy] = drag.c; applyTransformPreview(drag.t, [cs, sn, -sn, cs, cx - cs * cx + sn * cy, cy - sn * cx - cs * cy]); break; }
    case 'scale': { const b = drag.t.box, hp = drag.h, ax = hp.i === 0 ? b.x + b.w : hp.i === 2 ? b.x : b.x + b.w / 2, ay = hp.j === 0 ? b.y + b.h : hp.j === 2 ? b.y : b.y + b.h / 2;
      const sx0 = drag.start[0] - ax, sy0 = drag.start[1] - ay; let sx = hp.i === 1 ? 1 : (Math.abs(sx0) < 1 ? 1 : (m[0] - ax) / sx0), sy = hp.j === 1 ? 1 : (Math.abs(sy0) < 1 ? 1 : (m[1] - ay) / sy0);
      if (hp.i !== 1 && hp.j !== 1) { const u = Math.max(Math.abs(sx), Math.abs(sy)); sx = Math.sign(sx || 1) * u; sy = Math.sign(sy || 1) * u; }
      applyTransformPreview(drag.t, [sx, 0, 0, sy, ax - ax * sx, ay - ay * sy]); break; }
  }
}
function pUp(ev) {
  if (!drag) return; const d = drag; drag = null; const f = curFrame(), l = curLayer(), m = toModel(ev);
  switch (d.kind) {
    case 'axis': break;
    case 'stroke': {
      E.live = null; const strokes = d.items.map(it => it.stroke); strokes.forEach(s => { if (s.pts.length === 3) s.pts.push(s.pts[0], s.pts[1], s.pts[2]); });
      addStrokesInc(f, l, strokes); break; }
    case 'shape': { const live = E.live; E.live = null; if (live) addStrokesInc(f, l, live.map(x => x.stroke)); else render(); break; }
    case 'marquee': { const r = E.rect; E.rect = null; const x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1), w = Math.abs(r.x1 - r.x0), hh = Math.abs(r.y1 - r.y0);
      if (w * E.zoom < 4 && hh * E.zoom < 4) { for (let i = l.strokes.length - 1; i >= 0; i--) if (strokeHit(l.strokes[i], m[0], m[1], 3 / E.zoom)) { setSel([l.strokes[i]]); return; } setSel([]); } else pickRect({ x, y, w, h: hh }); break; }
    case 'lasso': { const poly = E.lasso; E.lasso = null; pickPoly(poly); render(); break; }
    case 'move': case 'rotate': case 'scale': commitTransform(d.t); break;
  }
  render();
}
function addStrokesInc(f, l, arr) { // like addStrokes, but paints onto the layer cache instead of redrawing it
  const old = l.strokes, list = old.concat(arr);
  act(() => { const c = layerCache.get(l.id), ok = c && c.rev === l.rev; l.strokes = list; f.rev++; l.rev++; if (ok) { const x = c.cv.getContext('2d'); arr.forEach(s => Engine.drawStroke(x, s, S.w, S.h, S.images)); c.rev = l.rev; } else layerCache.delete(l.id); },
    () => { l.strokes = old; f.rev++; l.rev++; layerCache.delete(l.id); });
}
function pickColorAt(m) { const cv = frameCanvas(curFrame()), x = clamp(m[0] | 0, 0, S.w - 1), y = clamp(m[1] | 0, 0, S.h - 1), d = cv.getContext('2d').getImageData(x, y, 1, 1).data; E.color = { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: 1 }; drawPalette(); setTool(E.prevTool === 'picker' ? 'brush' : E.prevTool); }

/* ---------------- shapes popover ---------------- */
function shapeIcon(kind, col) {
  const cv = mk(44, 44), x = cv.getContext('2d'), pts = Shapes.preview(kind); x.strokeStyle = col; x.lineWidth = 2.2; x.lineJoin = x.lineCap = 'round'; x.beginPath();
  pts.forEach((p, i) => { const X = 4 + p[0] * .36, Y = 4 + p[1] * .36; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.stroke(); cv.style.width = '24px'; cv.style.height = '24px'; return cv;
}
function shapePicker() {
  const name = h('b', null, SHAPE_NAME[E.shape]), box = h('div', { class: 'shapegrid' });
  SHAPE_GROUPS.forEach(([title, ids]) => { box.append(h('div', { class: 'sh', style: 'margin-top:0' }, title), h('div', { class: 'g' }, ids.map(id => { const sel = id === E.shape, b = h('button', { class: 't' + (sel ? ' sel' : ''), title: SHAPE_NAME[id], onclick: () => { E.shape = id; closeMenu(); updateToolButtons(); }, onmouseenter: () => name.textContent = SHAPE_NAME[id], onmouseleave: () => name.textContent = SHAPE_NAME[E.shape] }, shapeIcon(id, sel ? '#33200f' : getComputedStyle(document.documentElement).getPropertyValue('--text'))); return b; }))); });
  const fill = h('input', { type: 'checkbox', onchange: () => { E.o.fillShapes = fill.checked; saveOpts(); } }); fill.checked = E.o.fillShapes;
  box.append(h('div', { class: 'row', style: 'justify-content:space-between' }, name, h('label', { class: 'row' }, 'Fill', fill)), h('p', { class: 'dim', style: 'font-size:11px;margin:8px 0 0' }, 'Drag on the canvas. Shift keeps it even, Alt draws from the center.'));
  return box;
}

/* ---------------- menus ---------------- */
function optionsMenu(btn) {
  const o = E.o, tg = (key, label, extra) => [label, () => { o[key] = !o[key]; saveOpts(); if (extra) extra(); render(); }, { check: () => o[key], keep: true }];
  menuBelow(btn, [
    tg('onion', 'Light table (onion skin)'), ['Light table settings…', lightTableDlg], 'sep',
    tg('stab', 'Stabilizer (smooth lines)'), tg('mirrorX', 'Mirror left ↔ right'), tg('mirrorY', 'Mirror up ↕ down'), ['Center the mirror lines', () => { o.axisX = .5; o.axisY = .5; render(); }], 'sep',
    tg('grid', 'Grid'), tg('guides', 'Center and thirds guides'), tg('spiral', 'Golden ratio spiral'), ['Flip spiral ↔', () => { o.spiralFlip ^= 1; render(); }], ['Flip spiral ↕', () => { o.spiralFlip ^= 2; render(); }], ['Grid and guide settings…', gridDlg], 'sep',
    tg('inside', 'Select only inside the box or loop'), tg('fillShapes', 'Fill shapes')]);
}
function lightTableDlg() {
  const o = E.o; modal('Light table', h('div', null, toggleRow('Show onion skin', () => o.onion, v => { o.onion = v; render(); }),
    h('label', { class: 'f' }, h('span', null, 'Frames before'), numberField(o.past, 0, 5, v => { o.past = v; render(); })), h('label', { class: 'f' }, h('span', null, 'Frames after'), numberField(o.future, 0, 5, v => { o.future = v; render(); })),
    h('label', { class: 'f' }, h('span', null, 'Strength %'), numberField(Math.round(o.onionOp * 100), 5, 80, v => { o.onionOp = v / 100; render(); }))), [['Done', () => saveOpts(), 'gold']]);
}
function gridDlg() {
  const o = E.o, body = h('div'), draw = () => { body.innerHTML = ''; body.append(toggleRow('Show the grid', () => o.grid, v => { o.grid = v; render(); }),
    h('div', { class: 'seg' }, [['Square cells', 0], ['Number of lines', 1]].map(([t, v]) => h('button', { class: o.gridMode === v ? 'on' : '', onclick: () => { o.gridMode = v; draw(); render(); } }, t))),
    o.gridMode === 0 ? h('label', { class: 'f' }, h('span', null, 'Cell size (px)'), numberField(o.gridSize, 8, 512, v => { o.gridSize = v; render(); })) : [h('label', { class: 'f' }, h('span', null, 'Vertical lines'), numberField(o.gridV, 0, 100, v => { o.gridV = v; render(); })), h('label', { class: 'f' }, h('span', null, 'Horizontal lines'), numberField(o.gridH, 0, 100, v => { o.gridH = v; render(); }))],
    toggleRow('Center and thirds guides', () => o.guides, v => { o.guides = v; render(); }), toggleRow('Golden ratio spiral', () => o.spiral, v => { o.spiral = v; render(); draw(); }),
    o.spiral ? h('div', { class: 'row' }, h('button', { onclick: () => { o.spiralFlip ^= 1; render(); } }, 'Flip ↔'), h('button', { onclick: () => { o.spiralFlip ^= 2; render(); } }, 'Flip ↕')) : null); };
  draw(); modal('Grid and guides', body, [['Done', () => saveOpts(), 'gold']]);
}
function canvasMenu(btn) {
  const col = h('input', { type: 'color', value: hexOf(S.bg), oninput: () => { S.bg = rgbaOf(col.value); frameCache.clear(); render(); refreshThumbs(); autosaveSoon(); } });
  const box = h('div', { style: 'padding:10px;width:250px' }, h('div', { class: 'sh', style: 'margin-top:0' }, 'Paper color'), col, h('div', { class: 'sh' }, 'Background picture'),
    h('div', { class: 'row' }, h('button', { onclick: () => { closeMenu(); pickImage(setBackgroundImage); } }, 'Choose…'), h('button', { class: 'ghost', onclick: () => { closeMenu(); S.backgroundImage = null; frameCache.clear(); render(); refreshThumbs(); autosaveSoon(); } }, 'Remove')));
  popover(btn, box);
}
function layerMore(btn) { menuBelow(btn, [['Add picture as a new layer…', () => pickImage(importImageLayer)], ['Add text…', () => { setTool('text'); toast('Click on the canvas where the text goes', { icon: 'T' }); }], 'sep', ['Clear this layer', () => { const f = curFrame(), l = curLayer(); if (l.strokes.length) { setStrokes(f, l, []); undoToast('Layer cleared'); } }]]); }

/* ---------------- layers ---------------- */
function refreshLayers() {
  const f = curFrame(), sel = clamp(S.layer, 0, f.layers.length - 1); R.layersBox.innerHTML = '';
  for (let i = f.layers.length - 1; i >= 0; i--) { const l = f.layers[i];
    R.layersBox.append(h('div', { class: 'layer' + (i === sel ? ' sel' : ''), onclick: () => { S.layer = i; E.sel = null; refreshLayers(); render(); },
      oncontextmenu: ev => { ev.preventDefault(); S.layer = i; refreshLayers(); layerMenu(ev.clientX, ev.clientY, i); } },
      h('span', { class: 'eye', onclick: ev => { ev.stopPropagation(); act(() => { l.visible = !l.visible; f.rev++; }, () => { l.visible = !l.visible; f.rev++; }); } }, l.visible ? '👁' : '·'),
      h('span', { class: 'nm' }, l.name + (l.locked ? ' 🔒' : '')), l.opacity < 1 ? h('span', { class: 'dim' }, Math.round(l.opacity * 100) + '%') : null)); }
}
function layerMenu(x, y, i) {
  const f = curFrame(), l = f.layers[i];
  showMenu(x, y, [['Rename', () => { const n = prompt('Layer name', l.name); if (n) { const o = l.name; act(() => { l.name = n; }, () => { l.name = o; }); } }],
    ['Opacity…', () => { const v = prompt('Layer opacity (0–100)', Math.round(l.opacity * 100)); if (v != null && v !== '') { const o = l.opacity, n = clamp(+v, 0, 100) / 100; act(() => { l.opacity = n; f.rev++; }, () => { l.opacity = o; f.rev++; }); } }],
    [l.locked ? 'Unlock' : 'Lock', () => act(() => { l.locked = !l.locked; }, () => { l.locked = !l.locked; })], 'sep',
    ['Duplicate', () => { const c = Object.assign({}, l, { id: uid(), name: l.name + ' copy', strokes: l.strokes.map(s => cloneStroke(s, { id: uid() })), rev: 0 }); act(() => { f.layers.splice(i + 1, 0, c); S.layer = i + 1; f.rev++; }, () => { f.layers.splice(i + 1, 1); S.layer = i; f.rev++; }); }],
    ['Move up', () => moveLayer(i, 1)], ['Move down', () => moveLayer(i, -1)], 'sep',
    ['Delete', () => { if (f.layers.length < 2) { toast('A frame needs at least one layer', { icon: '!' }); return; } act(() => { f.layers.splice(i, 1); S.layer = Math.max(0, i - 1); f.rev++; E.sel = null; }, () => { f.layers.splice(i, 0, l); S.layer = i; f.rev++; }); undoToast('Layer deleted'); }]]);
}
function moveLayer(i, d) { const f = curFrame(), j = i + d; if (j < 0 || j >= f.layers.length) return; const sw = () => { [f.layers[i], f.layers[j]] = [f.layers[j], f.layers[i]]; f.rev++; }; act(() => { sw(); S.layer = j; }, () => { sw(); S.layer = i; }); }
function addLayer() { const f = curFrame(), l = newLayer('Layer ' + (f.layers.length + 1)), prev = S.layer; act(() => { f.layers.push(l); S.layer = f.layers.length - 1; f.rev++; }, () => { f.layers.splice(f.layers.indexOf(l), 1); S.layer = prev; f.rev++; }); }

/* ---------------- frames ---------------- */
let dragFrom = null;
function drawFrames() {
  framesEl.innerHTML = ''; const ar = S.h / S.w;
  S.frames.forEach((f, i) => { const c = mk(192, Math.round(192 * ar)), d = h('div', { class: 'fr' + (i === S.cur ? ' sel' : S.sel.has(i) ? ' multi' : ''), draggable: true, 'data-i': i }, c, String(i + 1));
    d.onclick = ev => { if (ev.ctrlKey || ev.metaKey) { S.sel.has(i) ? S.sel.delete(i) : S.sel.add(i); if (!S.sel.size) S.sel.add(S.cur); drawFrames(); } else if (ev.shiftKey) { const a = Math.min(S.cur, i), b = Math.max(S.cur, i); S.sel = new Set(); for (let k = a; k <= b; k++) S.sel.add(k); drawFrames(); } else gotoFrame(i); };
    d.oncontextmenu = ev => { ev.preventDefault(); if (!S.sel.has(i)) { S.sel = new Set([i]); gotoFrame(i); } const n = S.sel.size; showMenu(ev.clientX, ev.clientY, [[n > 1 ? `Duplicate ${n} frames` : 'Duplicate frame', () => dupFrames([...S.sel])], [n > 1 ? `Delete ${n} frames` : 'Delete frame', () => delFrames([...S.sel])], ['Clear frame', () => clearFrames([...S.sel])]]); };
    d.ondragstart = () => dragFrom = i; d.ondragover = ev => { ev.preventDefault(); d.classList.add('drop'); }; d.ondragleave = () => d.classList.remove('drop');
    d.ondrop = ev => { ev.preventDefault(); if (dragFrom != null && dragFrom !== i) moveFrame(dragFrom, i); dragFrom = null; }; framesEl.append(d); });
  framesEl.append(h('div', { class: 'fr add', title: 'New frame', onclick: addFrame }, '+')); refreshThumbs(); drawWave(); updateInfo();
}
function refreshThumbs() { framesEl.querySelectorAll('.fr canvas').forEach((c, i) => { const f = S.frames[i]; if (!f) return; const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(frameCanvas(f), 0, 0, c.width, c.height); }); }
function refreshThumb(i) { const c = framesEl.querySelectorAll('.fr canvas')[i]; if (c) { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(frameCanvas(S.frames[i]), 0, 0, c.width, c.height); } }
function updateInfo() { R.info.textContent = `Frame ${S.cur + 1} of ${S.frames.length} · ${S.w}×${S.h}`; }
function gotoFrame(i) { S.cur = clamp(i, 0, S.frames.length - 1); S.sel = new Set([S.cur]); S.layer = clamp(S.layer, 0, curFrame().layers.length - 1); E.sel = null; layerCache.clear(); framesEl.querySelectorAll('.fr').forEach(e => { const k = +e.dataset.i; e.classList.toggle('sel', k === S.cur); e.classList.toggle('multi', k !== S.cur && S.sel.has(k)); }); refreshLayers(); updateInfo(); render(); const el = framesEl.children[S.cur]; el && el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
function frameAct(doFn, undoFn) { const c0 = S.cur; act(() => { doFn(); layerCache.clear(); }, () => { undoFn(); S.cur = clamp(c0, 0, S.frames.length - 1); layerCache.clear(); }); }
function addFrame() { const nf = newFrame(), at = S.cur + 1; frameAct(() => { S.frames.splice(at, 0, nf); S.cur = at; S.layer = 0; S.sel = new Set([at]); }, () => { S.frames.splice(S.frames.indexOf(nf), 1); }); }
function copyFrame(f) { return { id: uid(), rev: 0, layers: f.layers.map(l => Object.assign({}, l, { id: uid(), strokes: l.strokes.map(s => cloneStroke(s, { id: uid() })), rev: 0 })) }; }
function copyToNext() { const nf = copyFrame(curFrame()), at = S.cur + 1; frameAct(() => { S.frames.splice(at, 0, nf); S.cur = at; S.sel = new Set([at]); }, () => { S.frames.splice(S.frames.indexOf(nf), 1); }); }
function dupFrames(idx) { idx.sort((a, b) => a - b); const copies = idx.map(i => copyFrame(S.frames[i])), at = idx[idx.length - 1] + 1; frameAct(() => { S.frames.splice(at, 0, ...copies); S.cur = at; S.sel = new Set(copies.map((_, k) => at + k)); }, () => { copies.forEach(c => S.frames.splice(S.frames.indexOf(c), 1)); }); }
function delFrames(idx) { idx.sort((a, b) => a - b); if (idx.length >= S.frames.length) { clearFrames(idx); return; } const removed = idx.map(i => S.frames[i]); frameAct(() => { removed.forEach(r => S.frames.splice(S.frames.indexOf(r), 1)); S.cur = clamp(idx[0], 0, S.frames.length - 1); S.sel = new Set([S.cur]); }, () => { removed.forEach((r, k) => S.frames.splice(idx[k], 0, r)); }); undoToast(idx.length > 1 ? 'Frames deleted' : 'Frame deleted'); }
function clearFrames(idx) { const olds = idx.map(i => S.frames[i].layers), news = idx.map(() => [newLayer('Dough')]); frameAct(() => { idx.forEach((i, k) => { S.frames[i].layers = news[k]; S.frames[i].rev++; }); }, () => { idx.forEach((i, k) => { S.frames[i].layers = olds[k]; S.frames[i].rev++; }); }); undoToast('Cleared'); }
function moveFrame(a, b) { const mv = () => { const [m] = S.frames.splice(a, 1); S.frames.splice(b, 0, m); S.cur = b; S.sel = new Set([b]); }, back = () => { const [m] = S.frames.splice(b, 1); S.frames.splice(a, 0, m); S.cur = a; }; frameAct(mv, back); }

/* ---------------- syncing ---------------- */
function syncAll() { drawFrames(); refreshLayers(); updateButtons(); render(); }
function updateButtons() { R.undoB.disabled = !H.undo.length; R.redoB.disabled = !H.redo.length; }
setOnChange(() => {
  if (!S || !view) return; S.cur = clamp(S.cur, 0, S.frames.length - 1); S.layer = clamp(S.layer, 0, curFrame().layers.length - 1);
  const sig = S.frames.map(f => f.id).join(','); if (sig !== lastSig) { lastSig = sig; drawFrames(); } else refreshThumb(S.cur);
  [...framesEl.querySelectorAll('.fr')].forEach(e => { const k = +e.dataset.i; e.classList.toggle('sel', k === S.cur); });
  refreshLayers(); updateButtons(); updateInfo(); render(); autosaveSoon();
});

/* ---------------- playback ---------------- */
function clipRange() { return E.o.loopClip && S.clipStart != null ? [S.clipStart, Math.min(S.clipEnd, S.frames.length - 1)] : [0, S.frames.length - 1]; }
function updateClipBtn() { R.clipB.classList.toggle('sel', !!E.o.loopClip); R.clipB.classList.toggle('hidden', S.clipStart == null); }
function startPlayback() {
  if (E.playing) return; const [a, b] = clipRange(); if (S.cur < a || S.cur > b) S.cur = a; E.playing = true; R.playB.textContent = '❚❚'; E.sel = null;
  const startAt = S.cur; playAudioFrom(startAt);
  E.tick = setInterval(() => { if (S.cur >= b) { if (E.loop) { S.cur = a; playAudioFrom(a); } else { stopPlayback(); return; } } else S.cur++; render(); framesEl.querySelectorAll('.fr').forEach(e => e.classList.toggle('sel', +e.dataset.i === S.cur)); updateInfo(); }, 1000 / S.fps);
}
function stopPlayback() { if (!E.playing) { return; } clearInterval(E.tick); E.playing = false; stopAudio(); if (R.playB) R.playB.textContent = '▶'; if (S) { refreshLayers(); render(); } }
const togglePlay = () => E.playing ? stopPlayback() : startPlayback();

/* ---------------- keyboard ---------------- */
addEventListener('keydown', ev => {
  if (recording) { ev.preventDefault(); const id = recording; recording = null; if (ev.key === 'Escape') { showHome(); return; } const k = (ev.key === 'Delete' || ev.key === 'Backspace') ? '' : ev.key.toLowerCase(); if (k !== '' && ev.key.length > 1) { showHome(); return; }
    if (k) ACTIONS.forEach(a => { if (keymap[a[0]] === k && a[0] !== id) { keymap[a[0]] = ''; toast(`“${k.toUpperCase()}” moved here from “${a[1]}”`, { icon: '⌨' }); } }); keymap[id] = k; store.set('BunDrawKeymap', keymap); showHome(); return; }
  if (!S || !view) return; const tag = document.activeElement && document.activeElement.tagName; if ((tag === 'INPUT' && !['range', 'checkbox', 'color'].includes(document.activeElement.type)) || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (document.querySelector('.overlay')) return;
  const k = ev.key.toLowerCase(), ctrl = ev.ctrlKey || ev.metaKey;
  if (ctrl && k === 'z') { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; } if (ctrl && k === 'y') { ev.preventDefault(); redo(); return; }
  if (ctrl && k === 's') { ev.preventDefault(); ev.shiftKey ? saveAs() : saveProject(); return; }
  if (ctrl && k === 'a' && (E.tool === 'select' || E.tool === 'lasso')) { ev.preventDefault(); setSel(curLayer().strokes.slice()); return; }
  if (k === ' ') { ev.preventDefault(); E.space = true; view.style.cursor = 'grab'; return; }
  if (k === 'enter') { togglePlay(); return; }
  if (k === 'escape') { E.sel = null; render(); return; }
  if ((k === 'delete' || k === 'backspace') && selList().length) { ev.preventDefault(); deleteSelection(); return; }
  if (k.startsWith('arrow')) { if (selList().length) { ev.preventDefault(); const t = beginTransform(), s = ev.shiftKey ? 10 : 1, dx = k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, dy = k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0; t.cur = t.orig.map(st => transformStroke(st, [1, 0, 0, 1, dx, dy])); commitTransform(t); } else if (k === 'arrowleft') gotoFrame(S.cur - 1); else if (k === 'arrowright') gotoFrame(S.cur + 1); return; }
  if (!ctrl && k.length === 1) { secretWatch(k); const a = actionForKey(k); if (a) { ev.preventDefault(); runAction(a[0]); } }
});
addEventListener('keyup', ev => { if (ev.key === ' ' && E.space) { E.space = false; if (view) updateToolButtons(); } });
function runAction(a) {
  switch (a) {
    case 'brush': setTool('brush'); break; case 'eraser': setTool('eraser'); break; case 'picker': setTool('picker'); break; case 'bucket': setTool('bucket'); break; case 'select': setTool('select'); break; case 'shape': setTool('shape'); break; case 'lasso': setTool('lasso'); break; case 'text': setTool('text'); break;
    case 'swapColors': [E.color, E.color2] = [E.color2, E.color]; drawPalette(); break; case 'resetColors': E.color = hexRGBA(0x2B1810); E.color2 = hexRGBA(0xFFFFFF); drawPalette(); break;
    case 'sizeDown': setSize(E.size - Math.max(1, Math.round(E.size * .15))); break; case 'sizeUp': setSize(E.size + Math.max(1, Math.round(E.size * .15))); break;
    case 'opacityDown': setOpacity(E.opacity - 10); break; case 'opacityUp': setOpacity(E.opacity + 10); break;
    case 'prevFrame': gotoFrame(S.cur - 1); break; case 'nextFrame': gotoFrame(S.cur + 1); break; case 'onion': E.o.onion = !E.o.onion; saveOpts(); render(); toast(E.o.onion ? 'Light table on' : 'Light table off', { icon: '◐' }); break;
    case 'zoom100': zoom100(); break; case 'zoomFit': fitView(); break;
  }
}
