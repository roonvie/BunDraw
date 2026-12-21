'use strict';
/* text, pictures, audio, video tracing, saving, exporting, tutorial */
const sleep = ms => new Promise(r => setTimeout(r, ms));
function pickFile(accept, cb) { const f = $('fileIn'); f.accept = accept; f.onchange = e => { const file = e.target.files[0]; e.target.value = ''; if (file) cb(file); }; f.click(); }
const pickImage = cb => pickFile('image/*', cb);
function progressModal(title) {
  const fill = h('div', { class: 'fill' }), label = h('div', { class: 'dim' }, 'Starting…'), m = modal(title, h('div', { class: 'progress' }, h('div', { class: 'track' }, fill), label));
  m.ov.dataset.sticky = 1; return { set: (p, t) => { fill.style.width = Math.round(p * 100) + '%'; label.textContent = t || Math.round(p * 100) + '%'; }, close: m.close };
}

/* ---------------- text ---------------- */
function textSheet(m) {
  const st = E.textStyle, draft = { text: 'Hello' }, prev = h('div', { class: 'preview' }), ta = h('textarea', { class: 'big', oninput: () => { draft.text = ta.value; draw(); } }, draft.text); ta.value = draft.text;
  const draw = () => { prev.innerHTML = ''; if (!draft.text.trim()) return; const r = renderText(draft.text, st, hexOf(E.color), 1); prev.append(r.cv); };
  const font = h('select', { onchange: () => { st.font = font.value; draw(); } }, FONT_CHOICES.map(f => h('option', { value: f[0], selected: f[0] === st.font }, f[0])));
  const tg = (label, key, style) => { const b = h('button', { class: st[key] ? 'sel' : '', style, onclick: () => { st[key] = !st[key]; b.classList.toggle('sel', st[key]); draw(); } }, label); return b; };
  const al = h('div', { class: 'seg' }, [['Left', 0], ['Center', 1], ['Right', 2]].map(([t, v]) => { const b = h('button', { class: st.align === v ? 'on' : '', onclick: () => { st.align = v; al.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); draw(); } }, t); return b; }));
  const rng = (label, key, min, max) => { const n = h('span', { class: 'dim' }, st[key]), r = h('input', { type: 'range', min, max, value: st[key], oninput: () => { st[key] = +r.value; n.textContent = r.value; draw(); } }); return h('div', null, h('div', { class: 'row', style: 'justify-content:space-between' }, label, n), r); };
  const oc = h('input', { type: 'color', value: st.outlineColor, style: 'width:44px', oninput: () => { st.outlineColor = oc.value; draw(); } });
  const body = h('div', { style: 'width:460px' }, ta, prev, h('div', { class: 'row', style: 'margin:8px 0' }, font, tg('B', 'bold', 'font-weight:900'), tg('I', 'italic', 'font-style:italic'), tg('U', 'underline', 'text-decoration:underline')), al,
    rng('Size', 'size', 8, 400), rng('Letter spacing', 'spacing', -10, 60), rng('Line spacing', 'lineSpacing', -40, 120),
    h('div', { class: 'row', style: 'margin-top:8px' }, toggleRow('Outline', () => st.outline, v => { st.outline = v; draw(); }), oc), rng('Outline width', 'outlineWidth', 1, 40), toggleRow('Shadow', () => st.shadow, v => { st.shadow = v; draw(); }));
  draw(); modal('Add text', body, [['Cancel', null, 'ghost'], ['Add', () => { if (draft.text.trim()) commitText(draft.text, m); }, 'gold']]);
  setTimeout(() => ta.focus(), 50);
}
async function commitText(text, m) {
  const r = renderText(text, E.textStyle, hexOf(E.color), 2), id = await registerImage(r.cv), s = imageStroke(id, m[0] - r.w / 2, m[1] - r.h / 2, m[0] + r.w / 2, m[1] + r.h / 2);
  addPictureLayer(s, 'Text');
}
function addPictureLayer(stroke, name) {
  const f = curFrame(), l = newLayer(name); l.strokes = [stroke]; const at = clamp(S.layer + 1, 0, f.layers.length), prev = S.layer;
  act(() => { f.layers.splice(at, 0, l); S.layer = at; f.rev++; }, () => { f.layers.splice(f.layers.indexOf(l), 1); S.layer = prev; f.rev++; });
  E.sel = { layerId: l.id, ids: new Set([stroke.id]) }; setTool('select');
}
async function importImageLayer(file) {
  try { const bmp = await createImageBitmap(file), c = mk(Math.min(bmp.width, 4096), Math.round(Math.min(bmp.width, 4096) * bmp.height / bmp.width)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const id = await registerImage(c), k = Math.min(1, S.w / c.width, S.h / c.height) , w = c.width * k, hh = c.height * k, x = (S.w - w) / 2, y = (S.h - hh) / 2;
    addPictureLayer(imageStroke(id, x, y, x + w, y + hh), 'Picture'); } catch (e) { toast('That picture could not be opened', { icon: '!' }); }
}
async function setBackgroundImage(file) {
  try { const bmp = await createImageBitmap(file), c = mk(Math.min(bmp.width, 3000), Math.round(Math.min(bmp.width, 3000) * bmp.height / bmp.width)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    S.backgroundImage = await registerImage(c); frameCache.clear(); render(); refreshThumbs(); autosaveSoon(); } catch (e) { toast('That picture could not be opened', { icon: '!' }); }
}

/* ---------------- audio ---------------- */
const audio = { buf: null, wave: [], src: null, gain: null, muted: false };
let AC = null;
async function decodeAudio(ab) { AC = AC || new AudioContext(); audio.buf = await AC.decodeAudioData(ab.slice(0)); audio.wave = computeWave(audio.buf); if (R.wave) drawWave(); }
function computeWave(buf) {
  const ch = buf.getChannelData(0), chunk = Math.max(1, Math.floor(buf.sampleRate / WAVE_RATE)), n = Math.floor(ch.length / chunk), out = new Float32Array(n); let mx = 1e-6;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < chunk; k++) { const v = ch[i * chunk + k]; s += v * v; } out[i] = Math.sqrt(s / chunk); mx = Math.max(mx, out[i]); }
  for (let i = 0; i < n; i++) out[i] /= mx; return out;
}
async function loadAudioFor(P) {
  audio.buf = null; audio.wave = []; if (!P.audioPath) return;
  if (window.native) { const bytes = await native.readFile(P.audioPath); if (bytes) { try { await decodeAudio(bytes.buffer); } catch (e) { /* unreadable */ } return; } }
  const name = P.audioPath.split(/[\\/]/).pop(); toast(`Soundtrack “${name}” isn't on this computer`, { icon: '♪', action: () => pickFile('audio/*', addAudio), label: 'Choose it' });
}
async function addAudio(file) { try { S.audioPath = (window.native && native.pathFor(file)) || file.name; await decodeAudio(await file.arrayBuffer()); autosaveSoon(); toast('Soundtrack added', { icon: '♪' }); } catch (e) { toast('That audio file could not be read', { icon: '!' }); } }
function removeAudio() { S.audioPath = null; audio.buf = null; audio.wave = []; drawWave(); autosaveSoon(); }
const audioVol = () => audio.muted ? 0 : (S.audioVolume ?? 1);
function playAudioFrom(frame) {
  stopAudio(); if (!audio.buf) return; AC = AC || new AudioContext(); AC.resume();
  const src = AC.createBufferSource(), g = AC.createGain(); src.buffer = audio.buf; g.gain.value = audioVol(); src.connect(g).connect(AC.destination);
  const off = frame / S.fps; if (off < audio.buf.duration) src.start(0, off); audio.src = src; audio.gain = g;
}
function stopAudio() { if (audio.src) { try { audio.src.stop(); } catch (e) { /* already stopped */ } audio.src = null; } }
function setVolume(v) { S.audioVolume = clamp(v, 0, 1); if (audio.gain) audio.gain.gain.value = audioVol(); drawWave(); autosaveSoon(); }
function drawWave() {
  const c = R.wave; if (!c || !S) return; const cell = 104, W = Math.max(60, S.frames.length * cell - 8), Hh = 34;
  if (!audio.buf) { c.classList.add('hidden'); return; } c.classList.remove('hidden'); c.width = W; c.height = Hh; c.style.width = W + 'px';
  const x = c.getContext('2d'), vol = audioVol(), step = cell * S.fps / WAVE_RATE, shown = Math.max(2, Math.min(audio.wave.length, Math.floor(W / step) + 2)), amp = new Array(shown);
  for (let i = 0; i < shown; i++) { let sum = 0, n = 0; for (let k = Math.max(0, i - 3); k <= Math.min(shown - 1, i + 3); k++) { sum += audio.wave[k]; n++; } amp[i] = Math.max(1, Math.pow(sum / n, .75) * (S.audioVolume ?? 1) * (Hh - 8)); }
  const mid = Hh / 2, top = i => [i * step, mid - amp[i] / 2], bot = i => [i * step, mid + amp[i] / 2], mp = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  x.beginPath(); x.moveTo(...top(0)); for (let i = 1; i < shown; i++) { const m = mp(top(i - 1), top(i)), c0 = top(i - 1); x.quadraticCurveTo(c0[0], c0[1], m[0], m[1]); }
  x.lineTo(...top(shown - 1)); x.lineTo(...bot(shown - 1)); for (let i = shown - 1; i > 0; i--) { const m = mp(bot(i), bot(i - 1)), c0 = bot(i); x.quadraticCurveTo(c0[0], c0[1], m[0], m[1]); } x.closePath();
  x.fillStyle = audio.muted ? 'rgba(255,200,87,.25)' : 'rgba(255,200,87,.9)'; x.fill(); x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text'); x.font = 'bold 11px Segoe UI'; x.fillText(Math.round((S.audioVolume ?? 1) * 100) + '%', 6, 14);
}
function audioMenu(x, y) {
  if (!audio.buf) { showMenu(x, y, [['Add a soundtrack…', () => pickFile('audio/*', addAudio)]]); return; }
  const v = S.audioVolume ?? 1;
  showMenu(x, y, [[`Volume ${Math.round(v * 100)}%`, null], 'sep', ['Louder (+10%)', () => setVolume(v + .1)], ['Quieter (−10%)', () => setVolume(v - .1)], ['100%', () => setVolume(1)], ['50%', () => setVolume(.5)], [audio.muted ? 'Unmute' : 'Mute', () => { audio.muted = !audio.muted; if (audio.gain) audio.gain.gain.value = audioVol(); drawWave(); }], 'sep', ['Change soundtrack…', () => pickFile('audio/*', addAudio)], ['Remove soundtrack', removeAudio]]);
}

/* ---------------- video to trace ---------------- */
async function importVideo(file) {
  const url = URL.createObjectURL(file), v = h('video', { muted: true, preload: 'auto', src: url }); const p = progressModal('Importing video');
  try {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = rej; });
    const dur = v.duration, count = Math.min(Math.floor(dur * S.fps), 600); if (count < 1) throw 0;
    const start = S.cur, c = mk(S.w, S.h), x = c.getContext('2d'), k = Math.min(S.w / v.videoWidth, S.h / v.videoHeight), dw = v.videoWidth * k, dh = v.videoHeight * k;
    const f0 = []; const traced = [];
    for (let i = 0; i < count; i++) {
      v.currentTime = Math.min(dur - .01, i / S.fps); await new Promise(r => v.onseeked = r);
      x.clearRect(0, 0, S.w, S.h); x.fillStyle = '#000'; x.fillRect(0, 0, S.w, S.h); x.drawImage(v, (S.w - dw) / 2, (S.h - dh) / 2, dw, dh);
      const b64 = c.toDataURL('image/jpeg', .82).split(',')[1], id = uid(); S.images.set(id, { b64, bmp: null }); traced.push(id); p.set((i + 1) / count, `Frame ${i + 1} of ${count}`);
      if (i % 5 === 0) await sleep(0);
    }
    const added = [], touchedFrames = [];
    const apply = () => { for (let i = 0; i < count; i++) { const idx = start + i; while (S.frames.length <= idx) { const nf = newFrame(); S.frames.push(nf); added.push(nf); } const f = S.frames[idx], l = newLayer('Video'); l.strokes = [imageStroke(traced[i], 0, 0, S.w, S.h)]; f.layers.unshift(l); touchedFrames.push([f, l]); f.rev++; }
      S.clipStart = start; S.clipEnd = start + count - 1; S.layer = clamp(S.layer + 1, 0, curFrame().layers.length - 1); };
    const unapply = () => { touchedFrames.forEach(([f, l]) => { f.layers.splice(f.layers.indexOf(l), 1); f.rev++; }); added.forEach(nf => S.frames.splice(S.frames.indexOf(nf), 1)); touchedFrames.length = 0; added.length = 0; S.clipStart = null; S.clipEnd = null; S.layer = Math.max(0, S.layer - 1); };
    p.close(); frameAct(apply, unapply); updateClipBtn(); toast(`Video added: ${count} frames to trace`, { icon: '🎞' });
  } catch (e) { p.close(); toast('That video could not be opened', { icon: '!' }); }
  URL.revokeObjectURL(url);
}

/* ---------------- saving & exporting ---------------- */
async function saveBytes(name, u8, ext) {
  if (window.native) { const path = await native.saveFile(name, u8, ext); return { path, ok: !!path }; }
  const a = h('a', { href: URL.createObjectURL(new Blob([u8])), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return { path: null, ok: true };
}
const exportName = ext => `${(S.name || 'BunDraw').replace(/[^\w\- ]+/g, '').trim() || 'BunDraw'}.${ext}`;
function doneToast(r) { if (!r.ok) return; toast('Exported ✓', r.path ? { icon: '✓', action: () => native.showInFolder(r.path), label: 'Show in folder' } : {}); }
async function saveProject() { S.name = R.name.value || S.name; await db.put(libraryRecord()); toast('Saved ✓'); }
async function saveAs() { S.name = R.name.value || S.name; await db.put(libraryRecord()); const u8 = new TextEncoder().encode(JSON.stringify(toMac())), r = await saveBytes(exportName('bundraw'), u8, 'bundraw'); if (r.ok) toast('Saved ✓', r.path ? { icon: '✓', action: () => native.showInFolder(r.path), label: 'Show in folder' } : {}); }
async function exportPNG() { await warmFrame(curFrame()); const b = await new Promise(r => frameCanvas(curFrame()).toBlob(r)); doneToast(await saveBytes(exportName('png').replace('.png', `-frame${S.cur + 1}.png`), new Uint8Array(await b.arrayBuffer()), 'png')); }
async function exportSequence() {
  const p = progressModal('Exporting frames'); let folder = null;
  if (window.native) { folder = await native.pickFolder(); if (!folder) { p.close(); return; } }
  for (let i = 0; i < S.frames.length; i++) { await warmFrame(S.frames[i]); const b = await new Promise(r => frameCanvas(S.frames[i]).toBlob(r)), u8 = new Uint8Array(await b.arrayBuffer()), nm = `${S.name}-${String(i + 1).padStart(4, '0')}.png`;
    if (folder) await native.writeFile(folder + '/' + nm, u8); else { const a = h('a', { href: URL.createObjectURL(b), download: nm }); a.click(); await sleep(100); } p.set((i + 1) / S.frames.length, `Frame ${i + 1} of ${S.frames.length}`); }
  p.close(); toast('Exported ✓', folder ? { icon: '✓', action: () => native.showInFolder(folder), label: 'Show in folder' } : {});
}
async function exportVideo() {
  stopPlayback(); const p = progressModal('Exporting video'), W = S.w - S.w % 2, Hh = S.h - S.h % 2, cv = mk(W, Hh), x = cv.getContext('2d'), stream = cv.captureStream(S.fps);
  let src = null;
  if (audio.buf) { AC = AC || new AudioContext(); await AC.resume(); const dest = AC.createMediaStreamDestination(), g = AC.createGain(); g.gain.value = audioVol(); src = AC.createBufferSource(); src.buffer = audio.buf; src.connect(g).connect(dest); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); }
  const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6 }), chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data); const stopped = new Promise(r => rec.onstop = r);
  await warmFrame(S.frames[0]); x.drawImage(frameCanvas(S.frames[0]), 0, 0, W, Hh); rec.start(); if (src) src.start();
  for (let i = 0; i < S.frames.length; i++) { await warmFrame(S.frames[i]); x.drawImage(frameCanvas(S.frames[i]), 0, 0, W, Hh); p.set((i + 1) / S.frames.length, `Frame ${i + 1} of ${S.frames.length}`); await sleep(1000 / S.fps); }
  await sleep(250); rec.stop(); if (src) try { src.stop(); } catch (e) { /* done */ } await stopped; p.close();
  doneToast(await saveBytes(exportName('webm'), new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer()), 'webm'));
}
function fileMenu(btn) {
  menuBelow(btn, [['Save', saveProject, { tag: 'Ctrl+S' }], ['Save as…', saveAs, { tag: 'Ctrl+Shift+S' }], 'sep', ['Export video (WebM)', exportVideo], ['Export this frame (PNG)', exportPNG], ['Export all frames (PNGs)', exportSequence], 'sep',
    ['Add a picture as a new layer…', () => pickImage(importImageLayer)], ['Import video to trace…', () => pickFile('video/*', importVideo)], [audio.buf ? 'Change soundtrack…' : 'Add a soundtrack…', () => pickFile('audio/*', addAudio)]]);
}

/* ---------------- tutorial ---------------- */
function startTour() {
  localStorage.setItem('BunDrawTourDone', '1');
  const steps = [['Tools', 'Brushes, eraser, shapes, fill, select, lasso and text are here. Click the number next to Size or Opacity and type to set it exactly.', '.left', 'right'],
    ['Frames', 'Press + to add a frame. Drag frames to reorder them. Hold Ctrl or Shift while clicking to pick several. Space plays.', '.bottom', 'top'],
    ['Layers', 'Each frame keeps its own layers. Right-click a layer to rename or delete it. Pictures and text get a new layer of their own.', '.right', 'left'],
    ['Top right', 'Options holds the switches: light table, grid, mirror, stabilizer. Save / Export sits next to it. Ctrl+Z undoes anything.', '.top', 'bottom']];
  let i = 0, card = null;
  const show = () => { card && card.remove(); const [t, txt, sel, side] = steps[i], tr = document.querySelector(sel).getBoundingClientRect(), last = i === steps.length - 1;
    card = h('div', { class: 'coach' }, h('h4', null, t), h('p', null, txt), h('div', { class: 'row' }, h('span', { class: 'dim' }, `${i + 1} of ${steps.length}`), h('span', { class: 'row' }, h('button', { class: 'ghost', onclick: end }, 'Skip'), h('button', { class: 'gold', onclick: () => { if (last) end(); else { i++; show(); } } }, last ? 'Got it' : 'Next'))), h('div', { class: 'pt' }));
    document.body.append(card); const cr = card.getBoundingClientRect(), pt = card.querySelector('.pt'); let x, y;
    if (side === 'right') { x = tr.right + 14; y = tr.top + 90; pt.style.cssText = 'left:-6px;top:24px'; } else if (side === 'left') { x = tr.left - cr.width - 14; y = tr.top + 90; pt.style.cssText = 'right:-6px;top:24px'; }
    else if (side === 'top') { x = tr.left + 40; y = tr.top - cr.height - 14; pt.style.cssText = 'left:40px;bottom:-6px'; } else { x = innerWidth - cr.width - 14; y = tr.bottom + 14; pt.style.cssText = 'right:60px;top:-6px'; }
    card.style.left = clamp(x, 8, innerWidth - cr.width - 8) + 'px'; card.style.top = clamp(y, 8, innerHeight - cr.height - 8) + 'px'; };
  const end = () => { card && card.remove(); };
  show();
}
