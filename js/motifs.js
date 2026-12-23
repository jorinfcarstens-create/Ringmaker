// Motive: Formungen am Ringband und angeformter Zierrat.
//
// Zwei Klassen:
//   'mod'  verändert die Querschnittsgrößen des Bands (Breite, Stärke, Lage,
//          Rillen, Verdrehung). Übergänge sind glatt, weil jede Größe über eine
//          weiche Glockenkurve ein- und ausläuft.
//   'add'  angeformte Körper (Spiralen, Knoten, Zopf …). Sie liegen auf der
//          Bandoberfläche, wachsen mit schmalen Wurzeln aus ihr heraus und sind
//          wie Fassungen eigene geschlossene Körper.
// Jedes Motiv lässt sich einzeln, links+rechts gespiegelt, gegenüber, in
// Dritteln … oder rundum anordnen. Das Modul hat keine Abhängigkeiten.

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const bell = (x) => (x > -1 && x < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * x) : 0);
const wrap = (x) => x - TAU * Math.round(x / TAU);

// ---------------------------------------------------------------- Kataloge

export const FEAT_LAYOUTS = {
  single: 'Einzeln',
  pair: 'Links + Rechts',
  opposite: 'Gegenüber',
  third: 'Drittel',
  quarter: 'Viertel',
  sixth: 'Sechstel',
  around: 'Rundum',
};
export const FEAT_GROUPS = { shape: 'Formung des Bands', add: 'Angeformter Zierrat' };
export const FEAT_DIRS = { 1: 'Vorn', '-1': 'Hinten', 0: 'Abwechselnd' };

export const FEAT_RANGES = {
  len: { min: 3, max: 30, step: 0.5, unit: 'mm', digits: 1 },
  amp: { min: 0.1, max: 1, step: 0.05, unit: '', digits: 2 },
  n: { min: 1, max: 10, step: 1, unit: '', digits: 0 },
  wire: { min: 0.5, max: 3, step: 0.05, unit: 'mm', digits: 2 },
};
export const FEAT_DEFAULTS = { type: 'pinch', layout: 'pair', pos: 90, count: 6, len: 8, amp: 0.6, n: 3, wire: 1.1, dir: 1 };

const R_ = (label, o = {}) => ({ label, ...o });
export const FEAT_KINDS = {
  pinch: {
    cls: 'mod', group: 'shape', label: 'Einschnürung',
    hint: 'Das Band zieht sich zusammen und weitet sich weich wieder auf',
    defaults: { len: 9, amp: 0.6 }, ctrl: { len: 'Länge', amp: 'Tiefe' },
  },
  pinchribs: {
    cls: 'mod', group: 'shape', label: 'Einschnürung mit Riffeln',
    hint: 'Eingeschnürt und quer zum Band gerillt, wie ein gewickelter Strang',
    defaults: { len: 11, amp: 0.55, n: 4 }, ctrl: { len: 'Länge', amp: 'Tiefe', n: R_('Riffeln', { min: 2, max: 10 }) },
  },
  ribs: {
    cls: 'mod', group: 'shape', label: 'Quer-Riffeln',
    hint: 'Mehrere Rillen quer über das Band, die an den Rändern weich auslaufen',
    defaults: { len: 10, amp: 0.6, n: 5 }, ctrl: { len: 'Länge', amp: 'Tiefe', n: R_('Riffeln', { min: 2, max: 10 }) },
  },
  widen: {
    cls: 'mod', group: 'shape', label: 'Verbreiterung',
    hint: 'Das Band wird an einer Stelle breiter, wie ein Blatt',
    defaults: { len: 12, amp: 0.7 }, ctrl: { len: 'Länge', amp: 'Zunahme' },
  },
  bulge: {
    cls: 'mod', group: 'shape', label: 'Wulst',
    hint: 'Das Band schwillt an – dicker und etwas breiter',
    defaults: { len: 8, amp: 0.7 }, ctrl: { len: 'Länge', amp: 'Höhe' },
  },
  bamboo: {
    cls: 'mod', group: 'shape', label: 'Bambusknoten',
    hint: 'Ein Knoten mit eingeschnürten Ringen zu beiden Seiten, wie ein Bambushalm',
    defaults: { len: 10, amp: 0.7 }, ctrl: { len: 'Länge', amp: 'Ausprägung' },
  },
  bump: {
    cls: 'mod', group: 'shape', label: 'Ausbuchtung',
    hint: 'Das Band schwingt an einer Stelle seitlich aus',
    defaults: { len: 12, amp: 0.6, dir: 1 }, ctrl: { len: 'Länge', amp: 'Ausschlag', dir: true },
  },
  twist: {
    cls: 'mod', group: 'shape', label: 'Verdrillung',
    hint: 'Das Band dreht sich um die eigene Achse – am schönsten bei schmalen Bändern mit flachem oder kissenförmigem Profil',
    defaults: { len: 18, n: 1 }, ctrl: { len: 'Länge', n: R_('Umdrehungen', { min: 1, max: 3 }) },
  },

  scroll: {
    cls: 'add', group: 'add', label: 'Schnecke',
    hint: 'Eine Spirale wächst aus dem Band und rollt sich zur Seite ein (Volute)',
    defaults: { len: 9, wire: 1.0, n: 2, dir: 1 }, ctrl: { len: 'Größe', wire: 'Drahtstärke', n: R_('Windungen', { min: 1, max: 3, step: 0.25, digits: 2 }), dir: true },
  },
  scroll2: {
    cls: 'add', group: 'add', label: 'Doppelschnecke',
    hint: 'Zwei gegenläufige Spiralen auf einem gemeinsamen Stiel, symmetrisch zur Bandmitte',
    defaults: { len: 9, wire: 0.9, n: 1.5 }, ctrl: { len: 'Größe', wire: 'Drahtstärke', n: R_('Windungen', { min: 1, max: 3, step: 0.25, digits: 2 }) },
  },
  sscroll: {
    cls: 'add', group: 'add', label: 'S-Volute',
    hint: 'Zwei ineinander übergehende Spiralen in S-Form, wie auf Rokoko-Ornamenten',
    defaults: { len: 13, wire: 0.9, n: 1.5, dir: 1 }, ctrl: { len: 'Länge', wire: 'Drahtstärke', n: R_('Windungen', { min: 1, max: 3, step: 0.25, digits: 2 }), dir: true },
  },
  triskele: {
    cls: 'add', group: 'add', label: 'Triskele',
    hint: 'Dreifachspirale aus drei Armen um einen gemeinsamen Mittelpunkt (keltisch)',
    defaults: { len: 8, wire: 0.85, n: 1 }, ctrl: { len: 'Größe', wire: 'Drahtstärke', n: R_('Windungen', { min: 0.5, max: 2, step: 0.25, digits: 2 }) },
  },
  wrap: {
    cls: 'add', mod: true, group: 'add', label: 'Drahtwicklung',
    hint: 'Ein Draht windet sich spiralig um das Band, das sich darunter leicht einschnürt',
    defaults: { len: 9, wire: 0.8, n: 4, amp: 0.5, dir: 1 }, ctrl: { len: 'Länge', wire: 'Drahtstärke', n: R_('Windungen', { min: 1.5, max: 8, step: 0.5, digits: 1 }), amp: 'Einschnürung', dir: true },
  },
  braid: {
    cls: 'add', group: 'add', label: 'Zopf',
    hint: 'Zwei Stränge verschlingen sich, kreuzen sich abwechselnd über und unter',
    defaults: { len: 13, wire: 0.9, n: 4 }, ctrl: { len: 'Länge', wire: 'Strangstärke', n: R_('Kreuzungen', { min: 1, max: 8 }) },
  },
  loop: {
    cls: 'add', group: 'add', label: 'Unendlichkeit',
    hint: 'Eine liegende Acht mit überkreuzten Strängen',
    defaults: { len: 11, wire: 0.85 }, ctrl: { len: 'Länge', wire: 'Drahtstärke' },
  },
  knot: {
    cls: 'add', group: 'add', label: 'Knoten',
    hint: 'Ein dreifach verschlungener Knoten (Kleeblattschlinge) auf dem Band',
    defaults: { len: 9, wire: 0.85 }, ctrl: { len: 'Größe', wire: 'Drahtstärke' },
  },
  ball: {
    cls: 'add', group: 'add', label: 'Kugeln',
    hint: 'Eine oder mehrere Kugeln, die aus dem Band wachsen',
    defaults: { len: 10, wire: 1.0, n: 3 }, ctrl: { len: 'Länge', wire: 'Kugelgröße', n: R_('Anzahl', { min: 1, max: 7 }) },
  },
};

export const isMod = (f) => { const k = FEAT_KINDS[f.type]; return !!k && (k.cls === 'mod' || !!k.mod); };

export function rangeOf(type, key) {
  const k = FEAT_KINDS[type];
  const c = k && k.ctrl[key];
  return { ...FEAT_RANGES[key], ...(c && typeof c === 'object' ? c : {}) };
}

export function newFeat(type) {
  const k = FEAT_KINDS[type] || FEAT_KINDS.pinch;
  return normFeat({ ...FEAT_DEFAULTS, ...k.defaults, type });
}

export function normFeat(f0) {
  const f = { ...FEAT_DEFAULTS, ...(f0 || {}) };
  if (!FEAT_KINDS[f.type]) f.type = 'pinch';
  if (!FEAT_LAYOUTS[f.layout]) f.layout = 'single';
  const num = (key, lo, hi) => { let v = Number(f[key]); if (!Number.isFinite(v)) v = FEAT_DEFAULTS[key]; f[key] = clamp(v, lo, hi); };
  num('pos', -180, 180); num('count', 2, 16);
  f.count = Math.round(f.count);
  for (const key of ['len', 'amp', 'n', 'wire']) { const r = rangeOf(f.type, key); num(key, r.min, r.max); }
  if (rangeOf(f.type, 'n').step >= 1) f.n = Math.round(f.n);
  f.dir = Number(f.dir) === -1 ? -1 : Number(f.dir) === 0 ? 0 : 1;
  return { type: f.type, layout: f.layout, pos: f.pos, count: f.count, len: f.len, amp: f.amp, n: f.n, wire: f.wire, dir: f.dir };
}

// Positionen eines Motivs am Ring (Winkel in rad, 0 = oben, + = rechts)
export function featAngles(f) {
  const a0 = f.pos * Math.PI / 180, list = [];
  const add = (a, mir) => list.push({ ang: wrap(a), mir });
  switch (f.layout) {
    case 'pair':
      add(a0, false);
      if (Math.abs(wrap(a0)) > 0.03 && Math.abs(Math.abs(wrap(a0)) - Math.PI) > 0.03) add(-a0, true);
      break;
    case 'opposite': add(a0, false); add(a0 + Math.PI, false); break;
    case 'third': case 'quarter': case 'sixth': {
      const n = f.layout === 'third' ? 3 : f.layout === 'quarter' ? 4 : 6;
      for (let k = 0; k < n; k++) add(a0 + k * TAU / n, false);
      break;
    }
    case 'around': for (let k = 0; k < f.count; k++) add(a0 + k * TAU / f.count, false); break;
    default: add(a0, false);
  }
  return list;
}

export function occurrences(feats, Rm) {
  const out = [];
  feats.forEach((f, fi) => {
    const kind = FEAT_KINDS[f.type];
    if (!kind) return;
    featAngles(f).forEach((o, k) => out.push({ f, kind, fi, k, ang: o.ang, mir: o.mir, hl: (f.len / 2) / Rm }));
  });
  return out;
}

// ------------------------------------------------ Klasse 1: Band formen

function grooves(u, n) {
  const x = (u + 1) / 2 * Math.max(1, Math.round(n));
  const fr = x - Math.floor(x) - 0.5;
  return Math.exp(-Math.pow(fr / 0.17, 2)) * sm(Math.min(1, (1 - Math.abs(u)) * 3));
}

// Verändert die Spaltengrößen st {w, t, x0, fr, phi, lift} an Winkel a.
// calm (0..1) nimmt Wirkung weg, wo der Kopf des Rings die Form vorgibt.
export function applyMods(occs, a, calm, st) {
  for (let i = 0; i < occs.length; i++) {
    const o = occs[i], f = o.f;
    const da = wrap(a - o.ang);
    if (da <= -o.hl || da >= o.hl) continue;
    const u = da / o.hl, g = bell(u) * calm, amp = f.amp;
    switch (f.type) {
      case 'pinch': st.w *= 1 - 0.62 * amp * g; st.t *= 1 - 0.22 * amp * g; break;
      case 'pinchribs':
        st.w *= 1 - 0.5 * amp * g; st.t *= 1 - 0.15 * amp * g;
        st.fr = Math.max(st.fr, grooves(u, f.n) * (0.22 + 0.33 * amp) * calm);
        break;
      case 'ribs': st.fr = Math.max(st.fr, grooves(u, f.n) * (0.2 + 0.35 * amp) * calm); break;
      case 'widen': st.w *= 1 + 0.9 * amp * g; break;
      case 'bulge': st.t *= 1 + 0.9 * amp * g; st.w *= 1 + 0.2 * amp * g; break;
      case 'bamboo': {
        const b = bell(u / 0.6) * calm, gr = bell((Math.abs(u) - 0.82) / 0.18) * calm;
        st.w *= (1 + 0.28 * amp * b) * (1 - 0.5 * amp * gr);
        st.t *= (1 + 0.55 * amp * b) * (1 - 0.2 * amp * gr);
        break;
      }
      case 'bump': {
        const s = f.dir === 0 ? (o.k % 2 ? -1 : 1) : f.dir;
        st.x0 += s * 3.2 * amp * g;
        break;
      }
      case 'wrap': st.w *= 1 - 0.3 * amp * g; st.t *= 1 - 0.1 * amp * g; break;
      case 'twist': {
        if (calm < 0.3) break;
        const uu = o.mir ? -u : u, kw = sm(Math.min(1, (1 - Math.abs(u)) * 3));
        st.phi += TAU * Math.round(f.n) * sm((uu + 1) / 2);
        const wT = Math.max(st.t * 1.05, st.w * 0.5); // breite Bänder verjüngen sich im Drehbereich
        if (wT < st.w) st.w += (wT - st.w) * kw;
        const L = Math.max(0, Math.hypot(st.w, st.t / 2) - st.t / 2);
        st.lift = Math.max(st.lift, L * sm(Math.min(1, (1 - Math.abs(u)) * 4)));
        break;
      }
    }
  }
}

// ---------------------------------------------- Klasse 2: Körper anformen

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function volume(pos, idx) {
  let v = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
      - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c])
      + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  return v / 6;
}
function orient(pos, idx) { // Normalen nach außen
  if (volume(pos, idx) < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
}

// Doppelspiegelung (Rotation-minimizing frame): trägt den Normalenvektor r
// entlang des Pfades von Punkt a nach b
function transport(xa, xb, ta, tb, r) {
  const v1 = sub(xb, xa), c1 = dot(v1, v1);
  if (c1 < 1e-14) return r;
  const rL = add3(r, v1, -2 / c1 * dot(v1, r)), tL = add3(ta, v1, -2 / c1 * dot(v1, ta));
  const v2 = sub(tb, tL), c2 = dot(v2, v2);
  if (c2 < 1e-14) return rL;
  return add3(rL, v2, -2 / c2 * dot(v2, rL));
}

// Rohr entlang eines Pfades P mit Radien R; offene Rohre enden in Halbkugeln.
export function tubeMesh(P0, R0, closed, nS, upHint) {
  const P = [], R = [];
  for (let i = 0; i < P0.length; i++) { // doppelte Punkte entfernen
    if (P.length && len3(sub(P0[i], P[P.length - 1])) < 1e-4) continue;
    P.push(P0[i]); R.push(Math.max(R0[i], 0.02));
  }
  if (closed && P.length > 2 && len3(sub(P[0], P[P.length - 1])) < 1e-4) { P.pop(); R.pop(); }
  const tan = (arr, i, cl) => {
    const n = arr.length;
    return unit(sub(arr[cl ? (i + 1) % n : Math.min(n - 1, i + 1)], arr[cl ? (i + n - 1) % n : Math.max(0, i - 1)]));
  };
  let pts = P, rad = R, apex0 = null, apex1 = null;
  if (!closed) {
    const m = 4, n0 = P.length, t0 = tan(P, 0, false), t1 = tan(P, n0 - 1, false);
    const head = [], headR = [], tail = [], tailR = [];
    for (let k = m; k >= 1; k--) { const b = Math.PI / 2 * k / (m + 1); head.push(add3(P[0], t0, -R[0] * Math.sin(b))); headR.push(R[0] * Math.cos(b)); }
    for (let k = 1; k <= m; k++) { const b = Math.PI / 2 * k / (m + 1); tail.push(add3(P[n0 - 1], t1, R[n0 - 1] * Math.sin(b))); tailR.push(R[n0 - 1] * Math.cos(b)); }
    pts = [...head, ...P, ...tail]; rad = [...headR, ...R, ...tailR];
    apex0 = add3(P[0], t0, -R[0]); apex1 = add3(P[n0 - 1], t1, R[n0 - 1]);
  }
  const n = pts.length;
  const T = pts.map((_, i) => tan(pts, i, closed));
  const N = new Array(n);
  let h = upHint || [0, 0, 1];
  h = sub(h, [T[0][0] * dot(h, T[0]), T[0][1] * dot(h, T[0]), T[0][2] * dot(h, T[0])]);
  if (len3(h) < 1e-5) h = cross(T[0], Math.abs(T[0][0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  N[0] = unit(h);
  for (let i = 0; i < n - 1; i++) N[i + 1] = unit(transport(pts[i], pts[i + 1], T[i], T[i + 1], N[i]));
  if (closed) { // Rahmen am Schluss mit dem am Anfang in Deckung bringen
    const Nc = transport(pts[n - 1], pts[0], T[n - 1], T[0], N[n - 1]);
    const B0 = cross(T[0], N[0]);
    const ang = Math.atan2(dot(Nc, B0), dot(Nc, N[0]));
    for (let i = 1; i < n; i++) {
      const th = -ang * i / n, c = Math.cos(th), s = Math.sin(th), b = cross(T[i], N[i]);
      N[i] = [N[i][0] * c + b[0] * s, N[i][1] * c + b[1] * s, N[i][2] * c + b[2] * s];
    }
  }
  const pos = new Float32Array((n * nS + (closed ? 0 : 2)) * 3);
  for (let i = 0; i < n; i++) {
    const B = cross(T[i], N[i]);
    for (let j = 0; j < nS; j++) {
      const ph = TAU * j / nS, c = Math.cos(ph) * rad[i], s = Math.sin(ph) * rad[i], k = (i * nS + j) * 3;
      pos[k] = pts[i][0] + N[i][0] * c + B[0] * s;
      pos[k + 1] = pts[i][1] + N[i][1] * c + B[1] * s;
      pos[k + 2] = pts[i][2] + N[i][2] * c + B[2] * s;
    }
  }
  const rows = closed ? n : n - 1;
  const idx = new Uint32Array(rows * nS * 6 + (closed ? 0 : nS * 6));
  let q = 0;
  for (let i = 0; i < rows; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < nS; j++) {
      const j2 = (j + 1) % nS, A = i * nS + j, B = i * nS + j2, C = i2 * nS + j, D = i2 * nS + j2;
      idx[q++] = A; idx[q++] = B; idx[q++] = C; idx[q++] = B; idx[q++] = D; idx[q++] = C;
    }
  }
  if (!closed) {
    const a0 = n * nS, a1 = a0 + 1;
    pos.set(apex0, a0 * 3); pos.set(apex1, a1 * 3);
    const last = (n - 1) * nS;
    for (let j = 0; j < nS; j++) {
      const j2 = (j + 1) % nS;
      idx[q++] = a0; idx[q++] = j2; idx[q++] = j;
      idx[q++] = a1; idx[q++] = last + j; idx[q++] = last + j2;
    }
  }
  orient(pos, idx);
  return { positions: pos, indices: idx };
}

function sphereMesh(c, r, nLon, nLat) {
  const pos = new Float32Array(((nLat - 1) * nLon + 2) * 3), idx = [];
  let k = 0;
  pos.set([c[0], c[1] + r, c[2]], k); k += 3;
  for (let i = 1; i < nLat; i++) {
    const th = Math.PI * i / nLat;
    for (let j = 0; j < nLon; j++) {
      const ph = TAU * j / nLon;
      pos.set([c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.cos(th), c[2] + r * Math.sin(th) * Math.sin(ph)], k); k += 3;
    }
  }
  pos.set([c[0], c[1] - r, c[2]], k);
  const bot = (nLat - 1) * nLon + 1;
  for (let j = 0; j < nLon; j++) idx.push(0, 1 + (j + 1) % nLon, 1 + j);
  for (let i = 0; i < nLat - 2; i++) for (let j = 0; j < nLon; j++) {
    const a = 1 + i * nLon + j, b = 1 + i * nLon + (j + 1) % nLon, c2 = a + nLon, d = b + nLon;
    idx.push(a, b, c2, b, d, c2);
  }
  for (let j = 0; j < nLon; j++) idx.push(bot, 1 + (nLat - 2) * nLon + j, 1 + (nLat - 2) * nLon + (j + 1) % nLon);
  const ix = new Uint32Array(idx);
  orient(pos, ix);
  return { positions: pos, indices: ix };
}

// ------------------------------------------- Kurven in Flächenkoordinaten
// Punkte [u, v, z]: u = Weg entlang des Bands (mm), v = quer dazu (mm),
// z = Höhe über der Bandoberfläche (mm). r = Rohrradius je Punkt.

const STEP = 0.22;
function spiral(cu, cv, rho0, rho1, th0, dir, Phi) {
  const M = Math.max(10, Math.ceil(Phi * (rho0 + rho1) / 2 / STEP)), out = [];
  for (let k = 0; k <= M; k++) {
    const s = k / M, rho = rho0 + (rho1 - rho0) * s, th = th0 + dir * Phi * s;
    out.push([cu + rho * Math.cos(th), cv + rho * Math.sin(th), s]);
  }
  return out;
}

function scrollStrand(len, r, turns, tail) {
  const rho0 = Math.max(0.3 * len, 2.7 * r), rhoE = Math.max(0.13 * rho0, 1.4 * r);
  const T = Math.min(turns, Math.max(0.5, (rho0 - rhoE) / (2.2 * r)));
  const sp = spiral(0, rho0, rho0, rhoE, -Math.PI / 2, 1, T * TAU);
  const Lt = tail ? Math.max(0, len - rho0) : 0, nt = Lt > 0 ? Math.ceil(Lt / STEP) : 0;
  const P = [], R = [];
  for (let k = 0; k < nt; k++) { // Wurzel: taucht aus dem Band auf
    const s = k / nt;
    P.push([-Lt + Lt * s, 0, -r * (0.2 + 1.7 * (1 - sm(s)))]); R.push(r * (0.45 + 0.55 * sm(s)));
  }
  for (const q of sp) { P.push([q[0], q[1], -0.2 * r]); R.push(r * (1 - 0.3 * q[2] * q[2])); }
  const ctr = ((tail ? -Math.max(Lt, rho0) : -rho0) + rho0) / 2;
  for (const q of P) q[0] -= ctr;
  return { P, R, closed: false };
}

function sscrollStrand(len, r, turns) {
  const rho0 = Math.max(len * 0.2326, 2.7 * r), d = 1.15 * rho0, rhoE = Math.max(0.13 * rho0, 1.4 * r);
  const T = Math.min(turns, Math.max(0.5, (rho0 - rhoE) / (2.2 * r))), Phi = T * TAU;
  const A = spiral(-d, 0, rhoE, rho0, -Math.PI / 2 - Phi, 1, Phi);
  const B = spiral(d, 0, rho0, rhoE, Math.PI / 2, -1, Phi);
  const P = [], R = [];
  for (const q of A) { P.push([q[0], q[1], -0.2 * r]); R.push(r * (1 - 0.3 * (1 - q[2]) * (1 - q[2]))); }
  const M = Math.max(6, Math.ceil(2 * d / STEP));
  for (let k = 1; k < M; k++) { const u = -d + 2 * d * k / M; P.push([u, rho0 * (-1 + 2 * sm((u + d) / (2 * d))), -0.2 * r]); R.push(r); }
  for (const q of B) { P.push([q[0], q[1], -0.2 * r]); R.push(r * (1 - 0.3 * q[2] * q[2])); }
  return { P, R, closed: false };
}

function triskeleStrands(len, r, turns) {
  const rho0 = Math.max(len / 2, 3.2 * r), out = [];
  for (let k = 0; k < 3; k++) {
    const sp = spiral(0, 0, 1.3 * r, rho0, k * TAU / 3, 1, turns * TAU);
    out.push({ P: sp.map((q) => [q[0], q[1], -0.2 * r]), R: sp.map((q) => r * (1 - 0.4 * q[2])), closed: false });
  }
  return out;
}

function braidStrands(len, r, crossings) {
  const A0 = 1.05 * r, Az = 0.9 * r, hw = crossings + 1, M = Math.max(16, Math.ceil(len / STEP)), out = [];
  for (const k of [-1, 1]) {
    const P = [], R = [];
    for (let i = 0; i <= M; i++) {
      const s = i / M, env = sm(Math.min(1, s * 5, (1 - s) * 5)), ph = Math.PI * hw * s;
      P.push([(s - 0.5) * len, k * A0 * env * Math.sin(ph), -0.2 * r + Az * env * (1 + k * Math.cos(ph)) - 1.3 * r * (1 - env)]);
      R.push(r);
    }
    out.push({ P, R, closed: false });
  }
  return out;
}

function loopStrand(len, r) {
  const M = Math.max(48, Math.ceil(len * 3.4 / STEP)), Az = 0.85 * r, P = [], R = [];
  for (let i = 0; i < M; i++) {
    const t = TAU * i / M;
    P.push([len / 2 * Math.cos(t), len / 2 * 0.9 * Math.sin(t) * Math.cos(t), -0.2 * r + Az * (1 + Math.sin(t))]); R.push(r);
  }
  return { P, R, closed: true };
}

// Kleeblattschlinge: Einheitskurve, Maßstäbe aus ihren Ausmaßen
let _trefoil = null;
function trefoil() {
  if (_trefoil) return _trefoil;
  const N = 360, pts = [];
  for (let i = 0; i < N; i++) {
    const t = TAU * i / N;
    pts.push([Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)]);
  }
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9, z0 = 9;
  for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); }
  let dz = 9; // kleinster Höhenabstand an den Kreuzungen
  for (let i = 0; i < N; i++) for (let j = i + N / 10; j < N - N / 10 + i; j++) {
    const q = pts[j % N];
    if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) < 0.06) dz = Math.min(dz, Math.abs(pts[i][2] - q[2]));
  }
  _trefoil = { pts, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, ext: Math.max(x1 - x0, y1 - y0), z0, dz: Math.max(dz, 0.3) };
  return _trefoil;
}
function knotStrand(len, r) {
  const T = trefoil(), s = len / T.ext, kz = Math.max(1.8 * r / T.dz, 0.15);
  return {
    P: T.pts.map((p) => [(p[0] - T.cx) * s, (p[1] - T.cy) * s, -0.2 * r + (p[2] - T.z0) * kz]),
    R: T.pts.map(() => r), closed: true,
  };
}

// Pfade eines Motivs für Symbole und Aufbau
function curvesFor(f, dirV, first) {
  const r = f.wire / 2, S = [];
  switch (f.type) {
    case 'scroll': S.push(scrollStrand(f.len, r, f.n, true)); break;
    case 'scroll2': S.push(scrollStrand(f.len, r, f.n, true), scrollStrand(f.len, r, f.n, false)); S[1].mirrorV = true; break;
    case 'sscroll': S.push(sscrollStrand(f.len, r, f.n)); break;
    case 'triskele': S.push(...triskeleStrands(f.len, r, f.n)); break;
    case 'braid': S.push(...braidStrands(f.len, r, f.n)); break;
    case 'loop': S.push(loopStrand(f.len, r)); break;
    case 'knot': S.push(knotStrand(f.len, r)); break;
  }
  for (const s of S) if ((dirV < 0) !== !!s.mirrorV) for (const q of s.P) q[1] = -q[1];
  return S;
}

// Symbol (Pfad in 44 × 30) für die Auswahlkacheln der Zierrat-Motive
export function iconPath(type) {
  const k = FEAT_KINDS[type];
  if (!k || k.cls !== 'add') return null;
  if (type === 'ball') return 'M12 18m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M22 15m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M33 18m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0';
  if (type === 'wrap') return 'M3 12H41M3 20H41M9 8l6 16M17 8l6 16M25 8l6 16M33 8l6 16';
  const f = newFeat(type);
  const S = curvesFor(f, 1, true);
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const s of S) for (const q of s.P) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); }
  const sc = Math.min(36 / Math.max(u1 - u0, 1e-6), 22 / Math.max(v1 - v0, 1e-6)), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const every = Math.max(1, Math.round(0.5 / STEP));
  return S.map((s) => s.P.filter((_, i) => i % every === 0 || i === s.P.length - 1)
    .map((q, i) => (i ? 'L' : 'M') + (22 + (q[0] - cu) * sc).toFixed(1) + ' ' + (15 - (q[1] - cv) * sc).toFixed(1)).join('') + (s.closed ? 'Z' : '')).join('');
}

// Baut alle angeformten Körper. ctx: { surfR(a, z), x0At(a), sec(a), Rin }
export function buildExtras(occs, ctx, quality) {
  const out = [], nS = quality === 'export' ? 18 : quality === 'light' ? 8 : 12;
  for (const o of occs) {
    if (o.kind.cls !== 'add') continue;
    const f = o.f, r = f.wire / 2;
    const z0 = ctx.x0At(o.ang), Rc = ctx.surfR(o.ang, z0);
    const dirV = f.dir === 0 ? (o.k % 2 ? -1 : 1) : f.dir;
    const pt3 = (a, Z, R) => [R * Math.sin(a), R * Math.cos(a), Z];
    const upAt = (a) => [Math.sin(a), Math.cos(a), 0];
    if (f.type === 'wrap') {
      const M = Math.max(40, Math.ceil(f.n * 48)), P = [], R = [], sg = (o.mir ? -1 : 1) * dirV;
      const pw = (x) => Math.sign(x) * Math.pow(Math.abs(x), 2 / 2.2);
      for (let i = 0; i <= M; i++) {
        const s = i / M, a = o.ang + (o.mir ? -1 : 1) * (s - 0.5) * (f.len / Rc), ps = sg * TAU * f.n * s;
        const sc = ctx.sec(a);
        const v = sc.x0 + pw(Math.cos(ps)) * (sc.w + 0.35 * r), h = Math.max(sc.t / 2 + pw(Math.sin(ps)) * (sc.t / 2 + 0.35 * r), r + 0.12);
        P.push(pt3(a, v, ctx.Rin + h)); R.push(r * (0.55 + 0.45 * sm(Math.min(1, s * 5, (1 - s) * 5))));
      }
      out.push(tubeMesh(P, R, false, nS, upAt(o.ang)));
      continue;
    }
    if (f.type === 'ball') {
      const rb = f.wire * 0.9, n = Math.round(f.n), step = n > 1 ? Math.max(f.len / (n - 1), 1.7 * rb) : 0;
      for (let k = 0; k < n; k++) {
        const u = (k - (n - 1) / 2) * step, a = o.ang + (o.mir ? -u : u) / Rc;
        const R = ctx.surfR(a, z0) + 0.45 * rb;
        out.push(sphereMesh(pt3(a, z0, R), rb, nS + 8, Math.max(8, nS)));
      }
      continue;
    }
    for (const s of curvesFor(f, dirV, true)) {
      const P = s.P.map((q) => {
        const a = o.ang + (o.mir ? -q[0] : q[0]) / Rc, Z = z0 + q[1];
        return pt3(a, Z, ctx.surfR(a, Z) + q[2]);
      });
      out.push(tubeMesh(P, s.R, s.closed, nS, upAt(o.ang)));
    }
    if (f.type === 'triskele') out.push(sphereMesh(pt3(o.ang, z0, ctx.surfR(o.ang, z0) + 0.2 * r), 1.35 * r, nS + 6, Math.max(8, nS)));
  }
  return out;
}
