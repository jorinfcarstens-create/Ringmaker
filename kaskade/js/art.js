// Kaskade – Vektor-Kunst. Alles als SVG-Strings aus Code, ohne externe Assets.
// Rein: kein DOM-Zugriff, nur String-Rückgaben, Ergebnisse werden gecacht.
// Hausstil: weiche Knet-Figuren. Jede Form bekommt einen Verlauf (Licht von oben) und einen feinen Rand
// in ihrer eigenen dunklen Farbe statt schwarzer Umrisse. Runde Augen, Bäckchen.

export const INK = '#2B2440';
export const CREAM = '#FFF6E5';
export const PALETTE = {
  cream: CREAM, ink: INK, fern: '#3DBB78', coral: '#FF6F61', sky: '#4AA8F0',
  sun: '#F7B500', plum: '#9B6DDE', white: '#FFFFFF',
};
export const FONT = `Fredoka, ui-rounded, &quot;SF Pro Rounded&quot;, system-ui, sans-serif`;

export const SPECIES = ['rex', 'tri', 'stego', 'bronto', 'ptero', 'raptor', 'anky', 'plesio', 'para', 'spino', 'dimetro', 'pachy'];
export const MOODS = ['happy', 'think', 'sad', 'cheer', 'wow', 'smug', 'sleep'];
export const ACCESSORIES = ['none', 'bow', 'scarf', 'crown', 'glasses', 'flower', 'hat', 'leaf', 'star', 'bandana', 'headphones', 'monocle'];

// Deutsche Namen für Menüs/Sammelalbum.
export const SPECIES_NAMES = {
  rex: 'Rexi', tri: 'Trixi', stego: 'Stegi', bronto: 'Bronti', ptero: 'Ptera', raptor: 'Flitz',
  anky: 'Panzi', plesio: 'Nessi', para: 'Tröti', spino: 'Segla', dimetro: 'Kammi', pachy: 'Dotz',
};
export const ACCESSORY_NAMES = {
  none: 'Nichts', bow: 'Schleife', scarf: 'Schal', crown: 'Krone', glasses: 'Brille', flower: 'Blume',
  hat: 'Mütze', leaf: 'Blatt', star: 'Sternspange', bandana: 'Halstuch', headphones: 'Kopfhörer', monocle: 'Monokel',
};
export const SPECIES_COLORS = {
  rex: '#5CC47E', tri: '#FF9A5C', stego: '#F7B500', bronto: '#5DB2F2', ptero: '#9B6DDE', raptor: '#FF6F61',
  anky: '#C98A4B', plesio: '#2FB7B0', para: '#F27BA6', spino: '#4F8FE8', dimetro: '#E8654A', pachy: '#8FC74A',
};

// ---------------- Farb-Helfer ----------------
const hexRgb = (h) => {
  h = String(h).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbHex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const mix = (a, b, t) => {
  const A = hexRgb(a), B = hexRgb(b);
  return rgbHex(A.map((v, i) => v + (B[i] - v) * t));
};
export const lighten = (c, t) => mix(c, '#FFFFFF', t);
export const darken = (c, t) => mix(c, INK, t);
// Abdunkeln ohne Vergrauen: Helligkeit runter, Sättigung rauf, Farbton leicht zu Violett.
export const shade = (c, t) => {
  const [r, g, b] = hexRgb(c).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let l = (mx + mn) / 2, s = d ? d / (1 - Math.abs(2 * l - 1) || 1) : 0, hh = 0;
  if (d) hh = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hh = (hh + (hh > 1.2 && hh < 4 ? 0.22 : -0.3) * t + 6) % 6;
  l *= 1 - t;
  s = Math.min(1, s * (1 - t * 0.22));
  const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs((hh % 2) - 1)), m = l - C / 2;
  const q = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][Math.floor(hh) % 6];
  return rgbHex(q.map((v) => (v + m) * 255));
};

// ---------------- Primitive (erben Stroke von der Gruppe) ----------------
const R = (n) => Math.round(n * 10) / 10;
const NS = ' stroke="none"';
const el = (cx, cy, rx, ry, f, x = '') => `<ellipse cx="${R(cx)}" cy="${R(cy)}" rx="${R(rx)}" ry="${R(ry)}" fill="${f}"${x}/>`;
const ci = (cx, cy, r, f, x = '') => `<circle cx="${R(cx)}" cy="${R(cy)}" r="${R(r)}" fill="${f}"${x}/>`;
const pa = (d, f, x = '') => `<path d="${d}" fill="${f}"${x}/>`;
const rot = (a, x, y) => ` transform="rotate(${a} ${x} ${y})"`;
const sw = (w) => ` stroke-width="${R(w)}"`;
const G = (w = 3.2, c = INK) => `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round">`;
const svgOpen = (vb, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${extra}>`;

// Spiegelt einen Pfad mit nur absoluten Befehlen (M L C Q Z, Paare) an x = cx.
const mirror = (d, cx = 60) => d.replace(/(-?\d*\.?\d+)\s+(-?\d*\.?\d+)/g, (_, x, y) => `${R(2 * cx - +x)} ${y}`);

const starPts = (cx, cy, r1, r2, n = 5, a0 = -90) => {
  const out = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = ((a0 + (i * 180) / n) * Math.PI) / 180;
    out.push(`${R(cx + r * Math.cos(a))} ${R(cy + r * Math.sin(a))}`);
  }
  return 'M' + out.join('L') + 'Z';
};
const sparkle = (x, y, s, f = '#F7B500') =>
  pa(`M${R(x)} ${R(y - s)}Q${R(x + s * 0.2)} ${R(y - s * 0.2)} ${R(x + s)} ${R(y)}Q${R(x + s * 0.2)} ${R(y + s * 0.2)} ${R(x)} ${R(y + s)}Q${R(x - s * 0.2)} ${R(y + s * 0.2)} ${R(x - s)} ${R(y)}Q${R(x - s * 0.2)} ${R(y - s * 0.2)} ${R(x)} ${R(y - s)}Z`, f, NS);

// Zacken/Platten senkrecht auf einer Ellipse. kind: 'tri' | 'kite'
function spikes(cx, cy, rx, ry, list, wid, fill, kind = 'tri') {
  let d = '';
  for (const [deg, len] of list) {
    const a = (deg * Math.PI) / 180;
    const px = cx + rx * Math.cos(a), py = cy + ry * Math.sin(a);
    let nx = Math.cos(a) / rx, ny = Math.sin(a) / ry;
    const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
    const tx = -ny, ty = nx, bx = px - nx * 4, by = py - ny * 4;
    const b1 = [bx + (tx * wid) / 2, by + (ty * wid) / 2], b2 = [bx - (tx * wid) / 2, by - (ty * wid) / 2];
    const tip = [px + nx * len, py + ny * len];
    if (kind === 'kite') {
      const k1 = [b1[0] + nx * len * 0.75 + tx * wid * 0.15, b1[1] + ny * len * 0.75 + ty * wid * 0.15];
      const k2 = [b2[0] + nx * len * 0.75 - tx * wid * 0.15, b2[1] + ny * len * 0.75 - ty * wid * 0.15];
      d += `M${R(b1[0])} ${R(b1[1])}Q${R(k1[0])} ${R(k1[1])} ${R(tip[0])} ${R(tip[1])}Q${R(k2[0])} ${R(k2[1])} ${R(b2[0])} ${R(b2[1])}Z`;
    } else d += `M${R(b1[0])} ${R(b1[1])}L${R(tip[0])} ${R(tip[1])}L${R(b2[0])} ${R(b2[1])}Z`;
  }
  return pa(d, fill);
}
// Feder/Blatt von (x0,y0) nach (x1,y1)
const feather = (x0, y0, x1, y1, w, f) => {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = (-dy / l) * w * 0.6, ny = (dx / l) * w * 0.6;
  return pa(`M${x0} ${y0}Q${R(mx + nx)} ${R(my + ny)} ${x1} ${y1}Q${R(mx - nx)} ${R(my - ny)} ${x0} ${y0}Z`, f);
};
// Stummelbein (Säule) mit Boden y.
const leg = (x, y, w, h, f) => `<rect x="${R(x - w / 2)}" y="${R(y - h)}" width="${w}" height="${h}" rx="${R(w / 2.3)}" fill="${f}"/>`;
const toes = (x, y, C, s = 1) => C.lite ? '' : ci(x - 3 * s, y - 2.5 * s, 1.3 * s, '#fff', NS) + ci(x + 0.5 * s, y - 2 * s, 1.3 * s, '#fff', NS) + ci(x + 4 * s, y - 2.5 * s, 1.3 * s, '#fff', NS);
// Wellenkamm (Halbkreis aus Bögen)
function scallop(cx, cy, r, a0, a1, n, bump) {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    if (!i) { d += `M${R(cx)} ${R(cy)}L${R(x)} ${R(y)}`; continue; }
    d += `A${bump} ${bump} 0 0 1 ${R(x)} ${R(y)}`;
  }
  return d + 'Z';
}

// ---------------- Arten ----------------
// Jede Art liefert: pre (alles bis inkl. Kopf), post (über dem Gesicht), f [x,y,s] Gesichtsmitte,
// h [hx,hy,R] Kopf, top [x,y] Scheitel, neck [x,y,w,rot], body [cx,cy,rx,ry] für Rippen, my Mundabstand.
const SP = {
  rex(C) {
    return {
      pre:
        spikes(55, 82, 23, 22, [[-150, 8], [-128, 9], [-106, 8]], 10, C.d) +
        pa('M40 84C26 90 14 84 7 72C8 92 26 104 48 100Z', C.b) +
        el(42, 103, 10, 6.5, C.m) + el(66, 104, 10.5, 6.5, C.b) + toes(66, 108, C) +
        el(55, 82, 23, 22, C.b) + el(60, 88, 14, 13, C.l, NS) +
        el(78, 84, 5.5, 3.6, C.b, rot(35, 78, 84)) +
        pa('M46 48C46 30 58 22 72 22C88 22 99 31 99 45C99 59 89 66 72 66C57 66 46 62 46 48Z', C.b) +
        ci(93, 37, 1.3, INK, NS) + ci(97, 39, 1.3, INK, NS),
      f: [72, 45, 1], h: [72, 44, 24], top: [70, 22], neck: [58, 67, 26, -6], body: [55, 84, 20, 18], teeth: 1,
    };
  },
  tri(C) {
    return {
      pre:
        pa('M28 80C16 82 9 78 5 70C5 86 16 94 32 92Z', C.b) +
        leg(38, 105, 12, 18, C.m) + leg(70, 104, 12, 18, C.m) + leg(26, 108, 13, 18, C.b) + leg(58, 108, 13, 18, C.b) +
        el(46, 84, 30, 19, C.b) + el(50, 90, 20, 9, C.l, NS) + ci(28, 78, 3.5, C.d, NS) + ci(38, 72, 3, C.d, NS) +
        pa(scallop(82, 58, 31, 168, 372, 9, 6), C.d) +
        ci(62, 42, 3, C.l, NS) + ci(74, 33, 3, C.l, NS) + ci(90, 33, 3, C.l, NS) + ci(102, 42, 3, C.l, NS) +
        pa('M70 48L63 27L78 43Z', C.a) + pa('M94 48L101 27L86 43Z', C.a) +
        el(82, 60, 22, 19, C.b),
      post: pa('M78.5 69L82 61.5L85.5 69Z', C.a, sw(2)),
      f: [82, 58, 0.95], my: 14, h: [82, 60, 22], top: [82, 41], neck: [70, 76, 20, -60], body: [46, 84, 26, 16],
    };
  },
  stego(C) {
    return {
      pre:
        spikes(48, 84, 30, 19, [[-168, 11], [-146, 16], [-122, 19], [-97, 19], [-72, 15], [-50, 10]], 15, C.d, 'kite') +
        pa('M26 82C14 82 7 76 4 68C3 84 12 92 28 92Z', C.b) + pa('M9 76L4 64L14 73Z', C.a, sw(2.4)) + pa('M16 79L15 66L22 76Z', C.a, sw(2.4)) +
        leg(38, 105, 12, 18, C.m) + leg(72, 104, 12, 18, C.m) + leg(26, 108, 13, 18, C.b) + leg(60, 108, 13, 18, C.b) +
        el(48, 84, 30, 19, C.b) + el(52, 91, 20, 8, C.l, NS) + ci(34, 82, 3, C.d, NS) + ci(46, 76, 3.5, C.d, NS) + ci(58, 82, 2.6, C.d, NS) +
        el(88, 66, 19, 17, C.b),
      f: [88, 65, 0.85], h: [88, 66, 19], top: [88, 49], neck: [77, 79, 22, -45], body: [48, 84, 26, 16],
    };
  },
  bronto(C) {
    return {
      pre:
        pa('M22 88C10 88 3 80 3 68C-1 84 6 98 24 98Z', C.b) +
        leg(34, 106, 11, 20, C.m) + leg(62, 106, 11, 20, C.m) +
        pa('M52 80C64 72 68 54 70 38L91 38C89 58 84 78 70 94Z', C.b) +
        leg(24, 110, 12, 20, C.b) + leg(52, 110, 12, 20, C.b) +
        el(42, 88, 28, 17, C.b) + el(44, 94, 18, 7, C.l, NS) +
        ci(30, 80, 4, C.d, NS) + ci(42, 75, 3, C.d, NS) + ci(22, 88, 2.6, C.d, NS) + ci(80, 58, 2.6, C.d, NS) + ci(82, 68, 2, C.d, NS) +
        el(82, 33, 19, 16, C.b),
      f: [82, 33, 0.75], h: [82, 33, 18], top: [82, 17], neck: [80, 54, 20, 6], body: [42, 88, 24, 14],
    };
  },
  ptero(C) {
    const wing = 'M50 74C40 58 22 46 3 42C7 54 9 62 15 70C21 67 25 70 27 77C33 73 39 77 43 84Z';
    return {
      pre:
        pa(wing, C.b) + pa(mirror(wing), C.b) +
        pa('M46 72C36 62 24 54 9 48', 'none', sw(2)) + pa(mirror('M46 72C36 62 24 54 9 48'), 'none', sw(2)) +
        el(52, 105, 6, 4, '#F7B500') + el(68, 105, 6, 4, '#F7B500') +
        el(60, 86, 16, 18, C.b) + el(60, 90, 10, 12, C.l, NS) +
        pa('M50 36C40 24 28 18 14 16C21 27 32 36 46 44Z', C.d) +
        el(60, 49, 20, 18, C.b) +
        pa('M74 47C86 46 99 50 106 56C98 61 85 61 74 58Z', '#F7B500'),
      f: [57, 47, 0.85], h: [60, 49, 20], top: [60, 31], neck: [60, 68, 22, 0], body: [60, 86, 13, 15],
    };
  },
  raptor(C) {
    return {
      pre:
        pa('M40 78C26 76 14 66 6 54C8 70 20 86 42 92Z', C.b) +
        pa('M8 57L1 51L9 51L5 44L13 50Z', C.d, sw(2.4)) +
        el(44, 104, 9, 5.5, C.m) + el(66, 104, 9.5, 5.5, C.b) + pa('M70 101Q78 100 77 91Q74 97 68 97Z', C.a, sw(2.2)) +
        el(55, 82, 19, 21, C.b, rot(-12, 55, 82)) + el(60, 88, 11, 12, C.l, NS) +
        pa('M40 70Q45 74 43 81M46 64Q51 68 50 75', 'none', ` stroke="${C.d}" stroke-width="3.4"`) +
        el(73, 84, 6, 3.4, C.b, rot(30, 73, 84)) +
        feather(51, 47, 31, 46, 8, C.d) + feather(52, 40, 31, 32, 9, C.d) + feather(57, 33, 40, 19, 9, C.d) +
        pa('M48 46C48 32 58 26 70 26C84 26 98 34 100 44C100 54 88 60 72 60C58 60 48 56 48 46Z', C.b) +
        ci(96, 40, 1.2, INK, NS),
      f: [70, 43, 0.9], h: [70, 43, 22], top: [68, 26], neck: [58, 63, 22, -10], body: [55, 82, 16, 18],
    };
  },
  anky(C) {
    return {
      pre:
        pa('M22 86C14 84 10 80 9 74L15 72C16 76 20 78 26 78Z', C.b) + ci(5, 66, 3, C.d) + ci(15, 66, 3, C.d) + ci(10, 72, 8, C.m) + ci(8, 70, 2, C.l, NS) +
        leg(36, 106, 12, 14, C.m) + leg(72, 106, 12, 14, C.m) + leg(26, 108, 13, 14, C.b) + leg(62, 108, 13, 14, C.b) +
        spikes(55, 96, 39, 38, [[-172, 7], [-150, 8], [-128, 8], [-106, 8], [-84, 8], [-62, 8], [-40, 7]], 10, C.a) +
        pa('M16 96C14 72 32 58 54 58C78 58 94 72 94 94C94 98 90 100 86 100L22 100C18 100 16 98 16 96Z', C.b) +
        ci(34, 80, 3.8, C.d, NS) + ci(50, 71, 3.8, C.d, NS) + ci(66, 74, 3.8, C.d, NS) + ci(44, 88, 3.4, C.d, NS) + ci(60, 88, 3.4, C.d, NS) + ci(28, 92, 3, C.d, NS) +
        pa('M79 72L72 62L83 67Z', C.a, sw(2.4)) + pa('M105 72L112 62L101 67Z', C.a, sw(2.4)) +
        el(92, 80, 16, 14, C.b),
      f: [92, 80, 0.72], h: [92, 80, 16], top: [92, 66], neck: [80, 84, 18, -70], body: [55, 82, 30, 18],
    };
  },
  plesio(C) {
    return {
      pre:
        pa('M10 106Q18 100 26 106T42 106T58 106T74 106T90 106', 'none', ` stroke="${PALETTE.sky}" stroke-width="2.6"`) +
        el(32, 97, 12, 5, C.m, rot(25, 32, 97)) + el(64, 98, 12, 5, C.m, rot(-30, 64, 98)) +
        pa('M28 84C18 84 10 86 4 92C14 95 22 93 30 92Z', C.b) +
        pa('M56 80C70 76 70 62 66 52C63 44 68 34 78 31L92 39C83 41 80 46 82 54C86 70 82 86 64 92Z', C.b) +
        el(46, 86, 24, 14, C.b) + el(48, 91, 15, 6, C.l, NS) +
        el(28, 96, 13, 5.5, C.b, rot(35, 28, 96)) + el(58, 98, 13, 5.5, C.b, rot(-25, 58, 98)) +
        ci(36, 80, 2.6, C.d, NS) + ci(46, 78, 2, C.d, NS) +
        el(84, 34, 17, 14, C.b) +
        ci(104, 62, 3.2, 'none', ` stroke="${PALETTE.sky}" stroke-width="2"`) + ci(110, 51, 2, 'none', ` stroke="${PALETTE.sky}" stroke-width="1.8"`),
      f: [84, 34, 0.72], h: [84, 34, 16], top: [84, 20], neck: [77, 56, 18, -8], body: [46, 86, 20, 11],
    };
  },
  para(C) {
    return {
      pre:
        pa('M38 86C24 88 14 82 8 72C8 90 24 100 44 98Z', C.b) +
        el(44, 104, 9.5, 6, C.m) + el(64, 104, 10, 6, C.b) + toes(64, 108, C) +
        el(54, 84, 21, 20, C.b) + el(58, 89, 13, 12, C.l, NS) + el(74, 84, 5.5, 3.4, C.b, rot(35, 74, 84)) +
        pa('M56 36C48 22 36 14 20 14C14 14 12 20 16 24C28 22 40 28 50 44Z', C.d) +
        pa('M48 50C48 36 56 30 68 30C80 30 92 36 94 46C95 56 84 62 70 62C56 62 48 60 48 50Z', C.b) +
        ci(91, 42, 1.2, INK, NS),
      f: [70, 46, 0.9], h: [70, 46, 21], top: [68, 30], neck: [56, 66, 24, -8], body: [54, 85, 18, 16],
    };
  },
  spino(C) {
    return {
      pre:
        pa(scallop(48, 80, 34, 196, 322, 7, 6.5), C.d) +
        pa([212, 236, 260, 284, 306].map((a) => { const r = (a * Math.PI) / 180; return `M${R(48 + 16 * Math.cos(r))} ${R(80 + 16 * Math.sin(r))}L${R(48 + 29 * Math.cos(r))} ${R(80 + 29 * Math.sin(r))}`; }).join(''), 'none', ` stroke="${C.l}" stroke-width="2.4"`) +
        pa('M36 88C22 90 12 84 6 74C8 92 22 102 42 100Z', C.b) +
        el(44, 104, 9.5, 6, C.m) + el(64, 104, 10, 6, C.b) + toes(64, 108, C) +
        el(53, 84, 20, 20, C.b) + el(58, 89, 12, 12, C.l, NS) + el(72, 84, 5.5, 3.4, C.b, rot(35, 72, 84)) +
        pa('M50 50C50 36 60 30 70 30C80 30 86 35 90 40L108 44C113 46 113 54 108 56L88 60C82 64 76 66 68 66C56 66 50 60 50 50Z', C.b) +
        ci(106, 47, 1.3, INK, NS),
      f: [68, 47, 0.85], h: [68, 47, 19], top: [68, 30], neck: [56, 68, 24, -8], body: [53, 84, 17, 17],
    };
  },
  dimetro(C) {
    return {
      pre:
        pa('M22 88L21 60L29 66L33 46L41 57L47 38L55 53L61 42L67 59L73 54L80 86Z', C.d) +
        pa('M29 84L29 66M41 82L41 57M55 82L55 53M67 84L67 59', 'none', ` stroke="${C.l}" stroke-width="2.2"`) +
        pa('M24 92C14 94 8 92 2 86C6 98 14 102 28 100Z', C.b) +
        el(38, 104, 9, 5, C.m, rot(-20, 38, 104)) + el(76, 104, 9, 5, C.m, rot(20, 76, 104)) +
        el(26, 106, 10, 5.5, C.b, rot(-25, 26, 106)) + el(64, 107, 10, 5.5, C.b, rot(15, 64, 107)) +
        el(50, 92, 31, 14, C.b) + el(54, 98, 20, 6, C.l, NS) +
        el(90, 82, 18, 15, C.b),
      f: [90, 81, 0.75], h: [90, 82, 18], top: [90, 67], neck: [77, 88, 18, -70], body: [50, 92, 27, 11], teeth: 1,
    };
  },
  pachy(C) {
    return {
      pre:
        pa('M36 88C22 90 12 84 6 74C8 92 22 102 42 100Z', C.b) +
        el(44, 105, 9.5, 6, C.m) + el(64, 105, 10, 6, C.b) + toes(64, 109, C) +
        el(54, 87, 21, 19, C.b) + el(58, 92, 13, 11, C.l, NS) + el(73, 87, 5.5, 3.4, C.b, rot(35, 73, 87)) +
        el(67, 60, 23, 17, C.b) +
        spikes(67, 54, 21, 26, [[-178, 6], [-158, 7], [-138, 6], [-2, 6], [-22, 7], [-42, 6]], 8, C.a) +
        pa('M46 54C44 38 54 27 67 27C80 27 90 38 88 54Z', mix(C.b, C.l, 0.45)) +
        ci(56, 46, 2, C.m, NS) + ci(78, 46, 2, C.m, NS) + ci(67, 41, 2, C.m, NS) +
        pa('M57 36Q62 32 67 33', 'none', ` stroke="#fff" stroke-width="3"`),
      f: [67, 62, 0.85], my: 9, h: [67, 56, 23], top: [67, 27], hat: [67, 47, 23], neck: [58, 72, 22, -8], body: [54, 87, 18, 16],
    };
  },
};

// ---------------- Gesichter ----------------
const MOUTH = '#7A2E3A', TONGUE = '#FF8FA0', BLUSH = '#FF8F8F', TEAR = '#7CC7FF';
function eyeDot(x, y, r) {
  return ci(x, y, r, INK, NS) + ci(x - r * 0.35, y - r * 0.38, r * 0.4, '#fff', NS) + ci(x + r * 0.38, y + r * 0.32, r * 0.17, '#fff', NS);
}
function face(sp, mood, skel) {
  const [x, y, s] = sp.f, [hx, hy, hr] = sp.h, dx = 9 * s, r = 5.4 * s, m = y + (sp.my || 10) * s;
  const L = x - dx, Rr = x + dx, k = sw(Math.max(1.8, 2.8 * s));
  let o = '';
  if (skel) o += el(L, y, r * 1.55, r * 1.45, '#CDB892', NS) + el(Rr, y, r * 1.55, r * 1.45, '#CDB892', NS);
  o += el(x - 15.5 * s, y + 7 * s, 4.4 * s, 2.7 * s, BLUSH, NS + ' opacity=".6"') + el(x + 15.5 * s, y + 7 * s, 4.4 * s, 2.7 * s, BLUSH, NS + ' opacity=".6"');
  const brow = (bx, by, a) => pa(`M${R(bx - 4 * s)} ${R(by + a * s)}L${R(bx + 4 * s)} ${R(by - a * s)}`, 'none', k);
  const smile = (w, dpt) => {
    let t = pa(`M${R(x - w * s)} ${R(m - 1 * s)}Q${R(x)} ${R(m + dpt * s)} ${R(x + w * s)} ${R(m - 1 * s)}Z`, MOUTH, sw(Math.max(1.6, 2.3 * s)));
    t += el(x, m + (dpt * 0.38) * s, w * 0.5 * s, 1.9 * s, TONGUE, NS);
    if (sp.teeth) t += pa(`M${R(x - w * 0.65 * s)} ${R(m - 0.6 * s)}l${R(1.5 * s)} ${R(2.6 * s)}l${R(1.5 * s)} ${R(-2.6 * s)}ZM${R(x + w * 0.65 * s)} ${R(m - 0.6 * s)}l${R(-1.5 * s)} ${R(2.6 * s)}l${R(-1.5 * s)} ${R(-2.6 * s)}Z`, '#fff', sw(1));
    return t;
  };
  switch (mood) {
    case 'think':
      o += eyeDot(L + 1.2 * s, y - 1.2 * s, r * 0.9) + eyeDot(Rr + 1.2 * s, y - 1.2 * s, r * 0.9);
      o += brow(L, y - 9 * s, 0) + pa(`M${R(Rr - 4 * s)} ${R(y - 9 * s)}Q${R(Rr)} ${R(y - 13 * s)} ${R(Rr + 4 * s)} ${R(y - 10 * s)}`, 'none', k);
      o += pa(`M${R(x - 2 * s)} ${R(m + 1 * s)}q${R(2 * s)} ${R(-2.4 * s)} ${R(4 * s)} 0t${R(4 * s)} 0`, 'none', k);
      o += ci(hx + hr * 0.85, hy - hr * 0.95, 2 * s + 0.4, '#fff', sw(1.6)) + ci(hx + hr * 1.05, hy - hr * 1.25, 3 * s + 0.6, '#fff', sw(1.6));
      break;
    case 'sad':
      o += eyeDot(L, y + 1 * s, r * 0.95) + eyeDot(Rr, y + 1 * s, r * 0.95);
      o += brow(L, y - 8 * s, 1.8) + brow(Rr, y - 8 * s, -1.8);
      o += pa(`M${R(x - 5 * s)} ${R(m + 3 * s)}Q${R(x)} ${R(m - 2.5 * s)} ${R(x + 5 * s)} ${R(m + 3 * s)}`, 'none', k);
      o += pa(`M${R(Rr + 3 * s)} ${R(y + 4 * s)}q${R(-3.2 * s)} ${R(5 * s)} 0 ${R(6.5 * s)}q${R(3.2 * s)} ${R(-1.5 * s)} 0 ${R(-6.5 * s)}Z`, TEAR, sw(1.4));
      break;
    case 'cheer':
      o += pa(`M${R(L - r)} ${R(y + r * 0.4)}Q${R(L)} ${R(y - r * 1.4)} ${R(L + r)} ${R(y + r * 0.4)}M${R(Rr - r)} ${R(y + r * 0.4)}Q${R(Rr)} ${R(y - r * 1.4)} ${R(Rr + r)} ${R(y + r * 0.4)}`, 'none', sw(Math.max(2.2, 3.2 * s)));
      o += smile(7, 12);
      o += sparkle(hx - hr - 3, hy - hr * 0.55, 5 * s + 1) + sparkle(hx + hr + 3, hy - hr * 0.85, 4 * s + 1);
      break;
    case 'wow':
      o += eyeDot(L, y - 0.5 * s, r * 1.25) + ci(L + r * 0.45, y - r * 0.2, r * 0.25, '#fff', NS) + eyeDot(Rr, y - 0.5 * s, r * 1.25) + ci(Rr + r * 0.45, y - r * 0.2, r * 0.25, '#fff', NS);
      o += pa(`M${R(L - 4 * s)} ${R(y - 10 * s)}Q${R(L)} ${R(y - 14 * s)} ${R(L + 4 * s)} ${R(y - 10 * s)}M${R(Rr - 4 * s)} ${R(y - 10 * s)}Q${R(Rr)} ${R(y - 14 * s)} ${R(Rr + 4 * s)} ${R(y - 10 * s)}`, 'none', k);
      o += el(x, m + 2 * s, 3.4 * s, 4.4 * s, MOUTH, sw(Math.max(1.6, 2.3 * s)));
      o += pa(`M${R(hx + hr * 0.75)} ${R(hy - hr * 0.95)}l3 -5M${R(hx + hr * 0.98)} ${R(hy - hr * 0.68)}l5 -3M${R(hx + hr * 0.5)} ${R(hy - hr * 1.08)}l0.5 -5.5`, 'none', sw(2.4));
      break;
    case 'smug': {
      const half = (ex) => pa(`M${R(ex - r)} ${R(y - r * 0.2)}Q${R(ex)} ${R(y - r * 0.55)} ${R(ex + r)} ${R(y - r * 0.2)}A${R(r)} ${R(r)} 0 0 1 ${R(ex - r)} ${R(y - r * 0.2)}Z`, INK, NS) + ci(ex - r * 0.3, y + r * 0.25, r * 0.3, '#fff', NS);
      o += half(L) + half(Rr);
      o += pa(`M${R(Rr - 3.5 * s)} ${R(y - 9 * s)}Q${R(Rr + 0.5 * s)} ${R(y - 12.5 * s)} ${R(Rr + 4.5 * s)} ${R(y - 10 * s)}`, 'none', k);
      o += pa(`M${R(x - 4 * s)} ${R(m)}Q${R(x + 2 * s)} ${R(m + 5.5 * s)} ${R(x + 7 * s)} ${R(m - 2.5 * s)}`, 'none', k) + sparkle(hx + hr + 2, hy - hr * 0.7, 3.5 * s + 1.5);
      break;
    }
    case 'sleep': {
      o += pa(`M${R(L - r)} ${R(y - r * 0.1)}Q${R(L)} ${R(y + r)} ${R(L + r)} ${R(y - r * 0.1)}M${R(Rr - r)} ${R(y - r * 0.1)}Q${R(Rr)} ${R(y + r)} ${R(Rr + r)} ${R(y - r * 0.1)}`, 'none', sw(Math.max(2, 2.8 * s)));
      o += el(x, m + 1.5 * s, 2 * s, 2.4 * s, MOUTH, sw(Math.max(1.4, 2 * s)));
      const z = (zx, zy, q) => pa(`M${R(zx)} ${R(zy)}h${R(q)}l${R(-q)} ${R(q)}h${R(q)}`, 'none', sw(2.4));
      o += z(hx + hr * 0.7, hy - hr * 1.05, 5) + z(hx + hr * 0.7 + 8, hy - hr * 1.05 - 9, 7);
      break;
    }
    default:
      o += eyeDot(L, y, r) + eyeDot(Rr, y, r);
      o += smile(5.5, 9);
  }
  return o;
}

// ---------------- Accessoires ----------------
function accessory(name, sp) {
  const [tx, ty] = sp.top, [hx, hy, hr] = sp.h, [fx, fy, s] = sp.f;
  const [nx, ny, nw, na] = sp.neck;
  switch (name) {
    case 'bow': {
      const x = tx - hr * 0.5, y = ty + hr * 0.12;
      return `<g transform="rotate(-18 ${R(x)} ${R(y)})">` + pa(`M${R(x)} ${R(y)}C${R(x - 6)} ${R(y - 9)} ${R(x - 13)} ${R(y - 4)} ${R(x - 11)} ${R(y + 2)}C${R(x - 9)} ${R(y + 7)} ${R(x - 4)} ${R(y + 4)} ${R(x)} ${R(y)}Z`, '#FF7FAE') +
        pa(mirror(`M${R(x)} ${R(y)}C${R(x - 6)} ${R(y - 9)} ${R(x - 13)} ${R(y - 4)} ${R(x - 11)} ${R(y + 2)}C${R(x - 9)} ${R(y + 7)} ${R(x - 4)} ${R(y + 4)} ${R(x)} ${R(y)}Z`, x), '#FF7FAE') + ci(x, y, 3.4, '#FF4F8E') + '</g>';
    }
    case 'flower': {
      const x = tx - hr * 0.55, y = ty + hr * 0.2;
      let o = '';
      for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * Math.PI / 180; o += ci(x + 5 * Math.cos(a), y + 5 * Math.sin(a), 4, '#fff', sw(2)); }
      return o + ci(x, y, 3.4, '#F7B500', sw(2));
    }
    case 'star': {
      const x = tx + hr * 0.5, y = ty + hr * 0.2;
      return pa(starPts(x, y, 8, 3.8, 5, -80), '#F7B500', sw(2.4)) + ci(x - 1.5, y - 1.5, 1.2, '#fff', NS);
    }
    case 'leaf':
      return pa(`M${tx} ${ty + 2}Q${tx + 1} ${ty - 6} ${tx - 1} ${ty - 10}`, 'none', sw(2.6)) +
        pa(`M${tx - 1} ${ty - 9}C${tx - 12} ${ty - 16} ${tx - 16} ${ty - 6} ${tx - 14} ${ty - 3}C${tx - 8} ${ty - 2} ${tx - 3} ${ty - 5} ${tx - 1} ${ty - 9}Z`, '#5CCB6F', sw(2.4)) +
        pa(`M${tx - 1} ${ty - 10}C${tx + 8} ${ty - 19} ${tx + 15} ${ty - 12} ${tx + 13} ${ty - 7}C${tx + 8} ${ty - 5} ${tx + 2} ${ty - 6} ${tx - 1} ${ty - 10}Z`, '#8EDB5A', sw(2.4));
    case 'crown': {
      const x = tx, y = ty + 3;
      return pa(`M${x - 11} ${y}L${x - 13} ${y - 14}L${x - 5.5} ${y - 7}L${x} ${y - 17}L${x + 5.5} ${y - 7}L${x + 13} ${y - 14}L${x + 11} ${y}Z`, '#F7B500', sw(2.6)) +
        ci(x, y - 4.5, 2, '#FF6F61', sw(1.4)) + ci(x - 13, y - 14, 1.8, '#fff', sw(1.2)) + ci(x + 13, y - 14, 1.8, '#fff', sw(1.2)) + ci(x, y - 17, 1.8, '#fff', sw(1.2));
    }
    case 'hat': {
      const [x, y, w] = sp.hat || [tx, ty + 5, Math.min(hr * 0.85, 17)];
      return pa(`M${R(x - w)} ${y}C${R(x - w)} ${y - 20} ${R(x + w)} ${y - 20} ${R(x + w)} ${y}Z`, '#FF6F61', sw(2.6)) +
        pa(`M${R(x - w * 0.55)} ${y - 13}Q${x} ${y - 16} ${R(x + w * 0.55)} ${y - 13}`, 'none', ` stroke="#fff" stroke-width="2.6"`) +
        `<rect x="${R(x - w - 2)}" y="${y - 4}" width="${R(w * 2 + 4)}" height="7" rx="3.5" fill="#FFF6E5"/>` + ci(x, y - 17, 4.6, '#fff', sw(2.4));
    }
    case 'headphones': {
      const top = ty - 3;
      return pa(`M${R(hx - hr - 1)} ${R(hy)}C${R(hx - hr - 1)} ${R(top - 6)} ${R(hx + hr + 1)} ${R(top - 6)} ${R(hx + hr + 1)} ${R(hy)}`, 'none', sw(6.5)) +
        pa(`M${R(hx - hr - 1)} ${R(hy)}C${R(hx - hr - 1)} ${R(top - 6)} ${R(hx + hr + 1)} ${R(top - 6)} ${R(hx + hr + 1)} ${R(hy)}`, 'none', ` stroke="#9B6DDE" stroke-width="2.4"`) +
        `<rect x="${R(hx - hr - 6)}" y="${R(hy - 8)}" width="10" height="16" rx="4.5" fill="#9B6DDE"/><rect x="${R(hx + hr - 4)}" y="${R(hy - 8)}" width="10" height="16" rx="4.5" fill="#9B6DDE"/>`;
    }
    case 'glasses': {
      const r = 7.6 * s, L = fx - 9 * s, Rr = fx + 9 * s;
      return ci(L, fy, r, '#fff', sw(2.4) + ' fill-opacity=".3"') + ci(Rr, fy, r, '#fff', sw(2.4) + ' fill-opacity=".3"') +
        pa(`M${R(L + r)} ${R(fy - 1)}Q${R(fx)} ${R(fy - 4)} ${R(Rr - r)} ${R(fy - 1)}`, 'none', sw(2.4));
    }
    case 'monocle': {
      const r = 7.8 * s, X = fx + 9 * s;
      return ci(X, fy, r, '#fff', ` stroke="#F7B500" stroke-width="3" fill-opacity=".25"`) + ci(X, fy, r + 1.6, 'none', sw(1.2)) +
        pa(`M${R(X + r * 0.6)} ${R(fy + r * 0.8)}q4 8 -2 16`, 'none', ` stroke="#F7B500" stroke-width="1.6"`);
    }
    case 'scarf': {
      const d = `M${R(nx - nw / 2)} ${ny - 2}Q${nx} ${ny + 7} ${R(nx + nw / 2)} ${ny - 2}`;
      return `<g transform="rotate(${na} ${nx} ${ny})">` +
        pa(`M${R(nx + nw * 0.15)} ${ny + 1}L${R(nx + nw * 0.15 + 2)} ${ny + 17}L${R(nx + nw * 0.15 + 9)} ${ny + 15}L${R(nx + nw * 0.15 + 5)} ${ny}Z`, '#4AA8F0', sw(2.4)) +
        pa(`M${R(nx + nw * 0.15 + 2)} ${ny + 12}L${R(nx + nw * 0.15 + 8)} ${ny + 10.5}`, 'none', ` stroke="#fff" stroke-width="2"`) +
        pa(d, 'none', sw(12)) + pa(d, 'none', ` stroke="#4AA8F0" stroke-width="7"`) + pa(d, 'none', ` stroke="#fff" stroke-width="7" stroke-dasharray="2.5 5" stroke-linecap="butt"`) + '</g>';
    }
    case 'bandana':
      return `<g transform="rotate(${na} ${nx} ${ny})">` +
        pa(`M${R(nx - nw / 2)} ${ny - 3}Q${nx} ${ny + 1} ${R(nx + nw / 2)} ${ny - 3}L${nx + 1} ${ny + 13}Z`, '#FF6F61', sw(2.4)) +
        ci(nx - 4, ny + 1, 1.4, '#fff', NS) + ci(nx + 4, ny + 1, 1.4, '#fff', NS) + ci(nx, ny + 6, 1.4, '#fff', NS) + '</g>';
  }
  return '';
}

// Fossil-Überlagerung: Rippen + Wirbel.
function skeletonOverlay(sp) {
  const [cx, cy, rx, ry] = sp.body;
  let d = `M${R(cx - rx * 0.8)} ${R(cy - ry * 0.75)}Q${R(cx)} ${R(cy - ry * 1.05)} ${R(cx + rx * 0.8)} ${R(cy - ry * 0.75)}`;
  for (const t of [-0.5, 0, 0.5]) {
    const x = cx + t * rx;
    d += `M${R(x)} ${R(cy - ry * 0.85)}Q${R(x + rx * 0.35)} ${R(cy)} ${R(x)} ${R(cy + ry * 0.7)}`;
  }
  return pa(d, 'none', ` stroke="#B79F78" stroke-width="2.6"`);
}

function colorsFor(o) {
  if (o.skeleton) return { b: '#F6EEDC', l: '#FFFBF2', d: '#DCCBA6', m: '#E6D9BD', a: '#FFFFFF', edge: '#9C8560', lite: o.lite };
  const b = o.color || SPECIES_COLORS[o.species] || PALETTE.fern;
  return { b, l: o.belly || lighten(b, 0.62), d: shade(b, 0.2), m: shade(b, 0.14), a: CREAM, edge: shade(b, 0.4), lite: o.lite };
}
// Knet-Verlauf: jede Fläche in Körperfarbe wird oben heller und unten satter.
function clay(c) {
  const id = 'k' + c.slice(1);
  return `<linearGradient id="${id}" x1=".35" y1="0" x2=".55" y2="1"><stop offset="0" stop-color="${lighten(c, 0.26)}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, 0.13)}"/></linearGradient>`;
}

const cache = new Map();
const memo = (key, fn) => {
  let v = cache.get(key);
  if (v === undefined) { v = fn(); if (cache.size > 2000) cache.clear(); cache.set(key, v); }
  return v;
};

// Innenleben (ohne <svg>) – für Verschachtelung in Karten und Szenen.
export function dinoInner(opts = {}) {
  const o = { species: 'rex', mood: 'happy', accessory: 'none', ...opts };
  const key = 'di|' + [o.species, o.color, o.belly, o.mood, o.accessory, o.skeleton ? 1 : 0, o.flip ? 1 : 0, o.lite ? 1 : 0].join('|');
  return memo(key, () => {
    const make = SP[o.species] || SP.rex;
    const C = colorsFor(o);
    const sp = make(C);
    const soft = (t) => t.replaceAll(`fill="${C.b}"`, `fill="url(#k${C.b.slice(1)})"`).replaceAll(`fill="${C.d}"`, `fill="url(#k${C.d.slice(1)})"`);
    let body = soft(sp.pre) + (o.skeleton ? skeletonOverlay(sp) : '') + G(3) + face(sp, o.mood, o.skeleton) + '</g>' + (sp.post || '');
    if (o.accessory && o.accessory !== 'none') body += G(2.2, '#5A4A63') + accessory(o.accessory, sp) + '</g>';
    const g = '<defs>' + clay(C.b) + clay(C.d) + '</defs>' + G(2.2, C.edge) + body + '</g>';
    return o.flip ? `<g transform="matrix(-1 0 0 1 120 0)">${g}</g>` : g;
  });
}
export function dinoSVG(opts = {}) {
  const key = 'd|' + JSON.stringify(opts);
  return memo(key, () => svgOpen('0 0 120 120') + dinoInner(opts) + '</svg>');
}
// Verschachtelbares Mini-SVG an Position.
export function dinoAt(opts, x, y, size) {
  return `<svg x="${R(x)}" y="${R(y)}" width="${R(size)}" height="${R(size)}" viewBox="0 0 120 120" overflow="visible">${dinoInner(opts)}</svg>`;
}

// ---------------- Ei ----------------
export function eggSVG(opts = {}) {
  const col = opts.color || '#BFE7C8', cr = Math.max(0, Math.min(2, opts.cracked | 0));
  return memo('egg|' + col + cr, () => {
    const dk = shade(col, 0.12), egg = 'M60 12C82 12 98 48 98 72C98 96 82 110 60 110C38 110 22 96 22 72C22 48 38 12 60 12Z';
    let o = svgOpen('0 0 120 120') + `<defs>${clay(col)}</defs>` + G(2.4, shade(col, 0.4));
    if (cr < 2) {
      o += pa(egg, `url(#k${col.slice(1)})`) + ci(44, 58, 6, dk, NS) + ci(72, 44, 4.5, dk, NS) + ci(76, 82, 7, dk, NS) + ci(48, 90, 4, dk, NS) +
        pa('M40 34Q46 24 54 20', 'none', ` stroke="#fff" stroke-width="4" opacity=".8"`);
      if (cr === 1) o += pa('M34 64L44 58L50 66L60 56L68 66L76 58L86 64', 'none', sw(3)) + sparkle(96, 30, 6);
    } else {
      // offen: Schale unten, zwei Äuglein schauen heraus
      o += pa('M28 60C24 44 40 22 60 22C80 22 96 44 92 60Z', '#5B4A78') +
        ci(48, 50, 5.4, '#fff', NS) + ci(72, 50, 5.4, '#fff', NS) + ci(49, 51, 3.2, INK, NS) + ci(73, 51, 3.2, INK, NS) + ci(48, 49.5, 1.1, '#fff', NS) + ci(72, 49.5, 1.1, '#fff', NS) +
        pa('M24 66L34 56L42 64L52 54L60 64L68 54L78 64L86 56L96 66C98 92 82 110 60 110C38 110 22 92 24 66Z', `url(#k${col.slice(1)})`) +
        ci(46, 88, 5, dk, NS) + ci(76, 82, 6, dk, NS) +
        pa('M36 20L44 30M84 18L78 28M60 8V18', 'none', sw(2.6)) + sparkle(100, 36, 6) + sparkle(18, 40, 5);
    }
    return o + '</g></svg>';
  });
}

// ---------------- Decks ----------------
const DK = (name, main, species) => ({ name, main, dark: darken(main, 0.38), light: lighten(main, 0.55), species });
export const DECKS = {
  nest: {
    id: 'nest', name: 'Nest', desc: 'Eine sonnige Farnlichtung voller frisch geschlüpfter Dino-Babys.',
    colors: [DK('Farn', '#3DBB78', 'tri'), DK('Koralle', '#FF6F61', 'rex'), DK('Himmel', '#4AA8F0', 'bronto'), DK('Sonne', '#F7B500', 'stego')],
    table: { bg: 'radial-gradient(120% 70% at 50% 0%, #8FD68A 0%, #4FAE6A 45%, #2E7D52 100%)', felt: '#3F9A60', accent: '#F7B500', ink: '#173B26' },
    back: { a: '#3DBB78', b: '#FFF6E5' },
    comet: { bg: '#2C4A6E', bg2: '#1C3352', core: '#FFD84A', tail: ['#FF6F61', '#F7B500', '#3DBB78', '#4AA8F0', '#9B6DDE'], extra: 'leaf' },
  },
  vulkan: {
    id: 'vulkan', name: 'Vulkan', desc: 'Feurige Dinos am glühenden Lavastrom – heiß, aber kuschelig.',
    colors: [DK('Glut', '#EE4B3B', 'rex'), DK('Magma', '#FFAE1A', 'spino'), DK('Basalt', '#25ABA0', 'dimetro'), DK('Amethyst', '#8E5BD6', 'pachy')],
    table: { bg: 'radial-gradient(130% 60% at 50% 110%, #FF7A2F 0%, #B8321F 30%, #4A1F2A 70%, #2A1620 100%)', felt: '#4A2230', accent: '#FF9A2E', ink: '#FFE9D6' },
    back: { a: '#3A1F2B', b: '#FF7A2F' },
    comet: { bg: '#3A1621', bg2: '#22101A', core: '#FF8A2A', tail: ['#FFE066', '#FFB21E', '#FF6F3C', '#EE4B3B', '#B8321F'], extra: 'fire' },
  },
  eiszeit: {
    id: 'eiszeit', name: 'Eiszeit', desc: 'Flauschige Dinos mit Schal und Mütze im glitzernden Schnee.',
    colors: [DK('Himbeere', '#E8538A', 'pachy'), DK('Gletscher', '#3D9BE6', 'anky'), DK('Tanne', '#2DA36C', 'bronto'), DK('Honig', '#F2A531', 'stego')],
    table: { bg: 'linear-gradient(180deg, #E8F6FF 0%, #BFE3F7 55%, #9ACDEB 100%)', felt: '#BFE3F7', accent: '#3D9BE6', ink: '#1F3A52' },
    back: { a: '#7FC4EE', b: '#FFFFFF' },
    comet: { bg: '#5C8FC2', bg2: '#3D6E9F', core: '#FFFFFF', tail: ['#FFFFFF', '#D6F0FF', '#9FD8FF', '#7FC4EE', '#B9A6F2'], extra: 'ice' },
  },
  urmeer: {
    id: 'urmeer', name: 'Urmeer', desc: 'Abtauchen zu Plesiosauriern, Ammoniten und blubbernden Blasen.',
    colors: [DK('Koralle', '#FF6B5E', 'spino'), DK('Seestern', '#F5B731', 'para'), DK('Lagune', '#18B3A3', 'plesio'), DK('Seeigel', '#9767DB', 'tri')],
    table: { bg: 'linear-gradient(180deg, #4FC3E8 0%, #2389C9 45%, #164F8F 100%)', felt: '#1E6FAE', accent: '#7FF0E0', ink: '#E8FAFF' },
    back: { a: '#1E78BE', b: '#7FE3F0' },
    comet: { bg: '#174A86', bg2: '#0F335F', core: '#FFB3C7', tail: ['#7FF0E0', '#4FC3E8', '#9FD8FF', '#FFB3C7', '#F5B731'], extra: 'bubbles' },
  },
  klippen: {
    id: 'klippen', name: 'Klippen', desc: 'Hoch über den Wolken segeln Pteranodons im Wind.',
    colors: [DK('Himmel', '#3E9FEA', 'ptero'), DK('Abendrot', '#F2615A', 'raptor'), DK('Löwenzahn', '#F5B82E', 'para'), DK('Flieder', '#9B6DDE', 'pachy')],
    table: { bg: 'linear-gradient(180deg, #9ED8FF 0%, #CDEBFF 50%, #FFE3C4 100%)', felt: '#BFE2FA', accent: '#F2615A', ink: '#1E3A5C' },
    back: { a: '#5BB2F2', b: '#FFFFFF' },
    comet: { bg: '#3F7FC6', bg2: '#F29B7A', core: '#FFE066', tail: ['#FFFFFF', '#FFE066', '#FFB38A', '#F2615A', '#9B6DDE'], extra: 'cloud' },
  },
  museum: {
    id: 'museum', name: 'Museum', desc: 'Nachts im Museum: niedliche Fossilien und funkelnder Bernstein.',
    colors: [DK('Bernstein', '#E8922A', 'rex'), DK('Jade', '#22A38A', 'tri'), DK('Rubin', '#D8435F', 'stego'), DK('Lapis', '#3B6CD0', 'bronto')],
    table: { bg: 'radial-gradient(110% 70% at 50% 20%, #6E5546 0%, #4A372E 55%, #2B201B 100%)', felt: '#5A4438', accent: '#F2B544', ink: '#FFF1DC' },
    back: { a: '#5A4438', b: '#F2B544' },
    comet: { bg: '#3B2C25', bg2: '#241A16', core: '#F2B544', tail: ['#FFE6A8', '#F2B544', '#E8922A', '#C0602A', '#8A4A2A'], extra: 'amber' },
  },
};

// ---------------- Karten ----------------
// Dino-Fußabdruck (3 Zehen)
const footD = (x, y, s, a) => {
  const c = Math.cos((a * Math.PI) / 180), n = Math.sin((a * Math.PI) / 180);
  return [[0, 3, 5.2], [-5.4, -5, 2.6], [0, -7.5, 2.7], [5.4, -5, 2.6]].map(([u, v, r]) => {
    const X = x + (u * c - v * n) * s, Y = y + (u * n + v * c) * s, q = R(r * s);
    return `M${R(X - q)} ${R(Y)}a${q} ${q} 0 1 0 ${R(2 * q)} 0a${q} ${q} 0 1 0 ${R(-2 * q)} 0`;
  }).join('');
};
const foot = (x, y, s, a, f, x2 = '') => `<path d="${footD(x, y, s, a)}" fill="${f}"${x2}/>`;
const flake = (x, y, s, f) => `<path d="M${x} ${y - s}V${y + s}M${R(x - s * 0.87)} ${R(y - s / 2)}L${R(x + s * 0.87)} ${R(y + s / 2)}M${R(x - s * 0.87)} ${R(y + s / 2)}L${R(x + s * 0.87)} ${R(y - s / 2)}" stroke="${f}" stroke-width="${R(s / 3.5)}" stroke-linecap="round" fill="none"/>`;
const cloud = (x, y, s, f, st = '') => `<path d="M${R(x - 14 * s)} ${R(y)}a${R(6 * s)} ${R(6 * s)} 0 0 1 ${R(6 * s)}-${R(7 * s)}a${R(8 * s)} ${R(8 * s)} 0 0 1 ${R(15 * s)}-${R(2 * s)}a${R(6 * s)} ${R(6 * s)} 0 0 1 ${R(8 * s)} ${R(9 * s)}Z" fill="${f}"${st}/>`;
const bone = (x, y, s, a, f) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})" fill="${f}"><rect x="-8" y="-1.8" width="16" height="3.6" rx="1.8"/><circle cx="-8" cy="-2.2" r="2.6"/><circle cx="-8" cy="2.2" r="2.6"/><circle cx="8" cy="-2.2" r="2.6"/><circle cx="8" cy="2.2" r="2.6"/></g>`;

// Zahl auf der Karte.
const num = (v, x, y, size, fill) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" font-family="${FONT}" font-weight="600"${v >= 10 ? ` letter-spacing="${R(-size * 0.05)}"` : ''}>${v}</text>`;
const PAPER = '#FFFDF9';
// Zahlenfarbe: kräftig genug für helles Papier (Gelbtöne werden dunkler).
const inkOf = (c) => {
  const [r, g, b] = hexRgb(c);
  if (r > 220 && g > 140 && b < 90) return mix(c, '#D85A00', 0.52);
  return shade(c, 0.06);
};

// card: Kartenwert. o.as: Zahl, die ein Komet gerade vertritt. o.strip: nur der Kopfstreifen
// zählt (verdeckt liegende Karte in einer Ablage), dann steht die Zahl klein ganz oben.
export function cardSVG(card, deckId = 'nest', o = {}) {
  return memo('c|' + card + '|' + deckId + '|' + (o.as || '') + (o.strip ? 's' : o.mini ? 'm' : o.left ? 'l' : ''), () => {
    const deck = DECKS[deckId] || DECKS.nest;
    if (!card) return cometCard(deck, o);
    const c = deck.colors[(card >> 4) & 3], v = card & 15, main = inkOf(c.main);
    const skel = deck.id === 'museum';
    const open = svgOpen('0 0 100 140') + `<rect width="100" height="140" fill="${PAPER}"/>`;
    if (o.mini) return svgOpen('0 0 100 140') + `<rect width="100" height="140" fill="${PAPER}"/><ellipse cx="50" cy="150" rx="74" ry="34" fill="${lighten(c.main, 0.45)}"/>` + num(v, 50, 90, v >= 10 ? 74 : 84, main) + '</svg>';
    if (o.strip) return open + `<rect width="100" height="140" fill="${lighten(c.main, 0.8)}"/>` + num(v, 50, 26, 28, main) + '</svg>';
    return open + `<ellipse cx="50" cy="146" rx="74" ry="56" fill="${lighten(c.main, 0.62)}"/><ellipse cx="50" cy="156" rx="74" ry="40" fill="${lighten(c.main, 0.4)}"/>` +
      num(v, o.left ? (v >= 10 ? 38 : 31) : 50, 69, 74, main) +
      dinoAt({ species: c.species, color: skel ? undefined : c.main, mood: 'happy', skeleton: skel }, 12, 66, 76) + '</svg>';
  });
}

function cometCard(deck, o) {
  const k = deck.comet, id = 'km' + deck.id, v = o.as;
  let s = svgOpen('0 0 100 140') + `<defs><linearGradient id="${id}" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="${lighten(k.bg, 0.12)}"/><stop offset="1" stop-color="${k.bg2}"/></linearGradient></defs><rect width="100" height="140" fill="url(#${id})"/>`;
  if (o.mini) return s + `<path d="${starPts(50, 68, 30, 14)}" fill="#FFD84A" stroke="#FFD84A" stroke-width="6" stroke-linejoin="round"/></svg>`;
  if (o.strip) return s + `<path d="${starPts(50, 17, 11, 5)}" fill="#FFD84A" stroke="#FFD84A" stroke-width="2" stroke-linejoin="round"/></svg>`;
  s += `<g fill="#fff">${[[14, 30, 1.5], [34, 14, 1.1], [88, 78, 1.5], [12, 74, 1.1], [80, 126, 1.6], [90, 112, 1]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" opacity=".8"/>`).join('')}</g>`;
  // Schweif: fünf Farbbänder, die zum Kern hin zusammenlaufen
  k.tail.forEach((col, i) => {
    const a = i - 2;
    s += `<path d="M${R(44 + a * 6.2)} ${R(96 + a * 3.4)}Q${R(66 + a * 6)} ${R(62 + a * 5)} ${R(112 + a * 4)} ${R(8 + a * 11)}" stroke="${col}" stroke-width="8.2" fill="none" stroke-linecap="round"${v ? ' opacity=".5"' : ''}/>`;
  });
  s += `<circle cx="42" cy="99" r="31" fill="${k.core}" opacity=".22"/><defs>${clay(k.core)}</defs><circle cx="42" cy="99" r="23" fill="url(#k${k.core.slice(1)})"/>` +
    `<path d="M27 91Q30 83 38 81" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>` +
    eyeDot(34, 99, 4.4) + eyeDot(51, 99, 4.4) + el(27.5, 107, 3.6, 2.2, BLUSH, NS + ' opacity=".7"') + el(57, 107, 3.6, 2.2, BLUSH, NS + ' opacity=".7"') +
    `<path d="M38 106Q42.5 113 47 106Z" fill="${MOUTH}" stroke="${MOUTH}" stroke-width="1.4" stroke-linejoin="round"/>`;
  if (v) s += `<g stroke="${k.bg2}" stroke-width="9" stroke-linejoin="round" paint-order="stroke">${num(v, 50, 69, 74, '#fff')}</g>`;
  return s + '</svg>';
}

// ---------------- Kartenrücken ----------------
export const BACKS = [
  { id: 'nest', name: 'Nest' }, { id: 'vulkan', name: 'Vulkan' }, { id: 'eiszeit', name: 'Eiszeit' },
  { id: 'urmeer', name: 'Urmeer' }, { id: 'klippen', name: 'Klippen' }, { id: 'museum', name: 'Museum' },
  { id: 'sterne', name: 'Sternenhimmel' }, { id: 'streifen', name: 'Zuckerstreifen' }, { id: 'tatzen', name: 'Tatzenspur' },
  { id: 'bernstein', name: 'Bernstein' }, { id: 'regenbogen', name: 'Regenbogen' }, { id: 'nacht', name: 'Gute Nacht' },
];
const grid = (fn, cols = 4, rows = 6, ox = 12.5, oy = 11.7, dx = 25, dy = 23.3) => {
  let o = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) o += fn(ox + c * dx + (r % 2 ? dx / 2 : 0), oy + r * dy, r, c);
  return o;
};
export function cardBackSVG(backId = 'nest') {
  return memo('b|' + backId, () => {
    let bg = '#3DBB78', pat = '', emb = '';
    const egg = (x, y, f, s = 1) => `<path d="M${x} ${y - 16 * s}C${x + 11 * s} ${y - 16 * s} ${x + 15 * s} ${y + 2 * s} ${x + 15 * s} ${y + 6 * s}C${x + 15 * s} ${y + 15 * s} ${x + 8 * s} ${y + 19 * s} ${x} ${y + 19 * s}C${x - 8 * s} ${y + 19 * s} ${x - 15 * s} ${y + 15 * s} ${x - 15 * s} ${y + 6 * s}C${x - 15 * s} ${y + 2 * s} ${x - 11 * s} ${y - 16 * s} ${x} ${y - 16 * s}Z" fill="${f}" stroke="${shade(bg, 0.42)}" stroke-width="3"/>`;
    const medal = (fill, inner) => `<circle cx="50" cy="70" r="27" fill="${fill}" stroke="${shade(bg, 0.42)}" stroke-width="3"/>` + inner;
    switch (backId) {
      case 'vulkan':
        bg = '#3A1F2B';
        pat = grid((x, y) => `<circle cx="${x}" cy="${y}" r="3" fill="#FF7A2F" opacity=".55"/>`);
        emb = medal('#FFD9B0', `<path d="M30 86L44 56H56L70 86Z" fill="#8A4E5A" stroke="${shade(bg, 0.42)}" stroke-width="3" stroke-linejoin="round"/><path d="M44 56Q50 66 56 56L58 62Q52 74 48 70Q46 64 42 62Z" fill="#FF7A2F" stroke="${shade(bg, 0.42)}" stroke-width="2" stroke-linejoin="round"/><circle cx="44" cy="46" r="5" fill="#FFB21E" stroke="${shade(bg, 0.42)}" stroke-width="2"/><circle cx="55" cy="40" r="4" fill="#FF7A2F" stroke="${shade(bg, 0.42)}" stroke-width="2"/>`);
        break;
      case 'eiszeit':
        bg = '#7FC4EE';
        pat = grid((x, y) => flake(x, y, 4.5, '#fff'));
        emb = medal('#D6F0FF', flake(50, 70, 15, '#4AA8F0') + flake(50, 70, 15, 'none'));
        break;
      case 'urmeer': {
        bg = '#1E78BE';
        pat = grid((x, y) => `<circle cx="${x}" cy="${y}" r="3.5" fill="none" stroke="#7FE3F0" stroke-width="1.6" opacity=".7"/>`);
        emb = medal('#FFB38A', `<circle cx="50" cy="70" r="18" fill="#FFD6B8" stroke="${shade(bg, 0.42)}" stroke-width="2.6"/><path d="M50 70a3 3 0 0 1 4 3a7 7 0 0 1 -9 3a10 10 0 0 1 4 -15a14 14 0 0 1 14 13a17 17 0 0 1 -9 15" fill="none" stroke="${shade(bg, 0.42)}" stroke-width="2.6" stroke-linecap="round"/>`);
        break;
      }
      case 'klippen':
        bg = '#5BB2F2';
        pat = grid((x, y, r) => (r % 2 ? '' : cloud(x + 7, y + 3, 0.5, '#fff')) + (r % 2 ? `<circle cx="${x}" cy="${y}" r="1.6" fill="#fff"/>` : ''));
        emb = medal('#FFFFFF', `<path d="M50 72C42 62 30 60 22 62C30 66 34 70 36 76C42 72 46 74 50 78C54 74 58 72 64 76C66 70 70 66 78 62C70 60 58 62 50 72Z" fill="#9B6DDE" stroke="${shade(bg, 0.42)}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="50" cy="66" r="6" fill="#9B6DDE" stroke="${shade(bg, 0.42)}" stroke-width="2.6"/><path d="M54 66l10 2-10 3Z" fill="#F7B500" stroke="${shade(bg, 0.42)}" stroke-width="2" stroke-linejoin="round"/>`);
        break;
      case 'museum':
        bg = '#5A4438';
        pat = grid((x, y, r, c) => bone(x, y, 0.45, (r + c) % 2 ? 30 : -30, '#F2B544'));
        emb = medal('#F2B544', dinoAt({ species: 'rex', skeleton: true, mood: 'happy' }, 22, 38, 56));
        break;
      case 'sterne':
        bg = '#22305E';
        pat = grid((x, y, r, c) => `<path d="${starPts(x, y, (r + c) % 3 ? 3 : 4.5, (r + c) % 3 ? 1.3 : 2)}" fill="${(r + c) % 2 ? '#FFD84A' : '#fff'}"/>`);
        emb = medal('#FFD84A', `<path d="${starPts(50, 71, 17, 8)}" fill="#fff" stroke="${shade(bg, 0.42)}" stroke-width="3" stroke-linejoin="round"/>`);
        break;
      case 'streifen':
        bg = '#FF9FB8';
        for (let i = -6; i < 12; i++) pat += `<path d="M${i * 16} 0l-60 140" stroke="#fff" stroke-width="7" opacity=".55"/>`;
        emb = medal('#FFF6E5', `<path d="M50 84C30 70 34 54 44 56C48 57 50 61 50 61C50 61 52 57 56 56C66 54 70 70 50 84Z" fill="#FF6F61" stroke="${shade(bg, 0.42)}" stroke-width="3" stroke-linejoin="round"/>`);
        break;
      case 'tatzen':
        bg = '#F2A531';
        pat = grid((x, y, r, c) => foot(x, y, 0.55, (r % 2 ? 15 : -15), '#8A5A1E'), 4, 6);
        emb = medal('#FFF6E5', foot(50, 72, 1.6, 0, '#F2A531', ` stroke="${shade(bg, 0.42)}" stroke-width="1.8"`));
        break;
      case 'bernstein':
        bg = '#C9741F';
        pat = grid((x, y) => `<path d="M${x} ${y - 4}l4 4-4 5-4-5Z" fill="#FFD27A" opacity=".5"/>`);
        emb = `<path d="M50 38L74 56L66 98H34L26 56Z" fill="#F2B544" stroke="${shade(bg, 0.42)}" stroke-width="3" stroke-linejoin="round"/><path d="M50 38L50 98M26 56L74 56" stroke="#fff" stroke-width="1.6" opacity=".45"/>` +
          `<g stroke="${shade(bg, 0.42)}" stroke-width="1.8" stroke-linecap="round" fill="none"><ellipse cx="50" cy="76" rx="5" ry="7" fill="#8A4A2A"/><path d="M45 72l-6-4M45 78l-6 2M55 72l6-4M55 78l6 2"/><ellipse cx="42" cy="66" rx="6" ry="3" fill="#fff" opacity=".7" transform="rotate(30 42 66)"/><ellipse cx="58" cy="66" rx="6" ry="3" fill="#fff" opacity=".7" transform="rotate(-30 58 66)"/></g><circle cx="48" cy="70" r="1.4" fill="#fff"/><circle cx="52" cy="70" r="1.4" fill="#fff"/>`;
        break;
      case 'regenbogen': {
        bg = '#FFF6E5';
        const cols = ['#FF6F61', '#F7B500', '#3DBB78', '#4AA8F0', '#9B6DDE'];
        cols.forEach((cl, i) => { pat += `<path d="M${-10 + i * 9} 140A${60 - i * 9} ${60 - i * 9} 0 0 1 ${110 - i * 9} 140" stroke="${cl}" stroke-width="9" fill="none"/><path d="M${-10 + i * 9} 0A${60 - i * 9} ${60 - i * 9} 0 0 0 ${110 - i * 9} 0" stroke="${cl}" stroke-width="9" fill="none"/>`; });
        emb = medal('#fff', cloud(50, 76, 1.2, '#fff', ` stroke="${shade(bg, 0.42)}" stroke-width="2.4"`) + `<path d="M36 64a14 14 0 0 1 28 0" stroke="#FF6F61" stroke-width="4" fill="none"/><path d="M41 64a9 9 0 0 1 18 0" stroke="#4AA8F0" stroke-width="4" fill="none"/>`);
        break;
      }
      case 'nacht':
        bg = '#2A2F5E';
        pat = grid((x, y, r, c) => ((r + c) % 3 ? `<circle cx="${x}" cy="${y}" r="1.3" fill="#fff" opacity=".8"/>` : `<path d="${starPts(x, y, 3.4, 1.4)}" fill="#FFD84A"/>`));
        emb = `<circle cx="50" cy="70" r="27" fill="#3D4480" stroke="${shade(bg, 0.42)}" stroke-width="3"/><path d="M58 48A22 22 0 1 0 72 76A17 17 0 1 1 58 48Z" fill="#FFE27A" stroke="${shade(bg, 0.42)}" stroke-width="3" stroke-linejoin="round"/>` + `<path d="M52 66h6l-6 6h6M60 56h8l-8 8h8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
        break;
      default: // nest
        bg = '#3DBB78';
        pat = grid((x, y, r) => foot(x, y, 0.55, r % 2 ? 20 : -20, '#2E9A60'));
        emb = medal('#FFF6E5', egg(50, 69, '#BFE7C8', 1) + `<path d="M37 70l6-5 5 6 6-6 5 6 5-4" fill="none" stroke="${shade(bg, 0.42)}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="44" cy="58" r="3" fill="#8FD18F"/><circle cx="56" cy="80" r="3.5" fill="#8FD18F"/>`);
    }
    return svgOpen('0 0 100 140') + `<rect width="100" height="140" fill="${bg}"/>` + pat +
      `<rect x="5" y="5" width="90" height="130" rx="9" fill="none" stroke="#fff" stroke-width="3" opacity=".9"/>` + emb + '</svg>';
  });
}

// ---------------- Icons ----------------
const IC = {
  star: `<path d="${starPts(12, 12.6, 10.5, 4.8)}" fill="#FFB91D" stroke="#FFB91D" stroke-width="2" stroke-linejoin="round"/><path d="M12 2.8L14.6 9.3L22 10L16.4 14.800L18.2 21.400L12 17.600Z" fill="#F79A0B" opacity=".55"/>`,
  starEmpty: `<path d="${starPts(12, 12.6, 10.5, 4.8)}" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" opacity=".28"/>`,
  shell: `<path d="M12 3C6 3 2 7.5 3 12.5L9.2 19.500H14.800L21 12.500C22 7.5 18 3 12 3Z" fill="#FF8E78"/><path d="M12 19L6 7.200M12 19L9 4.600M12 19L15 4.600M12 19L18 7.2" stroke="#fff" stroke-opacity=".6" stroke-width="1.5" stroke-linecap="round"/><path d="M8.6 18.600H15.400L14.4 21.800H9.600Z" fill="#E9664F"/>`,
  comet: `<path d="M3 21L11 13M5 14L10 11M10 19L13 14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="15" cy="9" r="5.2" fill="currentColor"/>`,
  lock: `<rect x="5" y="10.5" width="14" height="10.5" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="15.2" r="1.6" fill="#fff"/>`,
  gear: (() => { let d = ''; for (let i = 0; i < 16; i++) { const r = i % 2 ? 7.4 : 10.2, a = ((i * 22.5 - 11.25) * Math.PI) / 180, b = ((i * 22.5 + 11.25) * Math.PI) / 180; d += `${i ? 'L' : 'M'}${R(12 + r * Math.cos(a))} ${R(12 + r * Math.sin(a))}L${R(12 + r * Math.cos(b))} ${R(12 + r * Math.sin(b))}`; } return `<path d="${d}Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/>`; })(),
  trophy: `<g fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4H17V9A5 5 0 0 1 7 9Z" fill="currentColor"/><path d="M7 6H4.5A3 3 0 0 0 7.5 11M17 6H19.5A3 3 0 0 1 16.5 11M12 14V18M8 20.5H16M9.5 18H14.5"/></g>`,
  book: `<path d="M3 5.5C6 4.5 9 4.5 12 6.5C15 4.5 18 4.5 21 5.5V19C18 18 15 18 12 20C9 18 6 18 3 19Z M12 6.5V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`,
  map: `<path d="M3 6.5L9 4L15 6.5L21 4V17.5L15 20L9 17.5L3 20Z M9 4V17.5 M15 6.5V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`,
  home: `<path d="M3 11.5L12 4L21 11.5M5.5 10V20H18.5V10M10 20V15H14V20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
  shop: `<path d="M3.5 9L5.5 4H18.5L20.5 9M3.5 9a2.8 2.8 0 0 0 5.6 0a2.9 2.9 0 0 0 5.8 0a2.8 2.8 0 0 0 5.6 0M5 11.5V20H19V11.5M10 20V15H14V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  back: `<path d="M15 5L8 12L15 19" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<path d="M6 6L18 18M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`,
  sound: `<path d="M4 9H8L13 5V19L8 15H4Z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  soundOff: `<path d="M4 9H8L13 5V19L8 15H4Z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 9.5L21 14.5M21 9.5L16 14.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`,
  music: `<path d="M9 18V6.5L19 4.5V16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.8" fill="currentColor"/><circle cx="16.5" cy="16" r="2.8" fill="currentColor"/>`,
  hint: `<path d="M9 17.5h6M10 20.5h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0 0 12 3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 8.5a2.5 2.5 0 0 1 2-1.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/>`,
  flame: `<path d="M12 2.5C14 6.5 19 8.5 19 14.5a7 7 0 0 1-14 0c0-3 1.5-4.5 3-6.5c.3 2 1.2 3 2.4 3.4C10 8 10.5 5 12 2.5Z" fill="#FF6F4F"/><path d="M12 12c1.5 1.5 3.5 2.6 3.5 4.8a3.5 3.5 0 0 1-7 0c0-1.8 1.6-2.6 3.5-4.8Z" fill="#F7B500"/>`,
  check: `<path d="M5 12.5L10 17.5L19 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  calendar: `<rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 10H20.5M8 3V7M16 3V7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="7" y="13" width="4" height="4" rx="1" fill="currentColor"/>`,
  play: `<path d="M8 5L19 12L8 19Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`,
  chart: `<path d="M5 20V13M12 20V5.5M19 20V10" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>`,
  gift: `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><rect x="4.5" y="10.5" width="15" height="10" rx="1.5"/><rect x="3" y="7" width="18" height="3.5" rx="1"/><path d="M12 7V20.5M12 7C10 2.5 5.5 4 8 7M12 7C14 2.5 18.5 4 16 7"/></g>`,
  medal: `<path d="M8 2.5L10.5 9.5M16 2.5L13.5 9.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="15" r="6" fill="currentColor"/><path d="${starPts(12, 15.3, 3.6, 1.6)}" fill="#fff"/>`,
  swap: `<path d="M4 8H18L14.5 4.5M20 16H6L9.5 19.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  eye: `<path d="M2 12C5 6 19 6 22 12C19 18 5 18 2 12Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>`,
  undo: `<path d="M9 14L4 9L9 4M4 9H14.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  wind: `<path d="M3 8.5H14a3 3 0 1 0-3-3M3 12.5H19a3 3 0 1 1-3 3M3 16.5H9" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>`,
  crown: `<path d="M4 18L3 7.5L8.5 12L12 5L15.5 12L21 7.5L20 18Z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4.5 20.5H19.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  footprint: `<g fill="currentColor"><ellipse cx="12" cy="16" rx="5" ry="5.2"/><ellipse cx="6.2" cy="8.6" rx="2.1" ry="3.8" transform="rotate(-25 6.2 8.6)"/><ellipse cx="12" cy="6" rx="2.1" ry="4"/><ellipse cx="17.8" cy="8.6" rx="2.1" ry="3.8" transform="rotate(25 17.8 8.6)"/></g>`,
  cards: `<rect x="3.5" y="5.5" width="11" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2" transform="rotate(-12 9 13)"/><rect x="9.5" y="4" width="11" height="15" rx="2" fill="currentColor" stroke="currentColor" stroke-width="2" transform="rotate(8 15 11.5)"/>`,
  info: `<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11V17" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="7.5" r="1.5" fill="currentColor"/>`,
  tower: `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="4" y="15" width="16" height="6" rx="1.5"/><rect x="6.5" y="9" width="11" height="6" rx="1.5"/><rect x="9" y="3" width="6" height="6" rx="1.5" fill="currentColor"/></g>`,
  heart: `<path d="M12 20.5C4 15 2.5 11 3.5 7.8C4.6 4.6 8.6 3.6 12 7.2C15.4 3.6 19.4 4.6 20.5 7.8C21.5 11 20 15 12 20.5Z" fill="currentColor"/>`,
  sparkle: `<path d="M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z" fill="currentColor"/>`,
  egg: `<path d="M12 2.5C16.5 2.5 19.5 10 19.5 14A7.5 7.5 0 0 1 4.5 14C4.5 10 7.5 2.5 12 2.5Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 13l3-2 3 3 3-3 3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  plus: `<path d="M12 5V19M5 12H19" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`,
  user: `<circle cx="12" cy="8.5" r="4" fill="currentColor"/><path d="M4 20.5a8 8 0 0 1 16 0Z" fill="currentColor"/>`,
  robot: `<rect x="4.5" y="7.5" width="15" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9.5" cy="13" r="1.6" fill="currentColor"/><circle cx="14.5" cy="13" r="1.6" fill="currentColor"/><path d="M12 7.5V4M2.5 12.5V15.5M21.5 12.5V15.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="3.5" r="1.4" fill="currentColor"/>`,
};
export const ICON_NAMES = Object.keys(IC);
export function icon(name) {
  return memo('i|' + name, () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">${IC[name] || IC.info}</svg>`);
}

// ---------------- App-Symbol (200×200, randlos) ----------------
export function logoSVG() {
  return memo('logo', () => {
    const card = (cl, a, x, n) => `<g transform="translate(${x} ${Math.abs(a) * 0.6}) rotate(${a} 28 130)"><rect x="-1" y="93" width="58" height="84" rx="10" fill="#0E3B34" opacity=".28"/><rect x="0" y="88" width="56" height="82" rx="10" fill="${PAPER}"/>${num(n, 28, 124, 34, cl)}</g>`;
    return svgOpen('0 0 200 200') +
      `<defs><linearGradient id="lg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FE0D8"/><stop offset=".62" stop-color="#FFF0B8"/></linearGradient><linearGradient id="lg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#58B97B"/><stop offset="1" stop-color="#1D6A57"/></linearGradient></defs>` +
      `<rect width="200" height="200" fill="url(#lg1)"/><circle cx="100" cy="74" r="66" fill="#fff" opacity=".35"/><path d="M0 116Q60 96 110 112T200 104V200H0Z" fill="#8ED3A4"/><path d="M0 138Q70 120 130 134T200 128V200H0Z" fill="url(#lg2)"/>` +
      dinoAt({ species: 'rex', color: '#FF6F61', mood: 'cheer' }, 34, 8, 132) +
      card('#2E9E62', -13, 24, 1) + card('#3390DE', 13, 120, 3) + card('#E8584B', 0, 72, 2) + '</svg>';
  });
}
