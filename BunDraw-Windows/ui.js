'use strict';
/* small UI toolkit, themes, keys, home + settings */
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) { const v = attrs[k]; if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'html') e.innerHTML = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
  return e;
}
const store = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } } };

/* ---- toasts ---- */
function toast(text, o = {}) {
  const box = $('toastBox'), secs = o.action ? 5 : (o.seconds || 1.8);
  const t = h('div', { class: 'toast' }, h('div', { class: 'in' }, h('span', { class: 'ic' }, o.icon || '✓'), h('span', null, text),
    o.action ? [h('span', { class: 'sepv' }), h('button', { class: 'act', onclick: () => { o.action(); t.remove(); } }, o.label || 'Undo')] : null),
    o.action ? h('div', { class: 'bar', style: `animation:bar ${secs}s linear forwards` }) : null);
  box.append(t); while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => t.remove(), secs * 1000);
}
const undoToast = text => toast(text, { icon: '↶', action: undo, label: 'Undo' });

/* ---- menus & modals ---- */
let openMenuEl = null;
function closeMenu() { if (openMenuEl) { openMenuEl.remove(); openMenuEl = null; } }
addEventListener('mousedown', e => { if (openMenuEl && !openMenuEl.contains(e.target) && !e.target.closest('[data-menu]')) closeMenu(); }, true);
/** items: [label, fn, {check, tag, keep}] | 'sep' | ['Title only'] */
function showMenu(x, y, items, opts = {}) {
  closeMenu(); const m = h('div', { class: 'menu' });
  const build = () => { m.innerHTML = ''; items.forEach(it => {
    if (it === 'sep') return m.append(h('div', { class: 'sep' }));
    const [label, fn, o = {}] = it, on = typeof o.check === 'function' ? o.check() : o.check;
    m.append(h('div', { class: 'it', onclick: () => { if (!o.keep) closeMenu(); fn && fn(); if (o.keep) build(); } },
      h('span', { class: 'row' }, o.check !== undefined ? h('span', { class: 'ck' }, on ? '✓' : '') : null, label), o.tag ? h('span', { class: 'tag' }, o.tag) : null)); }); };
  build(); document.body.append(m); openMenuEl = m;
  const r = m.getBoundingClientRect(); m.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 8)) + 'px'; m.style.top = Math.max(6, Math.min(y, innerHeight - r.height - 8)) + 'px';
  return m;
}
function menuBelow(btn, items) { const r = btn.getBoundingClientRect(); btn.dataset.menu = 1; showMenu(r.left, r.bottom + 6, items); }
function popover(btn, content, onClose) {
  closeMenu(); const m = h('div', { class: 'menu' }, content); btn.dataset.menu = 1; document.body.append(m); openMenuEl = m;
  const r = btn.getBoundingClientRect(), b = m.getBoundingClientRect(); m.style.left = Math.max(6, Math.min(r.left, innerWidth - b.width - 8)) + 'px'; m.style.top = Math.min(r.bottom + 6, innerHeight - b.height - 8) + 'px'; return m;
}
function modal(title, body, buttons) {
  const ov = h('div', { class: 'overlay' }), close = () => ov.remove();
  const m = h('div', { class: 'modal' }, title ? h('h3', null, title) : null, body, buttons ? h('div', { class: 'btns' }, buttons.map(([label, fn, cls]) => h('button', { class: cls || '', onclick: () => { if (!fn || fn() !== false) close(); } }, label))) : null);
  ov.append(m); ov.onmousedown = e => { if (e.target === ov && !ov.dataset.sticky) close(); }; $('layerTop').append(ov); return { close, el: m, ov };
}
function numberField(value, min, max, onSet, width) {
  const i = h('input', { type: 'number', min, max, value, style: width ? `width:${width}px` : null });
  i.onchange = () => { const v = clamp(Math.round(+i.value || min), min, max); i.value = v; onSet(v); }; return i;
}
function toggleRow(label, get, set) { const c = h('input', { type: 'checkbox' }); c.checked = get(); c.onchange = () => set(c.checked); return h('label', { class: 'f' }, h('span', null, label), c); }

/* ---- themes ---- */
const mq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme(mode, animate = true) {
  const eff = mode === 'system' ? (mq.matches ? 'dark' : 'light') : mode;
  if (animate) { document.body.classList.add('fade'); setTimeout(() => document.body.classList.remove('fade'), 500); }
  document.documentElement.dataset.theme = eff; store.set('BunDrawTheme', mode);
  if (typeof render === 'function' && S) render();
}
mq.onchange = () => { if (store.get('BunDrawTheme', 'bread') === 'system') applyTheme('system'); };

/* ---- keys (customisable) ---- */
const ACTIONS = [['brush', 'Brush tool', 'b'], ['eraser', 'Eraser tool', 'e'], ['picker', 'Color picker', 'p'], ['bucket', 'Paint bucket', 'g'], ['select', 'Select tool', 'v'], ['shape', 'Shape tool', 'u'], ['lasso', 'Lasso select', 'l'], ['text', 'Text tool', 't'],
  ['swapColors', 'Swap colors', 'x'], ['resetColors', 'Reset colors', 'd'], ['sizeDown', 'Smaller brush', '['], ['sizeUp', 'Bigger brush', ']'], ['opacityDown', 'Lower opacity', 'i'], ['opacityUp', 'Raise opacity', 'o'],
  ['prevFrame', 'Previous frame', ','], ['nextFrame', 'Next frame', '.'], ['onion', 'Onion skin on/off', 'n'], ['zoom100', 'Zoom to 100%', '1'], ['zoomFit', 'Fit to screen', '2']];
let keymap = Object.assign(Object.fromEntries(ACTIONS.map(a => [a[0], a[2]])), store.get('BunDrawKeymap', {}));
const actionForKey = k => ACTIONS.find(a => keymap[a[0]] === k);
let recording = null;

/* ---- home ---- */
let homeTab = 'create';
const PRESETS = [['Landscape HD', 1280, 720], ['Portrait HD', 720, 1280], ['Square', 1080, 1080], ['Full HD', 1920, 1080], ['Reel / Story', 1080, 1920], ['Small', 640, 360]];
const logoSvg = size => h('img', { src: 'icon.svg', width: size, height: size, alt: '' });

async function showHome() {
  stopPlayback && stopPlayback();
  if (S) { await db.put(libraryRecord()); S = null; resetCaches(); }
  const app = $('app'); app.innerHTML = '';
  const screen = h('div', { class: 'screen' });
  const tabs = h('div', { class: 'tabs' }, h('div', { class: 'logo' }, logoSvg(46), h('h1', null, 'BunDraw')),
    h('button', { class: 'tab' + (homeTab === 'create' ? ' on' : ''), onclick: () => { homeTab = 'create'; showHome(); } }, 'Create'),
    h('button', { class: 'tab' + (homeTab === 'settings' ? ' on' : ''), onclick: () => { homeTab = 'settings'; showHome(); } }, 'Settings'));
  const page = h('div', { class: 'page' });
  screen.append(tabs, page); app.append(screen);
  if (homeTab === 'create') await homeCreate(page); else homeSettings(page);
}
async function homeCreate(page) {
  page.append(h('div', { class: 'head' }, h('h2', null, 'Your projects'), h('div', { class: 'spacer' }),
    h('button', { class: 'ghost', onclick: () => { $('fileIn').accept = '.bundraw,.json'; $('fileIn').onchange = openFileChosen; $('fileIn').click(); } }, 'Open from folder'),
    h('button', { class: 'gold', onclick: newDialog }, '+ New drawing')));
  const list = (await db.all()).sort((a, b) => b.modified - a.modified), g = h('div', { class: 'grid' });
  if (!list.length) page.append(h('p', { class: 'dim' }, 'Nothing here yet. Press “New drawing” to bake your first animation.'));
  list.forEach(o => g.append(h('div', { class: 'proj', onclick: async () => startEditor(await fromMac(o.data, o.id)),
    oncontextmenu: e => { e.preventDefault(); showMenu(e.clientX, e.clientY, [['Delete project', async () => { await db.del(o.id); showHome(); }]]); } },
    h('img', { src: o.thumb, alt: '' }), h('b', null, o.name), h('small', null, `${o.w}×${o.h} · ${o.count} frames`))));
  page.append(g);
}
function newDialog() {
  let w = 1280, hh = 720, fps = 12; const iw = numberField(w, 16, 4096, v => w = v), ih = numberField(hh, 16, 4096, v => hh = v), ifp = numberField(fps, 1, 60, v => fps = v);
  const pre = h('div', { class: 'presets' }, PRESETS.map(([n, pw, ph]) => h('button', { onclick: () => { w = pw; hh = ph; iw.value = pw; ih.value = ph; } }, n, h('small', null, `${pw} × ${ph}`))));
  modal('New drawing', h('div', null, pre, h('div', { class: 'row' }, 'Width', iw, 'Height', ih, 'FPS', ifp)),
    [['Cancel', null, 'ghost'], ['Create', () => { w = +iw.value; hh = +ih.value; fps = +ifp.value; startEditor(newProject(clamp(w, 16, 4096), clamp(hh, 16, 4096), clamp(fps, 1, 60))); }, 'gold']]);
}
async function openFileChosen(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const o = JSON.parse(await f.text()); if (!isMacFile(o)) throw 0; startEditor(await fromMac(o)); } catch (er) { toast('That file could not be opened', { icon: '!' }); }
}
function homeSettings(page) {
  const mode = store.get('BunDrawTheme', 'bread');
  page.append(h('div', { class: 'card' }, h('h3', null, 'Appearance'), h('div', { class: 'chips' }, [['bread', '🍞 Bread'], ['light', '☀️ Light'], ['dark', '🌙 Dark'], ['system', '💻 System']].map(([id, label]) =>
    h('button', { class: 'chip' + (mode === id ? ' sel' : ''), onclick: () => { applyTheme(id); showHome(); } }, label)))));
  const kc = h('div', { class: 'card' }, h('h3', null, 'Keyboard shortcuts'), h('p', { class: 'dim', id: 'keyNote' }, 'Click a key, then press the new one. Esc cancels, Delete clears it.'));
  ACTIONS.forEach(([id, title]) => kc.append(h('div', { class: 'keyrow' }, h('span', null, title), h('span', { class: 'keycap' + (recording === id ? ' rec' : ''), onclick: () => { recording = recording === id ? null : id; showHome(); } }, recording === id ? 'Press a key…' : (keymap[id] ? keymap[id].toUpperCase() : 'None')))));
  kc.append(h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'ghost', onclick: () => { keymap = Object.fromEntries(ACTIONS.map(a => [a[0], a[2]])); store.set('BunDrawKeymap', keymap); showHome(); toast('Back to the default keys'); } }, 'Reset all')));
  page.append(kc);
  page.append(h('div', { class: 'card' }, h('h3', null, 'Tutorial'), h('button', { onclick: () => { localStorage.removeItem('BunDrawTourDone'); toast('The tips show when you open a drawing', { icon: 'ⓘ' }); } }, 'Show the tutorial again')));
  page.append(h('div', { class: 'card about', onclick: () => (window.native ? native.openExternal('https://github.com/Roonvie/BunDraw') : window.open('https://github.com/Roonvie/BunDraw')) },
    logoSvg(54), h('div', null, h('b', null, 'BunDraw'), h('div', { class: 'dim' }, `Version ${VERSION}`), h('div', { class: 'dim' }, 'github.com/Roonvie/BunDraw · MIT'))));
}

/* ---- instant hover names ---- */
(() => {
  let tip = null;
  const hide = () => { if (tip) { tip.remove(); tip = null; } };
  document.addEventListener('mouseover', e => {
    const t = e.target.closest && e.target.closest('[data-tip]'); if (!t) return hide(); hide();
    tip = h('div', { id: 'tip' }, t.dataset.tip); document.body.append(tip);
    const r = t.getBoundingClientRect(), b = tip.getBoundingClientRect();
    tip.style.left = Math.max(6, Math.min(r.left + r.width / 2 - b.width / 2, innerWidth - b.width - 6)) + 'px'; tip.style.top = (r.bottom + 6) + 'px';
  });
  document.addEventListener('mousedown', hide, true);
})();
