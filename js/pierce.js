// Durchbruch: Das Band wird wie mit der Laubsäge ausgeschnitten.
//
// field(a, x) liefert an jeder Stelle der Außenfläche (Winkel a, Abstand x von der
// Bandmitte) einen Wert in mm: > 0 Metall, < 0 Loch. ring.js schneidet das Netz
// entlang der Nulllinie auf. Randstreifen, Fensterenden und der Grund unter
// Fassungen bleiben immer stehen. Ornamente sind Linienzüge mit veränderlicher Stärke.

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export const PIERCES = {
  none: { label: 'Ohne' },
  scrolls: { label: 'Ranken', hint: 'Eingerollte Ranken und Blätter, die von der Mitte nach beiden Seiten auslaufen' },
  leaves: { label: 'Blattranke', hint: 'Eine geschwungene Ranke mit Blättern' },
  volutes: { label: 'Voluten', hint: 'Spirale an Spirale' },
  lattice: { label: 'Gitter', hint: 'Gekreuzte Stege', scale: true },
  rings: { label: 'Kreise', hint: 'Kreis an Kreis' },
  holes: { label: 'Lochreihe', hint: 'Runde Öffnungen', scale: true },
};

const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.max(a, b) + h * h * k * 0.25; };

function spiral(cs, cx, rho, rhoEnd, th0, dir, turns, r) {
  const n = Math.max(18, Math.ceil(turns * 30)), pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, q = rho + (rhoEnd - rho) * Math.pow(t, 0.85), th = th0 + dir * TAU * turns * t;
    pts.push([cs + q * Math.cos(th), cx + q * Math.sin(th), r * (1 - 0.25 * t) + (t > 0.94 ? r * 0.55 * (t - 0.94) / 0.06 : 0)]);
  }
  return pts;
}
function leaf(s0, x0, s1, x1, width, bend = 0.12) {
  const n = 14, pts = [], ds = s1 - s0, dx = x1 - x0;
  for (let k = 0; k <= n; k++) {
    const t = k / n, b = bend * Math.sin(Math.PI * t);
    pts.push([s0 + ds * t - dx * b, x0 + dx * t + ds * b, Math.max(0.16, width / 2 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9))]);
  }
  return pts;
}

// ctx: { Rm, halfW(a), sites }
export function pierceSetup(p, ctx) {
  const { Rm } = ctx, C = TAU * Rm, r = p.pierceWire / 2, full = p.pierceSpan >= 350;
  const sEnd = full ? C : p.pierceSpan * Math.PI / 360 * Rm;
  const h = (s) => ctx.halfW(s / Rm) - p.pierceRim; // halbe Fensterhöhe
  const top = ctx.sites.find((q) => Math.abs(q.a) < 1e-6 && q.cup);
  const s0 = top ? top.eu + p.clearance + p.wall : 0;
  const strokes = [];
  let folded = false, analytic = null;
  const per = (len) => Math.max(3, Math.round(C / len));
  const h0 = Math.max(0.5, h(s0));
  if (p.pierce === 'scrolls') {
    folded = true; // links/rechts und oben/unten gespiegelt
    const end = full ? C / 2 : sEnd;
    strokes.push([[s0 - 0.6, 0, r], [s0 + 0.2, 0, r]]);
    strokes.push(leaf(s0 - 0.35, 0.18 * h0, s0 + 0.62 * h0, 1.02 * h0, Math.max(0.42 * h0, 2.2 * r), -0.16));
    let c = s0 + 0.4 * h0, last = s0;
    for (let k = 0; k < 40; k++) {
      let rho = h(c) / 2;
      for (let i = 0; i < 4; i++) rho = h(c + rho) / 2;
      if (rho < 1.5 * r + 0.3 || c + 2 * rho > end) break;
      const turns = clamp((rho - r) / (2 * r + 0.5) * 0.75 + 0.55, 0.8, 1.6);
      strokes.push(spiral(c + rho, rho, rho, Math.max(rho * 0.24, r * 0.9), -Math.PI / 2, 1, turns, r));
      last = c + rho; c += 2 * rho + r;
    }
    strokes.push([[s0, 0, r], [last, 0, r]]);
    if (c < end) { // Schlussblatt
      const L = Math.min(end - last + 0.4, 5), hh = Math.max(0.4, h(last + L / 2));
      strokes.push(leaf(last - 0.2, 0, last + L, 0, Math.max(0.55 * hh, 2 * r), 0));
    }
  } else if (p.pierce === 'leaves') {
    const n = per(3.6 * h(0) + 1.5), k = TAU * n / C, half = Math.PI / k, pts = [];
    for (let i = 0; i <= n * 30; i++) { const s = -C / 2 + C * i / (n * 30); pts.push([s, h(s) * 0.98 * Math.cos(k * s), r]); }
    strokes.push(pts);
    for (let i = -n; i <= n; i++) { // ein Blatt in jeder Bucht
      const sm = i * half, sg = i & 1 ? -1 : 1, hh = h(sm);
      if (hh < 0.6) continue;
      strokes.push(leaf(sm - half * 0.48, sg * hh * 0.05, sm + half * 0.32, -sg * hh * 0.6, Math.max(hh * 0.52, 2 * r), sg * 0.18));
      strokes.push([[sm + half * 0.32, -sg * hh * 0.6, r * 0.8], [sm + half * 0.42, -sg * hh * 1.05, r * 0.8]]);
    }
  } else if (p.pierce === 'volutes') {
    const n = per(2 * h(0) + r);
    for (let i = 0; i < n; i++) {
      const sm = -C / 2 + (i + 0.5) * C / n, hh = Math.max(0.3, h(sm)), sg = i & 1 ? 1 : -1;
      const q = Math.min(hh, C / n / 2), turns = clamp((q - r) / (2 * r + 0.5) * 0.75 + 0.6, 0.9, 2.2);
      strokes.push([...(hh > q ? [[sm, -sg * hh, r]] : []), ...spiral(sm, 0, q, Math.max(q * 0.2, r), -sg * Math.PI / 2, sg, turns, r)]);
      strokes.push([[sm, sg * q * 0.6, r], [sm, sg * (hh + 0.2), r]], [[sm - C / n / 2, 0, r], [sm - q, 0, r]], [[sm + q, 0, r], [sm + C / n / 2, 0, r]]);
    }
  } else if (p.pierce === 'lattice') {
    const pitch = C / per(2.6 / p.pierceScale);
    analytic = (s, x) => {
      const f = (v) => Math.abs(v / pitch - Math.round(v / pitch)) * pitch * Math.SQRT1_2;
      return r - Math.min(f(s + x), f(s - x));
    };
  } else if (p.pierce === 'rings') {
    const n = per(2 * h(0)), pitch = C / n;
    analytic = (s, x) => {
      const m = Math.round(s / pitch - 0.5) * pitch + pitch / 2, hh = h(m), q = Math.min(hh, pitch / 2);
      const d = Math.hypot(s - m, x);
      return Math.max(r - Math.abs(d - q), r - Math.abs(d - q * 0.42), d < q ? r - Math.min(Math.abs(x), Math.abs(s - m)) - (d < q * 0.42 ? 9 : 0) : -9);
    };
  } else { // holes
    const pitch0 = 2.4 / p.pierceScale + p.pierceWire, n = per(pitch0), pitch = C / n, rowH = pitch * 0.87;
    analytic = (s, x) => {
      let best = -9;
      const hh = h(s), rows = Math.max(1, Math.floor((2 * hh + p.pierceWire) / rowH));
      for (let j = 0; j < rows; j++) {
        const xr = (j - (rows - 1) / 2) * rowH, u = s / pitch + (j & 1 ? 0.5 : 0), d = Math.hypot((u - Math.round(u)) * pitch, x - xr);
        const R = Math.min((pitch - p.pierceWire) / 2, hh);
        best = Math.max(best, R - d);
      }
      return -best;
    };
  }

  // Strecken nach Umlaufposition einsortieren, damit je Punkt nur wenige geprüft werden
  const BIN = 0.5, PAD = 1.2, lo = folded ? 0 : -C / 2, bins = new Map();
  for (const st of strokes) for (let i = 0; i + 1 < st.length; i++) {
    const A = st[i], B = st[i + 1], rr = Math.max(A[2], B[2]);
    const b0 = Math.floor((Math.min(A[0], B[0]) - rr - PAD - lo) / BIN), b1 = Math.floor((Math.max(A[0], B[0]) + rr + PAD - lo) / BIN);
    for (let b = b0; b <= b1; b++) { if (!bins.has(b)) bins.set(b, []); bins.get(b).push([A[0], A[1], A[2], B[0] - A[0], B[1] - A[1], B[2] - A[2]]); }
  }
  const pattern = (s, x) => {
    if (analytic) return analytic(s, x);
    if (folded) { s = Math.abs(s); x = Math.abs(x); }
    const list = bins.get(Math.floor((s - lo) / BIN));
    let best = -PAD;
    if (list) for (const [ax, ay, ar, dx, dy, dr] of list) {
      const L2 = dx * dx + dy * dy, t = L2 > 1e-9 ? clamp(((s - ax) * dx + (x - ay) * dy) / L2, 0, 1) : 0;
      const v = ar + dr * t - Math.hypot(s - ax - dx * t, x - ay - dy * t);
      if (v > best) best = v;
    }
    return best;
  };

  return {
    // a = Winkel (-PI..PI), x = Abstand von der Bandmitte, w = halbe Breite, cup = Abstand zur Fassung (mm, innen negativ)
    field(a, x, w, cup) {
      const s = a * Rm, hw = w - p.pierceRim;
      let f = smax(Math.abs(x) - hw, pattern(s, x), 0.35);
      if (!full) f = smax(f, Math.abs(s) - sEnd, 0.35);
      f = Math.max(f, 0.55 - hw);                    // zu schmale Fenster schließen sich
      return smax(f, 0.2 - cup, 0.3);
    },
  };
}
