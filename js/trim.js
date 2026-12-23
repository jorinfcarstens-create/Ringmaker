// Randbordüren: Drähte, Kordel oder Perldraht entlang beider Bandkanten.
// Das Band bekommt dafür an den Rändern eine flache Auflage; die Drähte sind
// eigene geschlossene Körper, die in ihr stecken. Koordinaten wie in ring.js.
import { tubeMesh } from './motifs.js';

const TAU = Math.PI * 2;

export const TRIMS = {
  none: { label: 'Ohne' },
  ropewire: { label: 'Kordel mit Drähten', hint: 'Eine gedrehte Kordel zwischen zwei glatten Drähten' },
  rope: { label: 'Kordel', hint: 'Zwei umeinander gedrehte Drähte' },
  wire: { label: 'Glatter Draht', hint: 'Ein runder Draht fasst die Kante ein' },
  pearl: { label: 'Perldraht', hint: 'Kugel an Kugel, wie bei antikem Schmuck' },
};

export function trimSetup(p, minHalfWidth) {
  const lanesOf = (dia) => (p.trim === 'ropewire'
    ? [['wire', dia * 0.35, dia * 0.7], ['rope', dia * 1.13, dia], ['wire', dia * 1.91, dia * 0.7]]
    : [[p.trim, dia * 0.5, dia]]); // [Art, Abstand der Mitte von der Kante, Durchmesser]
  const total = (dia) => (p.trim === 'ropewire' ? dia * 2.26 : dia);
  const dia = Math.min(p.trimWire, minHalfWidth * 0.62 / total(1));
  return { lanes: lanesOf(dia), total: total(dia), dia };
}
export const flangeHeight = (t) => t * 0.55;

// ctx: { sec(a) -> {w, t, x0}, Rin, open, th0, span, len }
export function buildTrim(T, ctx, quality) {
  const nS = quality === 'export' ? 14 : quality === 'light' ? 6 : 9;
  const perTwist = quality === 'export' ? 16 : quality === 'light' ? 7 : 10;
  const C = ctx.open ? ctx.len : TAU * (ctx.Rin + 1.5);
  const inset = ctx.open ? Math.min(0.2, T.dia * 0.4 / ctx.len) : 0;
  const out = [];
  for (const side of [-1, 1]) for (const [kind, off, dia] of T.lanes) {
    const waves = kind === 'rope' ? Math.max(6, Math.round(C / (dia * 1.9))) : kind === 'pearl' ? Math.max(12, Math.round(C / (dia * 0.95))) : 0;
    const n = Math.max(quality === 'light' ? 120 : 260, waves * (kind === 'pearl' ? 8 : perTwist));
    for (let strand = 0; strand < (kind === 'rope' ? 2 : 1); strand++) {
      const P = [], R = [], mid = [];
      for (let i = 0; i < (ctx.open ? n + 1 : n); i++) {
        const s = i / n, a = ctx.open ? ctx.th0 + ctx.span * (inset + (1 - 2 * inset) * s) : -Math.PI + TAU * s;
        const q = ctx.sec(a), Rc = ctx.Rin + flangeHeight(q.t) + dia * 0.27;
        let r = Rc, z = q.x0 + side * (q.w - off), rad = dia / 2;
        if (kind === 'rope') { // zwei Stränge, an beiden Rändern spiegelbildlich gedreht
          const ph = side * TAU * waves * s + strand * Math.PI;
          r += Math.cos(ph) * dia * 0.235; z += Math.sin(ph) * dia * 0.235; rad = dia * 0.27;
        } else if (kind === 'pearl') {
          const c = 2 * ((s * waves) % 1) - 1;
          rad = dia / 2 * (0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - c * c)));
        }
        P.push([r * Math.sin(a), r * Math.cos(a), z]); R.push(rad); mid.push(Rc);
      }
      const m = tubeMesh(P, R, !ctx.open, nS, [0, 0, 1]);
      m.shade = new Float32Array(m.positions.length / 3); // tiefe Stellen dunkeln nach
      const Rm = mid.reduce((x, y) => x + y, 0) / mid.length;
      for (let k = 0; k < m.shade.length; k++) {
        const h = (Math.hypot(m.positions[k * 3], m.positions[k * 3 + 1]) - Rm) / (dia / 2); // -1 .. 1
        m.shade[k] = Math.min(1, Math.max(0, (kind === 'wire' ? 0.2 : 0.85) - h * 0.95));
      }
      out.push(m);
    }
  }
  return out;
}
