// Prüft: jede Form/jedes Profil/jedes Muster ergibt ein geschlossenes,
// nach außen orientiertes Netz mit plausiblem Volumen (druckbar).
import { buildRing, DEFAULTS } from '../js/ring.js';
import { BEVELS, PLATE_PATTERNS } from '../js/slab.js';
import { TRIMS } from '../js/trim.js';
import { PIERCES } from '../js/pierce.js';
import { FEAT_KINDS, FEAT_LAYOUTS, newFeat } from '../js/motifs.js';

const forms = ['band', 'taper', 'signet', 'bombe', 'wave', 'vee'];
const profiles = ['flat', 'd', 'comfort', 'round', 'knife', 'bevel', 'concave', 'lens', 'cushion', 'step', 'channel', 'bead', 'double', 'triple', 'slant', 'rimmed'];
const patterns = ['none', 'grooves', 'flutes', 'milgrain', 'hammered', 'rope', 'knurl', 'facets', 'beads', 'ribs', 'diagonal', 'waves', 'bark', 'dots', 'pyramids', 'scales', 'meander', 'fret', 'steps'];
let fails = 0, count = 0;
// --teil=1/4 prüft nur jede vierte Variante, damit mehrere Läufe nebeneinander laufen können
const [part, parts] = (process.argv.find((x) => x.startsWith('--teil='))?.slice(7) || '1/1').split('/').map(Number);
let seq = 0;

function check(label, p, quality, single) {
  if (seq++ % parts !== part - 1) return null;
  count++;
  const t0 = performance.now();
  const m = buildRing(p, { quality });
  const ms = performance.now() - t0;
  const { positions: pos, indices: idx, stats } = m;
  const errs = [];
  for (const v of pos) if (!Number.isFinite(v)) { errs.push('NaN'); break; }
  // Mannigfaltigkeit: jede gerichtete Kante genau einmal, Gegenkante vorhanden
  const edges = new Map(), nv = pos.length / 3;
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + (k + 1) % 3], key = a * nv + b;
    edges.set(key, (edges.get(key) || 0) + 1);
  }
  for (const [key, c] of edges) {
    const a = Math.floor(key / nv), b = key % nv;
    if (c !== 1 || edges.get(b * nv + a) !== 1) { errs.push('nicht geschlossen'); break; }
  }
  if (single) { // Durchbrochene Ringe müssen aus einem Stück bestehen
    const up = Int32Array.from({ length: nv }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let i = 0; i < idx.length; i += 3) { up[root(idx[i])] = root(idx[i + 1]); up[root(idx[i + 1])] = root(idx[i + 2]); }
    const pieces = new Set(idx.map(root));
    if (pieces.size !== 1) errs.push(pieces.size + ' Teile');
  }
  // Fassungen: eigene Körper; Kanten sind doppelt angelegt, daher nach Position verschweißen
  for (const e of m.extras) {
    const id = new Map(), key = (i) => { const k = [0, 1, 2].map((c) => Math.round(e.positions[i * 3 + c] * 1e4)).join(','); if (!id.has(k)) id.set(k, id.size); return id.get(k); };
    const ed = new Map();
    for (let i = 0; i < e.indices.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = key(e.indices[i + k]), b = key(e.indices[i + (k + 1) % 3]);
      if (a !== b) ed.set(a + '>' + b, (ed.get(a + '>' + b) || 0) + 1);
    }
    for (const [k, c] of ed) { const [a, b] = k.split('>'); if (c !== 1 || ed.get(b + '>' + a) !== 1) { errs.push('Fassung nicht geschlossen'); break; } }
    let v = 0; const P = e.positions, I = e.indices;
    for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
    if (!(v > 0)) errs.push('Fassung Volumen ' + v);
    for (const x of P) if (!Number.isFinite(x)) { errs.push('Fassung NaN'); break; }
  }
  if (!(stats.volume > 5)) errs.push('Volumen ' + stats.volume);
  if (!(stats.minWall > 0.03)) errs.push('Wand ' + stats.minWall);
  if (errs.length) { fails++; console.log('FAIL', label, errs.join(', ')); }
  return { ms, stats, tris: idx.length / 3 };
}

for (const form of forms) for (const profile of profiles) check(`${form}/${profile}`, { ...DEFAULTS, form, profile });
for (const pattern of patterns) for (const form of ['band', 'signet']) check(`${form}/${pattern}`, { ...DEFAULTS, form, pattern });
for (const faceShape of ['oval', 'cushion', 'square']) check('signet/' + faceShape, { ...DEFAULTS, form: 'signet', faceShape, faceAcross: 20, faceAlong: 8 });
for (const closure of ['open', 'spiral']) for (const endStyle of ['round', 'flat', 'ball', 'point']) for (const form of ['band', 'signet', 'taper']) check(`${closure}/${endStyle}/${form}`, { ...DEFAULTS, closure, endStyle, form });
for (const path of ['wave', 'vee', 'zigzag']) for (const form of ['band', 'signet']) check(`${path}/${form}`, { ...DEFAULTS, path, form });
for (const contour of ['scallop', 'crown']) check(contour, { ...DEFAULTS, contour });
for (const sides of [3, 4, 8, 12]) check('poly' + sides, { ...DEFAULTS, outline: 'poly', outlineSides: sides, profile: 'flat' });
for (const twist of [1, 6]) for (const closure of ['closed', 'open', 'spiral']) check(`twist${twist}/${closure}`, { ...DEFAULTS, twist, closure, profile: 'flat', width: 2.5, thickness: 2.5 });
for (const inlay of ['center', 'edges', 'half', 'inside', 'head']) check('inlay/' + inlay, { ...DEFAULTS, inlay, form: 'signet' });
for (const stones of ['solo', 'trio', 'row', 'around']) for (const setting of ['flush', 'bezel', 'cone']) for (const form of ['band', 'signet', 'bombe']) check(`${stones}/${setting}/${form}`, { ...DEFAULTS, stones, setting, form, stoneL: 3, stoneW: 3 });
for (const stoneShape of ['round', 'oval', 'octagon', 'square', 'cushion', 'baguette', 'pear', 'marquise']) for (const stoneCut of ['point', 'flat', 'cab']) for (const stoneTurn of [false, true]) check(`${stoneShape}/${stoneCut}`, { ...DEFAULTS, stones: 'solo', stoneShape, stoneCut, stoneTurn, stoneL: 10, stoneW: 7, setting: 'cone' });
check('großer Stein', { ...DEFAULTS, stones: 'solo', stoneShape: 'oval', stoneL: 18, stoneW: 13, stoneCut: 'cab', setting: 'cone', width: 3 });
check('offen mit Stein', { ...DEFAULTS, stones: 'solo', closure: 'open' });
// Tafelkopf: alle Abkantungen und Plattenmuster, mit und ohne Auslauf, Eckenradius, Steinen, Gravur
for (const bevel of Object.keys(BEVELS)) for (const shoulder of [0, 5]) check(`tafel/${bevel}/${shoulder}`, { ...DEFAULTS, form: 'slab', bevel, shoulder, bevelSize: 1.0 });
for (const platePat of Object.keys(PLATE_PATTERNS)) check('tafel/muster/' + platePat, { ...DEFAULTS, form: 'slab', platePat, plateDepth: 0.3, bevel: 'chamfer' });
for (const [faceAcross, faceAlong, slabH, slabR] of [[8, 6, 0.6, 0], [20, 14, 4, 4], [14, 5, 1, 2], [11, 16, 2, 0.4]]) check(`tafel/maß/${faceAcross}x${faceAlong}`, { ...DEFAULTS, form: 'slab', faceAcross, faceAlong, slabH, slabR });
check('tafel/gravur', { ...DEFAULTS, form: 'slab', textTable: 'AB', bevel: 'frame', platePat: 'frame' });
check('tafel/stein', { ...DEFAULTS, form: 'slab', stones: 'solo', setting: 'bezel', stoneL: 4 });
check('tafel/offen', { ...DEFAULTS, form: 'slab', closure: 'open' });
check('tafel/motiv', { ...DEFAULTS, form: 'slab', feats: [{ type: 'scroll', layout: 'pair', pos: 110 }] });
check('tafel/export', { ...DEFAULTS, form: 'slab', platePat: 'pyramids', bevel: 'round' }, 'export');
// Tafel mit geraden Wänden: breiteste Stelle = Ringbreite, darüber läuft die Wand senkrecht
for (const slabFlare of [0.7, 1, 1.2]) for (const shoulder of [0, 14]) for (const faceAlong of [4, 14]) check(`tafel/gerade/${slabFlare}/${shoulder}/${faceAlong}`, { ...DEFAULTS, form: 'slab', slabFlare, shoulder, faceAlong, bevel: 'none' });
for (const bevel of Object.keys(BEVELS)) check('tafel/block/' + bevel, { ...DEFAULTS, form: 'slab', slabSides: 'block', bevel });
{
  const m = buildRing({ ...DEFAULTS, form: 'slab', bevel: 'none', slabR: 0 }), R = DEFAULTS.size / (2 * Math.PI) + DEFAULTS.thickness;
  let top = 0, max = 0;
  for (let i = 0; i < m.positions.length; i += 3) { const x = Math.abs(m.positions[i]), y = m.positions[i + 1]; if (x > max) max = x; if (y > R + 1 && x > top) top = x; }
  count++;
  if (Math.abs(top - R) > 0.02 || Math.abs(max - R) > 0.02) { fails++; console.log('FAIL Tafelwand nicht senkrecht', top, max, R); }
}
// Bordüren und Durchbrüche, auch in Kombination
const plain = [['band', {}], ['taper', { taperWidth: 13, width: 4 }], ['offen', { closure: 'open', width: 8 }], ['welle', { path: 'wave', width: 8 }]];
for (const trim of Object.keys(TRIMS)) for (const [n, o] of plain) check(`rand/${trim}/${n}`, { ...DEFAULTS, form: n === 'taper' ? 'taper' : 'band', width: 11, trim, ...o });
for (const pierce of Object.keys(PIERCES)) for (const [n, o] of plain) for (const pierceSpan of [120, 360]) for (const stones of ['none', 'solo']) {
  check(`durchbruch/${pierce}/${n}/${pierceSpan}/${stones}`, { ...DEFAULTS, form: n === 'taper' ? 'taper' : 'band', width: 11, pierce, pierceSpan, stones, stoneL: 8, stoneW: 6, stoneShape: 'oval', stoneCut: 'cab', ...o }, 'preview', true);
}
check('durchbruch/export', { ...DEFAULTS, width: 11, pierce: 'scrolls', trim: 'rope' }, 'export', true);
for (const stoneAngle of [0, 45, 90, 200]) for (const cupHigh of [false, true]) for (const setting of ['bezel', 'cone']) check(`stein/${stoneAngle}/${cupHigh}/${setting}`, { ...DEFAULTS, width: 2, thickness: 1.7, stones: 'solo', stoneShape: 'pear', stoneL: 7, stoneW: 5, stoneAngle, cupHigh, setting });
// Motive: jeder Typ in jeder Anordnung, auf verschiedenen Grundformen
const types = Object.keys(FEAT_KINDS), layouts = Object.keys(FEAT_LAYOUTS);
for (const type of types) for (const layout of layouts) check(`motiv/${type}/${layout}`, { ...DEFAULTS, feats: [{ ...newFeat(type), layout, pos: 70 }] });
for (const type of types) for (const form of ['taper', 'signet', 'bombe']) check(`motiv/${type}/${form}`, { ...DEFAULTS, form, feats: [{ ...newFeat(type), layout: 'pair', pos: 100 }] });
for (const type of types) check(`motiv/${type}/offen`, { ...DEFAULTS, closure: 'open', feats: [{ ...newFeat(type), layout: 'single', pos: 120 }] });
for (const type of types) check(`motiv/${type}/export`, { ...DEFAULTS, feats: [{ ...newFeat(type), layout: 'third', pos: 0 }] }, 'export');
check('zwei Motive + Steine', { ...DEFAULTS, form: 'signet', stones: 'around', setting: 'bezel', stoneL: 2, feats: [{ ...newFeat('scroll'), pos: 110 }, { ...newFeat('pinchribs'), layout: 'opposite', pos: 90 }] });
check('Motiv + Struktur', { ...DEFAULTS, pattern: 'hammered', profile: 'flat', width: 7, feats: [{ ...newFeat('bulge'), layout: 'around', count: 5, pos: 20 }] });
check('navette', { ...DEFAULTS, form: 'signet', faceShape: 'navette', faceAcross: 9, faceAlong: 18 });
check('alles', { ...DEFAULTS, path: 'wave', contour: 'scallop', outline: 'poly', twist: 2, closure: 'open', endStyle: 'ball', pattern: 'bark', profile: 'double' });
check('export', { ...DEFAULTS, pattern: 'hammered' }, 'export');
console.log(fails ? `${fails} von ${count} fehlgeschlagen` : `Alle ${count} Varianten in Ordnung`);
process.exit(fails ? 1 : 0);
