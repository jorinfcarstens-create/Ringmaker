// Bedienoberfläche: Ringe (Übersicht), Editor, Stapel, Stilbuch.
import { DEFAULTS, normalize, profileAt, sizeToDiameter, sizeToUS, borderOk } from './ring.js';
import { MATERIALS, MATERIAL_GROUPS, FINISHES, FORMS, PROFILES, PATTERNS, FACES, PATHS, CLOSURES, ENDS, OUTLINES, CONTOURS, ZONES, INLAYS, STONE_SHAPES, STONE_CUTS, STONE_LAYOUTS, SETTINGS } from './catalog.js';
import { STONE_COLORS, stoneOutline } from './gems.js';
import { FONTS } from './text.js';
import { Viewer, viewFor } from './viewer.js';
import { db, persist, saveRing, deleteRing, getRing, deliver, ringFile, backupFile, parseImport, stlFile } from './store.js';
import { ERAS, STYLES, PRINT_NOTES } from './handbook.js';
import { BEVELS, PLATE_PATTERNS } from './slab.js';
import { TRIMS } from './trim.js';
import { PIERCES } from './pierce.js';
import { TEMPLATES, findTemplate } from './templates.js';
import { FEAT_KINDS, FEAT_LAYOUTS, FEAT_GROUPS, FEAT_DIRS, newFeat, rangeOf, featAngles, iconPath } from './motifs.js';

const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
};
const fmt = (v, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const labels = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.label || v]));

// ---------------------------------------------------- Meldungen und Blätter
let toastTimer;
function toast(msg, actionLabel, fn) {
  const t = $('#toast');
  t.replaceChildren(h('span', {}, msg), actionLabel ? h('button', { type: 'button', onclick: () => { t.hidden = true; fn(); } }, actionLabel) : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, actionLabel ? 6000 : 2400);
}
function sheet(...content) {
  $('#sheet-body').replaceChildren(...content.flat(Infinity).filter(Boolean));
  $('#sheet').hidden = false;
  $('.sheet').scrollTop = 0;
}
const closeSheet = () => { document.activeElement?.blur?.(); $('#sheet').hidden = true; };
$('#sheet').addEventListener('click', (e) => { if (e.target.hasAttribute('data-close')) closeSheet(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
const action = (label, fn, cls = '') => h('button', { class: 'row ' + cls, type: 'button', onclick: () => { closeSheet(); fn && fn(); } }, label);
const store = () => { const ok = persist(); if (!ok) toast('Speichern nicht möglich, der Speicher ist voll oder gesperrt'); return ok; };

// ---------------------------------------------------- 3D-Ansichten und Vorschaubilder
let viewer, stackViewer;
try { viewer = new Viewer($('#edit-stage')); } catch (e) {
  $('#edit-stage').append(h('div', { class: 'stage-empty' }, 'Die 3D-Ansicht konnte nicht gestartet werden. Bitte die App neu laden.'));
}
const thumbs = new Map();
let queue = [], pumping = false;
function thumb(key, params, opts = {}) {
  const img = h('img', { alt: '' });
  if (thumbs.has(key)) img.src = thumbs.get(key);
  else { queue[opts.first ? 'unshift' : 'push']({ key, params, opts, img }); pump(); }
  return h('span', { class: 'thumb' }, img);
}
function pump() {
  if (pumping || !viewer) return;
  pumping = true;
  const step = () => {
    queue = queue.filter((j) => j.img.isConnected || !j.seen); // Bilder verlassener Seiten nicht mehr rechnen
    const job = queue.shift();
    if (!job) { pumping = false; return; }
    if (!job.img.isConnected && !job.seen) { job.seen = true; queue.push(job); setTimeout(step, 30); return; }
    try {
      if (!thumbs.has(job.key)) thumbs.set(job.key, viewer.snapshot(job.params, job.opts.size || 300, job.opts));
      job.img.src = thumbs.get(job.key);
    } catch (e) { console.error(e); }
    setTimeout(step, 12);
  };
  setTimeout(step, 20);
}
const ringKey = (r) => r.id + ':' + r.updated;

// Kleine Bilder für Auswahlkacheln: ein silberner Musterring je Möglichkeit
const SAMPLE = { ...DEFAULTS, material: 'silver', width: 8, thickness: 1.9, profile: 'flat', crown: 0.3, patina: 0.45 };
const sample = (group, val, extra, opts = {}) => thumb(`opt:${group}:${val}`, { ...SAMPLE, ...extra }, { size: 176, quality: 'light', shadow: false, dir: [0.35, 0.95, 0.75], zoom: 1.18, ...opts });

// ============================================================= Editor
const cur = { id: null, name: '', params: normalize(DEFAULTS), cat: 'form', sub: {}, slot: 0, pick: false, stats: null, fresh: false, start: '', open: true };
const hist = { list: [], i: -1, timer: 0 };

const SVG = (d) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const CATS = {
  form: { label: 'Form', icon: '<circle cx="12" cy="14" r="6.5"/><path d="M8 8.500V4h8v4.500"/>' },
  band: { label: 'Band', icon: '<path d="M3 9c2 3.500 16 3.500 18 0v6c-2 3.500-16 3.500-18 0z"/>' },
  stone: { label: 'Steine', icon: '<path d="M7 5h10l4 5-9 9.500L3 10zM3 10h18M9 10l3 9.500L15 10l-2-5h-2z"/>' },
  decor: { label: 'Zier', icon: '<path d="M4 19c0-9 5-14 11-14 3 0 5 2 5 4.500S18 14 15.800 14 12 12.500 12 11s1.200-2.500 2.600-2.500"/><path d="M4.500 14c3 0 5 1.500 6 4"/>' },
  text: { label: 'Gravur', icon: '<path d="M5 19L10.500 5h1L17 19M7 14.500h8M20 19h.01"/>' },
  metal: { label: 'Metall', icon: '<path d="M12 3.500c4 4.500 6 7.300 6 10.200A6 6 0 0 1 6 13.700C6 10.800 8 8 12 3.500z"/><path d="M9.500 14.500a2.600 2.600 0 0 0 2 2.300"/>' },
};
const SUBS = {
  form: (p) => [['base', 'Grundform'], (p.form === 'slab' || p.form === 'signet') && ['plate', 'Platte'], ['outline', 'Umriss']],
  band: () => [['size', 'Größe'], ['profile', 'Profil'], ['path', 'Verlauf'], ['ends', 'Öffnung']],
  stone: (p) => (p.stones === 'none' ? [['layout', 'Anordnung']] : [['layout', 'Anordnung'], ['shape', 'Stein'], ['color', 'Farbe'], ['setting', 'Fassung']]),
  decor: () => [['pattern', 'Muster'], ['trim', 'Ränder'], ['pierce', 'Durchbruch'], ['motifs', 'Motive']],
  text: () => [['text', 'Gravur']],
  metal: () => [['metal', 'Farbe'], ['finish', 'Oberfläche'], ['two', 'Zweifarbig']],
};
const subOf = () => { const list = SUBS[cur.cat](cur.params).filter(Boolean); return list.some(([k]) => k === cur.sub[cur.cat]) ? cur.sub[cur.cat] : list[0][0]; };

let rafPending = false, saveTimer, refineTimer, pendingRefit = false, pendingLight = true;
// light = während des Ziehens an einem Regler: grobes Netz sofort, feines kurz danach
function changed({ refit = false, rerender = false, light = false } = {}) {
  pendingRefit = pendingRefit || refit;
  pendingLight = pendingLight && light;
  if (!rafPending) {
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      const l = pendingLight, r = pendingRefit;
      pendingLight = true; pendingRefit = false;
      redraw(r, l ? 'light' : 'preview');
      clearTimeout(refineTimer);
      if (l) refineTimer = setTimeout(() => redraw(false, 'preview'), 260);
    });
  }
  if (rerender) renderPanel(true);
  clearTimeout(hist.timer);
  hist.timer = setTimeout(remember, 350);
  scheduleSave();
}
function redraw(refit, quality = 'preview') {
  if (!viewer || $('#view-edit').hidden) return;
  cur.stats = viewer.setRing(cur.params, { refit, quality });
  renderStats();
}
const scheduleSave = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 450); };
function save() {
  clearTimeout(saveTimer);
  if (!cur.id) return;
  const r = getRing(cur.id);
  if (r && r.name === cur.name && JSON.stringify(r.params) === JSON.stringify(cur.params)) return;
  cur.fresh = false;
  saveRing({ id: cur.id, name: cur.name, params: cur.params });
  store();
}

// ---- Rückgängig / Wiederholen
function remember() {
  clearTimeout(hist.timer);
  const s = JSON.stringify(cur.params);
  if (s === hist.list[hist.i]) return;
  hist.list = hist.list.slice(Math.max(0, hist.i - 80), hist.i + 1); hist.list.push(s); hist.i = hist.list.length - 1;
  histButtons();
}
function histButtons() { $('#btn-undo').disabled = hist.i <= 0; $('#btn-redo').disabled = hist.i >= hist.list.length - 1; }
function travel(d) {
  remember();
  if (!hist.list[hist.i + d]) return;
  hist.i += d;
  cur.params = normalize(JSON.parse(hist.list[hist.i]));
  cur.pick = false;
  histButtons(); renderPanel(true); redraw(false); scheduleSave();
}
$('#btn-undo').addEventListener('click', () => travel(-1));
$('#btn-redo').addEventListener('click', () => travel(1));

function openEditor(id, { fresh = false, keep = false } = {}) {
  const r = getRing(id);
  if (!r) return go('rings');
  Object.assign(cur, { id, name: r.name, params: normalize(r.params), fresh, slot: 0, pick: false, open: true });
  if (!keep) { cur.cat = 'form'; cur.sub = {}; }
  cur.start = JSON.stringify(cur.params);
  hist.list = [cur.start]; hist.i = 0; histButtons();
  $('#ring-name').textContent = cur.name;
  go('edit');
  setLook(0);
  renderCats(); renderPanel();
  layoutStage();
  redraw(true);
}
function createRing(name, params) {
  let n = name, k = 2;
  while (db.rings.some((r) => r.name === n)) n = `${name} ${k++}`;
  const r = saveRing({ name: n, params: normalize({ ...DEFAULTS, ...params }) });
  store();
  openEditor(r.id, { fresh: true });
}
function leaveEditor() {
  remember(); save();
  clearTimeout(refineTimer);
  if (cur.fresh) { // nur angeschaut, nichts geändert: keine Karteileiche hinterlassen
    deleteRing(cur.id);
    cur.id = null;
    return go('new');
  }
  go('rings');
}
$('#btn-back').addEventListener('click', leaveEditor);

// ---- Bühne
const LOOKS = [['Schräg', null], ['Oben', [0.05, 1, 0.32]], ['Vorn', [0, 0.06, 1]], ['Seite', [1, 0.42, 0.12]]];
let look = 0;
function setLook(i) { look = i % LOOKS.length; $('#look-label').textContent = LOOKS[look][0]; $('#btn-look').setAttribute('aria-label', 'Ansicht wechseln, jetzt ' + LOOKS[look][0]); viewer?.resetCamera(LOOKS[look][1] || viewFor(cur.params)); }
$('#btn-look').addEventListener('click', () => setLook(look + 1));
if (viewer) viewer.onUserStart = () => { $('#look-label').textContent = 'Ansicht'; look = -1; };
function layoutStage() {
  const stage = $('#edit-stage');
  if (!viewer || !stage.clientHeight) return;
  viewer.resize();
  viewer.setInsets($('.stage-top', stage).offsetHeight - 6, 46);
}
const weight = () => cur.stats.volume / 1000 * (MATERIALS[cur.params.material] || MATERIALS.gold).density;
function renderStats() {
  const s = cur.stats, p = cur.params;
  if (!s) return;
  const thin = s.minWall < 0.8 ? h('span', { class: 'warn' }, `Dünn: ${fmt(s.minWall)} mm`) : null;
  $('#stats').replaceChildren(h('b', {}, 'Gr. ' + fmt(p.size, p.size % 1 ? 1 : 0)), h('span', {}, fmt(weight()) + ' g'), ...(thin ? [thin] : []));
  const n = $('#stone-list'); if (n) n.textContent = stoneList();
  const t = $('#stone-thin'); if (t) t.hidden = !(s.stones || []).some((x) => x.thin);
}
$('#stats').addEventListener('click', () => {
  const s = cur.stats, p = cur.params;
  if (!s) return;
  const row = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
  sheet(h('h2', {}, 'Maße'), h('dl', { class: 'facts' },
    row('Ringgröße', fmt(p.size, 1) + ' (Umfang in mm)'), row('Innendurchmesser', fmt(sizeToDiameter(p.size), 2) + ' mm'), row('US-Größe', fmt(Math.max(0, sizeToUS(p.size)))),
    row('Außenmaß', fmt(s.outerDiameter) + ' mm'), row('Gesamtbreite', fmt(s.axialWidth) + ' mm'), row('Dünnste Stelle', fmt(s.minWall, 2) + ' mm'),
    row('Gewicht', `etwa ${fmt(weight())} g in ${(MATERIALS[p.material] || MATERIALS.gold).label}`), s.stones?.length ? row('Steine', stoneList()) : ''),
  s.minWall < 0.8 ? h('p', { class: 'note' }, 'Unter 0,8 mm wird das Metall leicht biegsam oder bricht beim Druck. Mehr Stärke unter „Band“ hilft.') : null,
  h('div', { class: 'rows' }, action('Fertig')));
});

// ---- Menü des Rings
$('#ring-name').addEventListener('click', renameSheet);
function renameSheet() {
  const input = h('input', { class: 'text-input', id: 'f-name', type: 'text', maxlength: 60, value: cur.name, autocomplete: 'off', 'aria-label': 'Name des Rings', enterkeyhint: 'done' });
  const done = () => { cur.name = input.value.trim() || cur.name; $('#ring-name').textContent = cur.name; closeSheet(); save(); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); });
  sheet(h('h2', {}, 'Name'), input, h('button', { class: 'btn', type: 'button', onclick: done }, 'Übernehmen'));
  input.focus(); input.select();
}
$('#btn-more').addEventListener('click', () => {
  remember(); save();
  sheet(h('h2', {}, cur.name), h('p', {}, 'Änderungen werden automatisch gespeichert.'), h('div', { class: 'rows' },
    action('Sichern oder teilen', () => exportSheet(cur.name, cur.params)),
    action('Umbenennen', renameSheet),
    action('Als Kopie weiterbauen', () => { const p = cur.params; cur.fresh = false; createRing(cur.name.replace(/ \d+$/, ''), p); cur.fresh = false; toast('Du arbeitest jetzt an der Kopie'); }),
    action('Zum Stapel hinzufügen', () => { cur.fresh = false; addToStack(cur.id); }),
    JSON.stringify(cur.params) !== cur.start ? action('Alle Änderungen zurücknehmen', () => { cur.params = normalize(JSON.parse(cur.start)); cur.pick = false; remember(); renderPanel(); redraw(true); scheduleSave(); }) : null,
    action('Löschen', () => { const id = cur.id; cur.id = null; go('rings'); removeRing(id); }, 'danger')));
});

// ---- Bausteine der Bedienfelder
let tgt = null; // Zielobjekt der Bausteine (sonst die Ringparameter), z. B. ein Motiv
function slider(key, label, min, max, step, unit = 'mm', digits = 1, extra) {
  const p = tgt || cur.params, id = 'f-' + key;
  const out = h('output', { for: id });
  const input = h('input', { type: 'range', min, max, step, value: p[key], id, 'aria-label': label });
  const show = () => {
    out.replaceChildren(fmt(p[key], digits) + (unit ? ' ' + unit : ''), extra ? h('small', {}, extra(p[key])) : '');
    input.style.setProperty('--fill', (100 * (p[key] - min) / (max - min)) + '%');
  };
  const set = (v, light) => { p[key] = Math.min(max, Math.max(min, Number(v))); show(); changed({ light }); };
  input.addEventListener('input', () => set(input.value, true));
  const nudge = (d) => { const v = Math.round((p[key] + d * step) / step) * step; input.value = v; set(Number(input.value), false); };
  show();
  return h('div', { class: 'field' },
    h('div', { class: 'field-head' }, h('label', { for: id }, label), out),
    h('div', { class: 'slide' },
      h('button', { type: 'button', class: 'step', 'aria-label': label + ' verringern', onclick: () => nudge(-1) }, '−'), input,
      h('button', { type: 'button', class: 'step', 'aria-label': label + ' erhöhen', onclick: () => nudge(1) }, '+')));
}
// Auswahlstreifen: seitlich wischbar, ab elf Einträgen zweizeilig
function pick(key, label, options, { pic, refit = false, wide = false, after } = {}) {
  const p = tgt || cur.params, n = Object.keys(options).length;
  const wrap = h('div', { class: 'strip' + (pic ? ' tiles' : '') + (pic && n > 10 ? ' two' : '') + (wide ? ' wide' : ''), role: 'group', 'aria-label': label, 'data-key': key });
  for (const [val, text] of Object.entries(options)) {
    wrap.append(h('button', {
      class: pic ? 'tile' : 'chip', type: 'button', 'aria-pressed': String(String(p[key]) === val),
      onclick: () => { if (String(p[key]) === val) return; p[key] = typeof p[key] === 'number' ? Number(val) : val; after && after(val); changed({ rerender: true, refit }); },
    }, pic ? pic(val) : null, h('span', {}, text)));
  }
  return h('div', { class: 'field' }, label ? h('div', { class: 'field-head' }, h('span', {}, label)) : null, wrap);
}
const toggle = (key, label, fn) => h('label', { class: 'switch' }, h('span', {}, label),
  h('input', { type: 'checkbox', role: 'switch', id: 'f-' + key, checked: cur.params[key], onchange: (e) => { cur.params[key] = e.target.checked; changed({ rerender: !!fn }); fn && fn(); } }));
function textField(key, label, placeholder, max = 40) {
  const p = cur.params;
  let t;
  return h('div', { class: 'field' }, h('div', { class: 'field-head' }, h('label', { for: 'f-' + key }, label)),
    h('input', {
      class: 'text-input', type: 'text', id: 'f-' + key, maxlength: max, placeholder, value: p[key], autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done',
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
      oninput: (e) => { const had = !!(p.textOuter || p.textInner || p.textTable); p[key] = e.target.value; clearTimeout(t); t = setTimeout(() => { changed(); if (had !== !!(p.textOuter || p.textInner || p.textTable)) $('#text-style').replaceChildren(...textStyle()); }, 180); },
    }));
}
const hint = (t) => h('p', { class: 'hint' }, t);
const note = (t, label, fn) => h('div', { class: 'note' }, h('span', {}, t), label ? h('button', { type: 'button', class: 'chip', onclick: fn }, label) : null);

const svgNS = 'http://www.w3.org/2000/svg';
function svg(viewBox, d, cls) {
  const s = document.createElementNS(svgNS, 'svg');
  s.setAttribute('viewBox', viewBox); s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', d); path.setAttribute('fill-rule', 'evenodd');
  s.append(path);
  return s;
}
// Querschnitt-Symbol direkt aus der echten Profilfunktion
function profileIcon(type) {
  const w = 3, t = 2.2, n = 40, pts = [];
  for (let i = 0; i <= n; i++) { const x = w * Math.sin((-1 + 2 * i / n) * Math.PI / 2); pts.push([x, profileAt(type, x, w, t, 0.8, 0.3)[0]]); }
  for (let i = n; i >= 0; i--) { const x = w * Math.sin((-1 + 2 * i / n) * Math.PI / 2); pts.push([x, profileAt(type, x, w, t, 0.8, 0.3)[1]]); }
  return svg('0 0 7 3.8', pts.map(([x, y], i) => (i ? 'L' : 'M') + (x + 3.5).toFixed(2) + ' ' + (3 - y).toFixed(2)).join('') + 'Z');
}
const ICONS = {
  straight: 'M4 15h36', wave: 'M3 15c5-9 8-9 13 0s8 9 13 0 8-9 12 0', zigzag: 'M3 20l8-10 8 10 8-10 8 10 6-8', vee: 'M4 8l18 14L40 8',
  closed: 'M22 15m-11 0a11 11 0 1 0 22 0a11 11 0 1 0-22 0', open: 'M27 5.2A11 11 0 1 1 17 5.2', spiral: 'M8 9c8-5 22-5 28 0M8 15c8-5 22-5 28 0M8 21c8-5 22-5 28 0',
  round: 'M22 15m-11 0a11 11 0 1 0 22 0a11 11 0 1 0-22 0', poly: 'M17 4h10l7 7v8l-7 7H17l-7-7v-8Z',
  none: 'M4 9h36M4 21h36', scallop: 'M4 10q4-5 8 0t8 0 8 0 8 0M4 20q4 5 8 0t8 0 8 0 8 0', crown: 'M4 11l4.5-6 4.5 6 4.5-6 4.5 6 4.5-6 4.5 6 4.5-6 4.5 6M4 21h36',
  straightwall: 'M10 26V6h24v20M10 16a12 11 0 0 0 24 0', block: 'M13 13V5h18v8M22 18m-10 0a10 9 0 1 0 20 0a10 9 0 1 0-20 0',
};
const icon = (k) => svg('0 0 44 30', ICONS[k], 'line');
const MOD_ICONS = {
  pinch: 'M3 7h11c5 0 5 4 8 4s3-4 8-4h11M3 23h11c5 0 5-4 8-4s3 4 8 4h11',
  pinchribs: 'M3 7h11c5 0 5 4 8 4s3-4 8-4h11M3 23h11c5 0 5-4 8-4s3 4 8 4h11M19 12.5v5M22 12.5v5M25 12.5v5',
  ribs: 'M3 8h38M3 22h38M11 8v14M16 8v14M21 8v14M26 8v14M31 8v14',
  widen: 'M3 11h11c5 0 5-5 8-5s3 5 8 5h11M3 19h11c5 0 5 5 8 5s3-5 8-5h11',
  bulge: 'M3 22h11c4 0 4-12 8-12s4 12 8 12h11M3 26h38',
  bamboo: 'M3 10h8l2 3 2-3h2c1-3 7-3 8 0h2l2 3 2-3h8M3 20h8l2-3 2 3h2c1 3 7 3 8 0h2l2-3 2 3h8',
  bump: 'M3 11h11c5 0 5-5 8-5s3 5 8 5h11M3 21h11c5 0 5-5 8-5s3 5 8 5h11',
  twist: 'M3 9h9c8 0 12 12 20 12h9M3 21h9c8 0 12-12 20-12h9',
};
const featIcon = (type) => svg('0 0 44 30', FEAT_KINDS[type].cls === 'add' ? iconPath(type) : MOD_ICONS[type], 'line');
function stoneIcon(shape) {
  const sz = STONE_SHAPES[shape].sizes[2], l = Array.isArray(sz) ? sz[0] : sz, w = Array.isArray(sz) ? sz[1] : sz;
  const k = 24 / l, pts = stoneOutline(shape, l / 2 * k, w / 2 * k, 0, 48);
  return svg('0 0 44 30', pts.map(([x, z], i) => (i ? 'L' : 'M') + (22 + z).toFixed(1) + ' ' + (15 - x).toFixed(1)).join('') + 'Z');
}
const sizeLabel = (v) => (Array.isArray(v) ? `${fmt(v[0], v[0] % 1 ? 1 : 0)} × ${fmt(v[1], v[1] % 1 ? 1 : 0)}` : `${fmt(v, v % 1 ? 1 : 0)} mm`);
function stoneList() {
  const p = cur.params, n = cur.stats?.stones?.length || 0;
  if (!n) return '';
  const size = p.stoneL === p.stoneW ? sizeLabel(p.stoneL) : sizeLabel([p.stoneL, p.stoneW]) + ' mm';
  const small = p.stones === 'trio' ? ` und 2 kleinere mit etwa ${fmt(p.stoneL * 0.62)} mm` : '';
  return `${p.stones === 'trio' ? 1 : n} × ${STONE_SHAPES[p.stoneShape].label} ${size}, ${STONE_COLORS[p.stoneColor].label}, ${STONE_CUTS[p.stoneCut].label.toLowerCase()}${small}`;
}
const swatch = (color, cls = '') => h('span', { class: 'swatch ' + cls, style: `--c:${hex(color)}` });
const matPic = (k) => swatch(MATERIALS[k].color, MATERIALS[k].metal ? '' : 'dull');
const matOptions = (keys) => Object.fromEntries(keys.map((k) => [k, MATERIALS[k].label + (MATERIALS[k].note ? ' ' + MATERIALS[k].note : '')]));

// ---- Navigation im Editor
function renderCats() {
  $('#cats').replaceChildren(...Object.entries(CATS).map(([id, c]) => h('button', {
    type: 'button', 'aria-pressed': String(cur.open && cur.cat === id),
    onclick: () => { // erneutes Tippen klappt die Regler weg: der Ring füllt den Bildschirm
      if (cur.cat === id) cur.open = !cur.open; else { cur.cat = id; cur.open = true; }
      cur.pick = false; renderCats(); renderPanel(); layoutStage();
    },
  }, SVG(c.icon), h('span', {}, c.label))));
  $('#panel').hidden = !cur.open;
}
function renderPanel(keepScroll = false) {
  const p = cur.params, sub = subOf(), list = SUBS[cur.cat](p).filter(Boolean), box = $('#controls');
  $('#subtabs').hidden = list.length < 2;
  $('#subtabs').replaceChildren(...list.map(([k, label]) => h('button', {
    type: 'button', role: 'tab', 'aria-selected': String(k === sub), onclick: () => { cur.sub[cur.cat] = k; cur.pick = false; renderPanel(); },
  }, label)));
  const top = box.scrollTop, strips = new Map([...box.querySelectorAll('.strip')].map((s) => [s.dataset.key, s.scrollLeft]));
  box.replaceChildren(...PANELS[cur.cat](p, sub).flat(Infinity).filter(Boolean));
  box.scrollTop = keepScroll ? top : 0;
  for (const s of box.querySelectorAll('.strip')) {
    if (keepScroll && strips.has(s.dataset.key)) { s.scrollLeft = strips.get(s.dataset.key); continue; }
    const on = s.querySelector('[aria-pressed="true"]'); // gewählte Kachel ins Bild rücken
    if (on && on.offsetLeft + on.offsetWidth > s.clientWidth) s.scrollLeft = on.offsetLeft - s.clientWidth / 2 + on.offsetWidth / 2;
  }
}

// Bordüre und Durchbruch brauchen ein durchgehendes Band
function needsBand() {
  if (borderOk(cur.params)) return null;
  return note('Das geht nur auf einem durchgehenden Band ohne Kopf, Spirale, Drehung oder Zackenkante.', 'Ring anpassen', () => {
    const p = cur.params;
    if (p.form !== 'band' && p.form !== 'taper') { p.form = 'taper'; p.taperWidth = Math.max(p.width + 3, 9); }
    if (p.closure === 'spiral') p.closure = 'closed';
    Object.assign(p, { twist: 0, outline: 'round', contour: 'none' });
    changed({ rerender: true, refit: true });
  });
}
// Schmale Bänder bieten keinen Platz für Bordüren und Durchbrüche
function makeRoom(min) {
  const p = cur.params;
  if (p.form === 'taper') p.taperWidth = Math.max(p.taperWidth, min + 2); else p.width = Math.max(p.width, min);
}

const FORM_SAMPLE = {
  band: { width: 5, profile: 'd', crown: 0.8 }, taper: { form: 'taper', width: 3, taperWidth: 9, profile: 'd' }, slab: { form: 'slab', width: 5, faceAlong: 7, slabH: 1.4, profile: 'd' },
  signet: { form: 'signet', width: 4.5, profile: 'd' }, bombe: { form: 'bombe', width: 4, profile: 'd', headHeight: 4.5 },
};
const PANELS = {
  form(p, sub) {
    if (sub === 'base') return [
      pick('form', '', labels(FORMS), { pic: (k) => sample('form', k, FORM_SAMPLE[k], { dir: [0.45, 0.4, 1], zoom: 1 }), refit: true, wide: true, after: (v) => { if (v !== 'band' && p.closure === 'spiral') p.closure = 'closed'; } }),
      hint(FORMS[p.form].hint + '.'),
      p.form === 'taper' && [slider('taperWidth', 'Breite oben', 2, 18, 0.1), slider('taperThickness', 'Stärke oben', 1, 6, 0.1)],
      p.form === 'slab' && [
        pick('slabSides', 'Seiten', { straight: 'Gerade hoch', block: 'Aufgesetzter Block' }, { refit: true }),
        p.slabSides === 'straight' ? slider('slabFlare', 'Plattenbreite', 0.7, 1.2, 0.01, '', 2, (v) => (Math.abs(v - 1) < 0.005 ? 'senkrecht' : v < 1 ? 'läuft zusammen' : 'läuft auseinander')) : slider('faceAcross', 'Plattenbreite', 6, 22, 0.5),
        slider('faceAlong', 'Plattentiefe', 4, 20, 0.5), slider('slabH', 'Höhe über dem Band', 0.5, 5, 0.1), slider('shoulder', 'Übergang zum Band', 0, 14, 0.5)],
      (p.form === 'signet' || p.form === 'bombe') && [
        pick('faceShape', 'Form des Kopfes', p.form === 'signet' ? FACES : { oval: 'Oval', navette: 'Navette' }),
        slider('faceAcross', 'Kopfbreite', 7, 24, 0.5), slider('faceAlong', 'Kopftiefe', 6, 22, 0.5), slider('headHeight', 'Kopfhöhe', 2, 8, 0.1)],
      p.form === 'band' && [slider('width', 'Breite', 1.2, 14, 0.1), slider('thickness', 'Stärke', 0.9, 4.5, 0.1)],
    ];
    if (sub === 'plate') {
      const go = () => { cur.cat = 'text'; renderCats(); renderPanel(); };
      if (p.form === 'signet') return [note('Auf die Platte kommen Initialen oder ein kurzes Wort.', 'Zur Gravur', go)];
      return [
        pick('bevel', 'Kante', labels(BEVELS), { pic: (k) => sample('bevel', k, { form: 'slab', faceAlong: 11, width: 5, slabH: 1.8, profile: 'd', bevel: k, bevelSize: 1.1 }) }), hint(BEVELS[p.bevel].hint + '.'),
        p.bevel !== 'none' && slider('bevelSize', 'Ausprägung', 0.2, 2.5, 0.05, 'mm', 2), slider('slabR', 'Runde Ecken', 0, 5, 0.1),
        pick('platePat', 'Muster', labels(PLATE_PATTERNS), { pic: (k) => sample('plate', k, { form: 'slab', faceAlong: 13, width: 5, slabH: 1.4, profile: 'd', platePat: k, plateDepth: 0.35 }) }),
        p.platePat !== 'none' && [slider('plateDepth', 'Tiefe', 0.05, 0.5, 0.01, 'mm', 2), slider('plateScale', 'Musterweite', 0.5, 2.5, 0.05, '', 2), PLATE_PATTERNS[p.platePat].count && slider('plateCount', PLATE_PATTERNS[p.platePat].count, 1, 4, 1, '', 0)],
        note('Initialen für die Platte findest du unter Gravur.', 'Zur Gravur', go),
      ];
    }
    return [
      pick('outline', 'Von vorn gesehen', OUTLINES, { pic: icon }),
      p.outline === 'poly' && [slider('outlineSides', 'Ecken', 3, 12, 1, '', 0), slider('outlineSoft', 'Eckenrundung', 0, 1, 0.05, '', 2)],
      pick('contour', 'Bandkanten', CONTOURS, { pic: icon }),
      p.contour !== 'none' && [slider('contourAmp', p.contour === 'crown' ? 'Höhe der Zacken' : 'Tiefe der Bögen', 0.2, 2.5, 0.1), slider('contourCount', p.contour === 'crown' ? 'Zacken' : 'Bögen', 4, 36, 1, '', 0)],
    ];
  },
  band(p, sub) {
    if (sub === 'size') return [
      slider('size', 'Ringgröße', 40, 76, 0.5, '', 1, (v) => 'Ø ' + fmt(sizeToDiameter(v)) + ' mm'),
      slider('width', p.form === 'band' ? 'Breite' : 'Breite unten', 1.2, 14, 0.1), slider('thickness', p.form === 'band' ? 'Stärke' : 'Stärke unten', 0.9, 4.5, 0.1),
      hint('Größe messen: Papierstreifen um den Finger legen, Länge in Millimetern ablesen. Das ist die Ringgröße.')];
    if (sub === 'profile') {
      const pr = PROFILES[p.profile];
      return [pick('profile', 'Querschnitt', labels(PROFILES), { pic: profileIcon }), hint(pr.hint + '.'), pr.crown && slider('crown', pr.crown, 0, 1, 0.05, '', 2), pr.edge && slider('edge', 'Kantenrundung', 0, 1, 0.05, 'mm', 2)];
    }
    if (sub === 'path') return [
      pick('path', 'Lauf um den Finger', labels(PATHS), { pic: icon }),
      (p.path === 'wave' || p.path === 'zigzag') && [slider('waveAmp', 'Ausschlag', 0.2, 3.5, 0.1), slider('waveCount', p.path === 'wave' ? 'Wellen' : 'Zacken', 1, 10, 1, '', 0)],
      p.path === 'vee' && [slider('veeDepth', 'Tiefe der Spitze', 0.5, 7, 0.1), slider('veeSpread', 'Öffnung', 0.2, 1.1, 0.05, '', 2)],
      p.form === 'band' || p.form === 'taper' ? slider('twist', 'Verdrehung', 0, 12, 1, '', 0, (v) => (v ? (v === 1 ? 'Umdrehung' : 'Umdrehungen') : '')) : null,
      p.twist > 0 && hint('Wirkt am stärksten mit kantigem Profil und gleicher Breite und Stärke.')];
    return [
      pick('closure', '', labels(CLOSURES), { pic: icon, refit: true, after: (v) => { if (v === 'spiral') p.form = 'band'; } }),
      p.closure !== 'closed' && [hint(CLOSURES[p.closure].hint + '.'),
        p.closure === 'open' ? slider('gap', 'Öffnung', 0.5, 12, 0.5) : [slider('turns', 'Windungen', 1.1, 4.5, 0.05, '', 2), slider('spiralPitch', 'Abstand', 0, 3, 0.1)],
        pick('endStyle', 'Enden', ENDS)]];
  },
  stone(p, sub) {
    if (sub === 'layout') return [
      pick('stones', '', labels(STONE_LAYOUTS), { pic: (k) => sample('stones', k, { width: 3, profile: 'd', stones: k, stoneL: 4.5, stoneW: 4.5, stoneColor: 'morganite', wall: 0.6 }, { dir: [0.2, 1, 0.55], zoom: 1 }), refit: true }),
      p.stones === 'none' ? hint('Der Ring bekommt passende Sitze, die Steine klebst du später ein.') : [
        (p.closure === 'spiral' || (p.twist > 0 && (p.form === 'band' || p.form === 'taper'))) && note('Auf Spiralen und verdrehten Bändern halten keine Fassungen.'),
        p.stones === 'row' && slider('stoneCount', 'Anzahl', 2, 13, 1, '', 0),
        p.stones !== 'solo' && slider('stoneGap', 'Abstand', 0, 4, 0.1),
        h('p', { class: 'note', id: 'stone-list' }, stoneList())]];
    if (sub === 'shape') {
      const sizes = STONE_SHAPES[p.stoneShape].sizes, two = (v) => (Array.isArray(v) ? v : [v, v]);
      const strip = h('div', { class: 'strip', role: 'group', 'aria-label': 'Größe', 'data-key': 'stoneSize' }, sizes.map((v) => {
        const [l, w] = two(v);
        return h('button', { class: 'chip', type: 'button', 'aria-pressed': String(Math.abs(p.stoneL - l) < 0.01 && Math.abs(p.stoneW - w) < 0.01), onclick: () => { p.stoneL = l; p.stoneW = w; changed({ rerender: true, refit: true }); } }, sizeLabel(v));
      }));
      return [
        pick('stoneShape', 'Form', labels(STONE_SHAPES), { pic: stoneIcon, refit: true, after: (v) => { // nächstliegendes handelsübliches Maß
          const best = STONE_SHAPES[v].sizes.map(two).sort((a, b) => Math.abs(a[0] - p.stoneL) - Math.abs(b[0] - p.stoneL))[0];
          [p.stoneL, p.stoneW] = best;
        } }),
        h('div', { class: 'field' }, h('div', { class: 'field-head' }, h('span', {}, 'Größe in mm')), strip),
        p.stoneShape !== 'round' && slider('stoneAngle', 'Drehung', 0, 345, 15, '°', 0),
        pick('stoneCut', 'Schliff', labels(STONE_CUTS)), hint(STONE_CUTS[p.stoneCut].hint + '.')];
    }
    if (sub === 'color') return [
      pick('stoneColor', '', labels(STONE_COLORS), { pic: (k) => swatch(STONE_COLORS[k].color, 'gem' + (STONE_COLORS[k].glow ? ' glow' : '')) }),
      STONE_COLORS[p.stoneColor].glow && p.stoneCut !== 'cab' && note('Der Schimmer zeigt sich bei glatt gewölbten Steinen.', 'Cabochon nehmen', () => { p.stoneCut = 'cab'; changed({ rerender: true }); })];
    const high = p.form === 'band' || p.form === 'taper';
    return [
      pick('setting', '', labels(SETTINGS), { pic: (k) => sample('setting', k, { width: 5, thickness: 2.6, profile: 'd', stones: 'solo', stoneL: 5, stoneW: 5, stoneColor: 'morganite', setting: k, collar: 1.8 }, { dir: [0.2, 0.7, 1], zoom: 1 }) }), hint(SETTINGS[p.setting].hint + '.'),
      p.setting !== 'flush' && [slider('collar', 'Höhe', 0, 4.5, 0.1), high && toggle('cupHigh', 'Hochgesetzt, damit Stapelringe darunter passen')],
      p.setting === 'cone' && slider('taper', 'Verjüngung', 0, 0.6, 0.02, '', 2),
      p.setting !== 'flush' && slider('wall', 'Randstärke', 0.4, 1.8, 0.05, 'mm', 2), slider('clearance', 'Spiel zum Stein', 0, 0.3, 0.01, 'mm', 2),
      h('p', { class: 'note', id: 'stone-thin', hidden: !(cur.stats?.stones || []).some((x) => x.thin) }, 'Das Band ist hier zu dünn für den Stein. Mehr Stärke geben oder „Zarge“ wählen.')];
  },
  decor(p, sub) {
    if (sub === 'pattern') {
      const pt = PATTERNS[p.pattern];
      return [
        pick('pattern', '', labels(PATTERNS), { pic: (k) => sample('pattern', k, { pattern: k, patternDepth: 0.35, patternCount: 3, width: k === 'rope' || k === 'beads' ? 4 : 8, profile: k === 'beads' || k === 'rope' ? 'round' : 'flat', thickness: k === 'beads' || k === 'rope' ? 3 : 1.9 }) }),
        p.pattern !== 'none' && !pt.noDepth && slider('patternDepth', p.pattern === 'milgrain' ? 'Korngröße' : 'Tiefe', 0.05, 0.6, 0.01, 'mm', 2),
        pt.count && slider('patternCount', pt.count, 1, 6, 1, '', 0), pt.scale && slider('patternScale', 'Dichte', 0.5, 2.2, 0.05, '', 2),
        p.pattern !== 'none' && !pt.noZone && pick('patternZone', 'Bereich', ZONES),
        p.pattern !== 'none' && !(p.form === 'band' || p.form === 'taper') && hint('Zum Kopf hin läuft das Muster aus.')];
    }
    if (sub === 'trim') return [
      p.trim !== 'none' && needsBand(),
      pick('trim', '', labels(TRIMS), { pic: (k) => sample('trim', k, { trim: k, width: 9, profile: 'd', trimWire: 1.4 }), after: (v) => { if (v !== 'none') makeRoom(v === 'ropewire' ? 8 : 5); } }),
      p.trim === 'none' ? hint('Drähte oder Kordeln entlang beider Kanten.') : [hint(TRIMS[p.trim].hint + '.'), slider('trimWire', 'Drahtstärke', 0.6, 2, 0.05, 'mm', 2), slider('patina', 'Schwärzung der Vertiefungen', 0, 1, 0.05, '', 2)]];
    if (sub === 'pierce') return [
      p.pierce !== 'none' && needsBand(),
      pick('pierce', '', labels(PIERCES), { pic: (k) => sample('pierce', k, { pierce: k, width: 10, thickness: 1.6, pierceSpan: 360, patina: 0.2 }), after: (v) => { if (v !== 'none') makeRoom(8); } }),
      p.pierce === 'none' ? hint('Schneidet ein Ornament durch das Band, der Rand bleibt stehen.') : [hint(PIERCES[p.pierce].hint + '.'),
        slider('pierceSpan', 'Bereich', 60, 360, 10, '°', 0, (v) => (v >= 350 ? 'rundum' : '')), slider('pierceWire', 'Stegbreite', 0.6, 2, 0.05, 'mm', 2), slider('pierceRim', 'Rand', 0.6, 3, 0.1),
        PIERCES[p.pierce].scale && slider('pierceScale', 'Dichte', 0.5, 2, 0.05, '', 2)]];
    return motifPanel(p);
  },
  text: (p) => [
    (p.form === 'signet' || p.form === 'slab') && textField('textTable', 'Auf der Platte', 'Initialen', 4),
    textField('textOuter', 'Außen auf dem Band', 'zum Beispiel CARPE DIEM'), textField('textInner', 'Innen', 'zum Beispiel Name und Datum'),
    h('div', { class: 'group', id: 'text-style' }, textStyle())],
  metal(p, sub) {
    const keys = Object.keys(MATERIALS);
    if (sub === 'metal') return MATERIAL_GROUPS.map((g) => pick('material', g, matOptions(keys.filter((k) => MATERIALS[k].group === g)), { pic: matPic }));
    if (sub === 'finish') return [pick('finish', 'Glanz', labels(FINISHES)), slider('patina', 'Schwärzung der Vertiefungen', 0, 1, 0.05, '', 2), slider('opacity', 'Deckkraft', 0.15, 1, 0.05, '', 2)];
    const head = !(p.form === 'band' || p.form === 'taper');
    return [
      pick('inlay', 'Wo sitzt das zweite Metall?', labels(Object.fromEntries(Object.entries(INLAYS).filter(([, v]) => !v.needsHead || head)))),
      p.inlay !== 'none' && [pick('material2', 'Zweites Metall', matOptions(keys.filter((k) => MATERIALS[k].metal)), { pic: matPic }),
        (p.inlay === 'center' || p.inlay === 'edges') && slider('inlayWidth', 'Breite des Streifens', 0.1, 0.9, 0.05, '', 2)]];
  },
};
function textStyle() {
  const p = cur.params;
  if (!(p.textOuter || p.textInner || p.textTable)) return [hint('Der Text wird wirklich ins Metall gearbeitet und ist auch im 3D-Druck da.')];
  return [pick('font', 'Schrift', labels(FONTS)), slider('textSize', 'Schriftgröße', 0.3, 0.9, 0.02, '', 2), slider('textDepth', 'Tiefe', 0.05, 0.5, 0.01, 'mm', 2), toggle('textRaised', 'Außentext erhaben statt vertieft')];
}

// ------------------------------------------------------------------ Motive
// Drehregler: zeigt den Ring von vorn (oben = Kopf) und erlaubt, Motive per Finger zu verschieben
function dial(f) {
  const el = document.createElementNS(svgNS, 'svg');
  el.setAttribute('viewBox', '0 0 150 150'); el.setAttribute('class', 'dial'); el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Position am Ring einstellen');
  const C = 75, R = 54;
  const mk = (tag, attrs, parent = el) => { const n = document.createElementNS(svgNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.append(n); return n; };
  const pt = (a, r = R) => [C + r * Math.sin(a), C - r * Math.cos(a)];
  const readout = h('output', {});
  const draw = () => {
    el.replaceChildren();
    mk('circle', { class: 'ring', cx: C, cy: C, r: R });
    const Rm = cur.params.size / (2 * Math.PI) + cur.params.thickness / 2, hl = (f.len / 2) / Rm;
    for (const o of featAngles(f)) {
      const pts = []; for (let k = 0; k <= 14; k++) pts.push(pt(o.ang - hl + 2 * hl * k / 14));
      mk('path', { class: 'arc', d: 'M' + pts.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') });
    }
    (cur.stats?.stones || []).forEach((st) => { const [x, y] = pt(st.a, R - 17); mk('path', { class: 'gem', d: `M${x} ${y - 4.5}l4 4.5-4 4.5-4-4.5z` }); });
    featAngles(f).forEach((o, i) => { const [x, y] = pt(o.ang); mk('circle', { class: 'dot', cx: x, cy: y, r: i ? 6.5 : 8.5 }); });
    mk('text', { x: C, y: 17, class: 'lbl' }).textContent = f.layout === 'around' ? '' : 'oben';
    readout.textContent = f.pos + '°';
  };
  let drag = false;
  const set = (e) => {
    const r = el.getBoundingClientRect();
    let deg = Math.round(Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180 / Math.PI / 5) * 5;
    if (f.layout === 'pair') deg = Math.max(5, Math.min(175, Math.abs(deg)));
    if (deg === -180) deg = 180;
    if (deg !== f.pos) { f.pos = deg; draw(); changed({ light: true }); }
  };
  el.addEventListener('pointerdown', (e) => { drag = true; el.setPointerCapture(e.pointerId); set(e); });
  el.addEventListener('pointermove', (e) => { if (drag) set(e); });
  el.addEventListener('pointerup', () => { drag = false; });
  el.addEventListener('pointercancel', () => { drag = false; });
  const nudge = (d) => { let v = f.pos + d; if (v > 180) v -= 360; if (v < -180) v += 360; if (f.layout === 'pair') v = Math.max(5, Math.min(175, v)); f.pos = v; draw(); changed({ light: true }); };
  draw();
  return h('div', { class: 'dial-wrap' }, el,
    h('div', { class: 'dial-side' },
      h('div', { class: 'field-head' }, h('span', {}, 'Position'), readout),
      h('div', { class: 'pair' }, h('button', { class: 'chip', type: 'button', 'aria-label': '5 Grad zurück', onclick: () => nudge(-5) }, '−5°'), h('button', { class: 'chip', type: 'button', 'aria-label': '5 Grad vor', onclick: () => nudge(5) }, '+5°')),
      hint('Punkt auf dem Kreis ziehen. Graue Rauten sind Steine.')));
}
function motifPanel(p) {
  const feats = p.feats, out = [];
  if (p.closure === 'spiral') return [note('Auf Spiralringen sind keine Motive möglich.')];
  if (cur.slot >= feats.length) cur.slot = Math.max(0, feats.length - 1);
  if (!feats.length) cur.pick = 'new';
  if (cur.pick) {
    out.push(hint(feats.length ? 'Welches Motiv soll es sein?' : 'Motive formen das Band oder sitzen als Zierrat darauf. Bis zu zwei lassen sich kombinieren.'));
    for (const [g, glabel] of Object.entries(FEAT_GROUPS)) out.push(h('div', { class: 'field' }, h('div', { class: 'field-head' }, h('span', {}, glabel)),
      h('div', { class: 'strip tiles', role: 'group', 'aria-label': glabel, 'data-key': 'feat-' + g }, Object.entries(FEAT_KINDS).filter(([, k]) => k.group === g).map(([type, k]) => h('button', {
        class: 'tile', type: 'button', onclick: () => {
          if (cur.pick === 'new') { feats.push(newFeat(type)); cur.slot = feats.length - 1; } else { const old = feats[cur.slot]; feats[cur.slot] = { ...newFeat(type), layout: old.layout, pos: old.pos, count: old.count }; }
          cur.pick = false; changed({}); renderPanel();
        },
      }, featIcon(type), h('span', {}, k.label))))));
    if (feats.length) out.push(h('button', { class: 'chip', type: 'button', onclick: () => { cur.pick = false; renderPanel(); } }, 'Abbrechen'));
    return out;
  }
  const f = feats[cur.slot], k = FEAT_KINDS[f.type];
  out.push(h('div', { class: 'strip', 'data-key': 'slots' }, feats.map((x, i) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(i === cur.slot), onclick: () => { cur.slot = i; renderPanel(); } }, FEAT_KINDS[x.type].label)),
    feats.length < 2 && h('button', { class: 'chip', type: 'button', onclick: () => { cur.pick = 'new'; renderPanel(); } }, '+ Zweites Motiv')));
  tgt = f;
  try {
    out.push(hint(k.hint + '.'), pick('layout', 'Anordnung', FEAT_LAYOUTS), dial(f));
    if (f.layout === 'around') out.push(slider('count', 'Anzahl', 2, 16, 1, '', 0));
    for (const [key, spec] of Object.entries(k.ctrl)) {
      if (key === 'dir') { out.push(pick('dir', 'Seite', FEAT_DIRS)); continue; }
      const r = rangeOf(f.type, key);
      out.push(slider(key, typeof spec === 'string' ? spec : spec.label, r.min, r.max, r.step, r.unit, r.digits));
    }
  } finally { tgt = null; }
  out.push(h('div', { class: 'pair' }, h('button', { class: 'chip', type: 'button', onclick: () => { cur.pick = 'change'; renderPanel(); } }, 'Motiv tauschen'),
    h('button', { class: 'chip danger', type: 'button', onclick: () => { feats.splice(cur.slot, 1); cur.slot = 0; changed({}); renderPanel(); } }, 'Entfernen')));
  return out;
}

// ------------------------------------------------------------------ Export
function exportSheet(name, params) {
  const run = (make, okMsg) => async () => {
    toast('Datei wird vorbereitet …');
    await new Promise((r) => setTimeout(r, 40));
    try { const f = make(); if (await deliver(f.blob, f.filename)) toast(okMsg); }
    catch (e) { toast('Das hat nicht geklappt. Bitte noch einmal versuchen.'); }
  };
  const image = () => {
    const bin = atob(viewer.snapshot(params, 1200).split(',')[1]), bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return { blob: new Blob([bytes], { type: 'image/png' }), filename: (name || 'Ring') + '.png' };
  };
  const row = (label, sub, fn) => h('button', { class: 'row', type: 'button', onclick: () => { closeSheet(); fn(); } }, h('span', {}, label, h('small', {}, sub)));
  sheet(h('h2', {}, 'Sichern oder teilen'), h('div', { class: 'rows' },
    row('Bild', 'Zum Verschicken und Zeigen (PNG)', run(image, 'Bild erstellt')),
    row('3D-Druck-Datei', 'Originalgröße in Millimetern, ohne Steine (STL)', run(() => stlFile(name, params), 'Druckdatei erstellt')),
    row('Ring-Datei', 'Zum Weitergeben, lässt sich wieder in Ringmaker öffnen', run(() => ringFile(name, params), 'Ring-Datei erstellt')),
    action('Abbrechen')));
}

// ============================================================ Meine Ringe
const metaLine = (p) => `Gr. ${fmt(p.size, p.size % 1 ? 1 : 0)}, ${MATERIALS[p.material]?.label || ''}`;
const byDate = () => [...db.rings].sort((a, b) => b.updated - a.updated);
const templateTile = (t) => h('button', { class: 'card', type: 'button', onclick: () => createRing(t.name, t.params) }, thumb('tpl:' + t.id, { ...DEFAULTS, ...t.params }), h('span', { class: 'card-name' }, t.name));
const templateGroups = () => TEMPLATES.map((g) => h('section', {}, h('h2', {}, g.group), h('div', { class: 'grid three' }, g.items.map(templateTile))));

function renderRings() {
  const box = $('#rings-body');
  if (!db.rings.length) {
    box.replaceChildren(h('p', { class: 'intro' }, 'Hier sammeln sich deine Entwürfe. Such dir für den ersten Ring einen Anfang aus, ändern kannst du danach alles.'), ...templateGroups());
    return;
  }
  box.replaceChildren(
    h('div', { class: 'grid' }, h('button', { class: 'card add', type: 'button', id: 'btn-new', onclick: () => go('new') }, h('span', { class: 'plus' }, SVG('<path d="M12 5v14M5 12h14"/>')), h('span', { class: 'card-name' }, 'Neuer Ring')),
      byDate().map((r) => h('div', { class: 'card-wrap' },
        h('button', { class: 'card', type: 'button', onclick: () => openEditor(r.id) }, thumb(ringKey(r), r.params), h('span', { class: 'card-name' }, r.name), h('span', { class: 'card-meta' }, metaLine(r.params))),
        h('button', { class: 'glass dots', type: 'button', 'aria-label': `Mehr zu ${r.name}`, onclick: () => ringSheet(r) }, SVG('<path d="M5 12h.01M12 12h.01M19 12h.01"/>'))))));
}
function ringSheet(r) {
  sheet(h('h2', {}, r.name), h('div', { class: 'rows' },
    action('Bearbeiten', () => openEditor(r.id)), action('Zum Stapel hinzufügen', () => addToStack(r.id)),
    action('Duplizieren', () => { saveRing({ name: r.name + ' Kopie', params: r.params }); store(); renderRings(); }),
    action('Sichern oder teilen', () => exportSheet(r.name, r.params)), action('Löschen', () => removeRing(r.id), 'danger')));
}
function removeRing(id) { // sofort löschen, dafür mit Rückgängig
  const rings = db.rings, stack = db.stack, r = getRing(id);
  if (!r) return;
  deleteRing(id); store(); renderRings();
  toast(`„${r.name}“ gelöscht`, 'Rückgängig', () => { if (!getRing(id)) db.rings = [r, ...db.rings]; if (stack.some((s) => s.id === id) && !db.stack.some((s) => s.id === id)) db.stack = stack.filter((s) => getRing(s.id)); store(); renderRings(); });
}
function addToStack(id) { db.stack.push({ id, flip: false, rot: 0 }); store(); toast('Im Stapel', 'Ansehen', () => { if (!$('#view-edit').hidden) { remember(); save(); } cur.sel = db.stack.length - 1; go('stack'); }); }
$('#btn-new-close').addEventListener('click', () => go('rings'));
$('#btn-rings-more').addEventListener('click', () => sheet(h('h2', {}, 'Sammlung'), h('p', {}, 'Deine Ringe liegen nur auf diesem Gerät. Eine Sicherung bewahrt sie als Datei auf.'), h('div', { class: 'rows' },
  db.rings.length ? action('Alle Ringe sichern', async () => { try { const f = backupFile(); if (await deliver(f.blob, f.filename)) toast('Sicherung erstellt'); } catch (e) { toast('Das hat nicht geklappt. Bitte noch einmal versuchen.'); } }) : null,
  action('Ring-Datei öffnen', () => $('#file-import').click()), action('Abbrechen'))));
$('#file-import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const list = parseImport(await file.text());
    list.reverse().forEach((r) => saveRing(r));
    store(); renderRings();
    toast(list.length === 1 ? `„${list[0].name}“ geöffnet` : `${list.length} Ringe geöffnet`);
  } catch (err) { toast('Das ist keine Ringmaker-Datei'); }
});

// =============================================================== Stapel
function drawStack() {
  const items = db.stack.map((s) => ({ ...getRing(s.id).params, _flip: s.flip, _rot: s.rot || 0 }));
  const info = stackViewer.setRings(items, { mode: db.stackMode, finger: true });
  $('#stack-stats').textContent = items.length && db.stackMode === 'stack' ? `Zusammen ${fmt(info.length)} mm breit` : '';
}
function renderStack() {
  if (!stackViewer) { try { stackViewer = new Viewer($('#stack-stage')); stackViewer.resetCamera([0.25, 0.9, 0.62]); } catch (e) { return; } }
  db.stack = db.stack.filter((s) => getRing(s.id));
  for (const b of $('#stack-mode').children) b.setAttribute('aria-pressed', String(b.dataset.mode === db.stackMode));
  $('#stack-mode').hidden = !db.stack.length;
  stackViewer.resize();
  stackViewer.setInsets(56, 30);
  drawStack();
  renderStackList();
}
let stackRaf = 0;
function renderStackList() {
  const box = $('#stack-panel'), n = db.stack.length;
  if (!(cur.sel < n)) cur.sel = 0;
  const empty = $('#stack-empty');
  empty.hidden = n > 0; empty.textContent = 'Kombiniere hier mehrere Ringe an einem Finger.';
  const trio = () => {
    const add = (id, name, rot) => { const r = db.rings.find((x) => x.name === name) || saveRing({ name, params: normalize({ ...DEFAULTS, ...findTemplate(id).params }) }); db.stack.push({ id: r.id, flip: false, rot }); };
    add('oval', 'Stapelring Oval', 26); add('tropfen', 'Stapelring Tropfen', -16); add('oval', 'Stapelring Oval', 24);
    store(); renderStack();
  };
  const list = db.stack.map((s, i) => {
    const r = getRing(s.id), on = i === cur.sel;
    const move = (d) => { db.stack.splice(i, 1); db.stack.splice(i + d, 0, s); cur.sel = i + d; store(); drawStack(); renderStackList(); };
    const redrawSoon = () => { cancelAnimationFrame(stackRaf); stackRaf = requestAnimationFrame(drawStack); };
    const out = h('output', {}, fmt(s.rot || 0, 0) + '°');
    const turn = h('input', { type: 'range', min: -90, max: 90, step: 2, value: s.rot || 0, 'aria-label': 'Am Finger drehen', oninput: (e) => { s.rot = Number(e.target.value); e.target.style.setProperty('--fill', (s.rot + 90) / 1.8 + '%'); out.textContent = fmt(s.rot, 0) + '°'; redrawSoon(); }, onchange: store });
    turn.style.setProperty('--fill', ((s.rot || 0) + 90) / 1.8 + '%');
    return h('div', { class: 'stack-item' + (on ? ' on' : '') },
      h('button', { class: 'stack-head', type: 'button', 'aria-expanded': String(on), onclick: () => { cur.sel = i; renderStackList(); } }, thumb(ringKey(r), r.params), h('span', {}, h('b', {}, r.name), h('small', {}, metaLine(r.params)))),
      on && h('div', { class: 'stack-tools' },
        db.stackMode === 'stack' && h('div', { class: 'field' }, h('div', { class: 'field-head' }, h('span', {}, 'Am Finger drehen'), out), turn),
        h('div', { class: 'pair' },
          h('button', { class: 'chip', type: 'button', disabled: i === 0, onclick: () => move(-1) }, 'Nach vorn'), h('button', { class: 'chip', type: 'button', disabled: i === n - 1, onclick: () => move(1) }, 'Nach hinten'),
          h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!!s.flip), onclick: () => { s.flip = !s.flip; store(); drawStack(); renderStackList(); } }, 'Wenden'),
          h('button', { class: 'chip', type: 'button', onclick: () => openEditor(s.id) }, 'Bearbeiten'),
          h('button', { class: 'chip danger', type: 'button', onclick: () => { db.stack.splice(i, 1); store(); renderStack(); } }, 'Entfernen'))));
  });
  box.replaceChildren(h('div', { class: 'controls' },
    h('button', { class: 'btn', type: 'button', id: 'btn-stack-add', onclick: stackAdd }, 'Ring hinzufügen'), ...list,
    n ? '' : h('button', { class: 'btn quiet', type: 'button', onclick: trio }, 'Beispiel mit drei Steinringen ansehen')));
}
function stackAdd() {
  if (!db.rings.length) return go('new');
  sheet(h('h2', {}, 'Welcher Ring?'), h('div', { class: 'grid three' }, byDate().map((r) => h('button', {
    class: 'card', type: 'button', onclick: () => { db.stack.push({ id: r.id, flip: false, rot: 0 }); cur.sel = db.stack.length - 1; store(); closeSheet(); renderStack(); },
  }, thumb(ringKey(r), r.params), h('span', { class: 'card-name' }, r.name)))), h('div', { class: 'rows' }, action('Abbrechen')));
}
$('#stack-mode').addEventListener('click', (e) => { const m = e.target.dataset.mode; if (m) { db.stackMode = m; store(); renderStack(); } });

// ============================================================= Stilbuch
function renderBook() {
  const list = $('#book-list');
  if (list.childElementCount) return;
  list.append(h('header', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Stilbuch'), h('p', {}, 'Woher die Ringformen kommen und wer sie trug. Jede lässt sich als Vorlage öffnen.'))),
    h('div', { class: 'strip eras' }, [...ERAS.map((e) => [e.id, e.label]), ['druck', '3D-Druck']].map(([id, label]) => h('button', { class: 'chip', type: 'button', onclick: () => $('#era-' + id).scrollIntoView({ behavior: 'smooth' }) }, label))));
  for (const era of ERAS) list.append(h('section', { class: 'era', id: 'era-' + era.id }, h('h2', {}, era.label, h('small', {}, era.span)),
    STYLES.filter((x) => x.era === era.id).map((s) => h('button', { class: 'style-row', type: 'button', onclick: () => openStyle(s) },
      thumb('style:' + s.id, { ...DEFAULTS, ...s.preset }), h('span', {}, h('b', {}, s.title), h('small', {}, s.when), h('span', { class: 'lead' }, s.lead))))));
  list.append(h('section', { class: 'era', id: 'era-druck' }, h('h2', {}, 'Vom Entwurf zum Objekt'),
    h('button', { class: 'style-row', type: 'button', onclick: openPrint }, h('span', {}, h('b', {}, 'Ringe drucken'), h('span', { class: 'lead' }, 'Welches Druckverfahren passt und worauf bei Passform und Wandstärke zu achten ist.')))),
  h('p', { class: 'hint' }, 'Die Texte geben einen vereinfachten Überblick. Jahreszahlen bezeichnen Schwerpunkte, keine scharfen Grenzen.'));
}
function showDetail(node) {
  const view = $('#view-book');
  view.dataset.scroll = view.scrollTop;
  $('#book-list').hidden = true;
  $('#book-detail').hidden = false; $('#book-detail').replaceChildren(node);
  view.scrollTop = 0;
}
function closeDetail() {
  $('#book-detail').hidden = true; $('#book-list').hidden = false;
  $('#view-book').scrollTop = Number($('#view-book').dataset.scroll || 0);
}
const backBtn = () => h('button', { class: 'chip back', type: 'button', onclick: closeDetail }, '‹ Stilbuch');
function openStyle(s) {
  showDetail(h('div', { class: 'detail' }, backBtn(), h('div', { class: 'hero' }, thumb('stylebig:' + s.id, { ...DEFAULTS, ...s.preset }, { size: 640, first: true })),
    h('h1', {}, s.title), h('p', { class: 'when' }, s.when), h('p', { class: 'big' }, s.lead),
    h('button', { class: 'btn', type: 'button', onclick: () => createRing(s.title.replace(/^(Der|Die|Das) /, ''), s.preset) }, 'Als Vorlage nehmen'),
    h('h2', {}, 'Wer trug ihn'), h('p', {}, s.stand), s.sections.map(([t, body]) => [h('h2', {}, t), h('p', {}, body)])));
}
function openPrint() {
  showDetail(h('div', { class: 'detail' }, backBtn(), h('h1', {}, 'Ringe drucken'),
    h('p', { class: 'big' }, 'Jeder Ring lässt sich als STL-Datei sichern: in Originalgröße, in Millimetern, als geschlossener Körper.'), PRINT_NOTES.map(([t, body]) => [h('h2', {}, t), h('p', {}, body)])));
}

// ========================================================== Navigation
function go(view) {
  queue = [];
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== 'view-' + view;
  const tab = view === 'new' ? 'rings' : view;
  $('#tabbar').hidden = view === 'edit' || view === 'new';
  for (const b of $('#tabbar').children) { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  if (view === 'rings') renderRings();
  if (view === 'new') { $('#new-body').replaceChildren(...templateGroups()); $('#view-new').scrollTop = 0; }
  if (view === 'stack') renderStack();
  if (view === 'book') { if (!$('#book-list').childElementCount || !$('#book-detail').hidden) closeDetail(); $('#book-list').replaceChildren(); renderBook(); }
  try { sessionStorage.setItem('ringmaker.view', view === 'edit' ? 'edit:' + cur.id : view); } catch (e) { /* egal */ }
}
$('#tabbar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });

// Tastatur: Der Editor schrumpft auf den sichtbaren Bereich, das Eingabefeld bleibt zu sehen
if (window.visualViewport) visualViewport.addEventListener('resize', () => {
  const typing = document.activeElement?.matches?.('.text-input') && visualViewport.height < innerHeight - 120;
  document.documentElement.style.setProperty('--vh', typing ? visualViewport.height + 'px' : '100%');
  document.body.classList.toggle('typing', !!typing);
  if (typing) { scrollTo(0, 0); document.activeElement.scrollIntoView({ block: 'nearest' }); }
  if (!$('#view-edit').hidden) layoutStage();
});
addEventListener('resize', () => { if (!$('#view-edit').hidden) layoutStage(); });
const flush = () => { if (!$('#view-edit').hidden) { remember(); save(); } };
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
const themed = () => { viewer?.refreshBackdrop(); stackViewer?.refreshBackdrop(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themed);
new MutationObserver(themed).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// ---- Start. Ältere Fassungen hatten einen eigenen Entwurf neben der Sammlung: als Ring übernehmen.
for (const r of db.rings) r.params = normalize(r.params);
db.stack = (db.stack || []).map((s) => (typeof s === 'string' ? { id: s, flip: false } : s)).filter((s) => getRing(s.id));
if (db.draft?.params) {
  const old = db.draftId && getRing(db.draftId), params = normalize(db.draft.params), same = (p) => JSON.stringify(normalize(p)) === JSON.stringify(params);
  // Nur weglassen, was schon gespeichert ist oder nie angefasst wurde
  if (db.draft.dirty || !(db.rings.some((r) => same(r.params)) || same(DEFAULTS))) {
    saveRing({ name: old ? db.draft.name + ' (Entwurf)' : db.draft.name || 'Entwurf', params });
  }
}
if (db.draft) { db.draft = null; db.draftId = null; persist(); }
let start = 'rings';
try { start = sessionStorage.getItem('ringmaker.view') || start; } catch (e) { /* egal */ }
if (start.startsWith('edit:')) openEditor(start.slice(5)); else go($('#view-' + start) ? start : 'rings');

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.claude) navigator.serviceWorker.register('sw.js').catch(() => {});
window.ringmaker = { cur, db, viewer, go, openEditor, createRing, hist }; // für Tests
