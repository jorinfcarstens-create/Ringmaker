// Tafelkopf: schlanker, kantiger Siegelkopf mit flacher Platte.
//
// Der Kopf hat oben eine Platte; seine Wände laufen gerade nach unten in den Ring.
// Weil der Ring aus Querschnitten um die Achse aufgebaut ist, wird der Kopf als
// Außenradius r(a, x) beschrieben: der Abstand von der Ringachse bis zur Oberfläche
// längs des Strahls im Winkel a, an der Stelle x quer zum Band. Alle Flächen
// (Platte, Wand, Abkantungen) sind Schnitte dieses Strahls mit einfachen Körpern,
// dadurch sind die Kanten scharf und die Flächen exakt eben. Reines JavaScript.

const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

export const BEVELS = {
  none: { label: 'Scharfkantig', hint: 'Platte und Wand treffen sich in einer scharfen Kante' },
  chamfer: { label: 'Fase', hint: 'Die Kante ist unter 45° abgeschrägt' },
  round: { label: 'Rundung', hint: 'Die Kante ist viertelkreisförmig gerundet' },
  step: { label: 'Stufe', hint: 'Ein umlaufender Absatz: der Rand liegt tiefer als die Platte' },
  frame: { label: 'Rahmen', hint: 'Ein erhabener Rand umschließt eine vertiefte Fläche, ideal für Gravur' },
  roof: { label: 'Dach', hint: 'Zwei geneigte Flächen mit einem Grat längs zum Finger' },
  gable: { label: 'Giebel', hint: 'Zwei geneigte Flächen mit einem Grat quer zum Finger' },
  dome: { label: 'Kissen', hint: 'Die Platte ist leicht gewölbt, die Kanten sind niedriger als die Mitte' },
};
export const PLATE_PATTERNS = {
  none: { label: 'Glatt' },
  frame: { label: 'Rahmenlinien', count: 'Linien' },
  long: { label: 'Längsrillen' },
  cross: { label: 'Querrillen' },
  hatch: { label: 'Karo' },
  diamond: { label: 'Rauten' },
  pyramids: { label: 'Pyramiden' },
  dots: { label: 'Punkte' },
  hammer: { label: 'Gehämmert' },
  sunburst: { label: 'Strahlen' },
  checker: { label: 'Schachbrett' },
};

// Zwei Seitenformen:
//   straight  Die Wände setzen tangential an der breitesten Stelle des Rings an und
//             laufen gerade bis zur Plattenkante (Bügelform). slabFlare = Platte im
//             Verhältnis zur Ringbreite: 1 = senkrecht, kleiner = läuft nach oben zusammen.
//   block     Ein Quader mit eigener Breite (faceAcross) sitzt oben auf der Schiene.
export function slabSetup(p, Rin, tb, wb) {
  const Rs = Rin + tb, straight = p.slabSides !== 'block';
  const Xe = straight ? Rs * p.slabFlare : Math.min(p.faceAcross / 2, Rs * 0.95);
  const Ze = Math.max(p.faceAlong / 2, wb);
  const H = Rs + p.slabH;
  const rc = Math.min(p.slabR, Xe * 0.95, Ze * 0.95);
  const c = Math.min(p.bevelSize, Math.min(Xe, Ze) * 0.9);
  const edgeBev = p.bevel === 'chamfer' || p.bevel === 'round' || p.bevel === 'step' || p.bevel === 'frame';
  const ac = Math.atan2(Xe, H);
  const at = ac + Math.acos(Math.min(1, Rs / Math.hypot(Xe, H))); // Berührpunkt der Wand am Ring
  return {
    Rin, Rs, tb, wb, Xe, Ze, H, rc, c, bev: p.bevel, straight,
    aw: straight ? at : Math.asin(Math.min(0.98, Xe / Rs)), // Winkel, bei dem die Wand auf die Schiene trifft
    ac,                                            // Winkel der Plattenkante
    da: straight ? 0.9 : Math.max(0, p.shoulder) / Rs, // Übergang zum Querschnitt der Schiene (Winkel)
    af: Math.min(2.9, ac + 0.2 + p.shoulder / 14 * 2),  // straight: bis hier läuft die Plattentiefe in die Schiene aus
    cb: edgeBev ? c : 0,                           // Abstand vom Rand, ab dem die Platte flach ist
  };
}

// Halbe Breite (längs zum Finger) am Winkel aa
export function slabWidth(S, aa) {
  if (S.straight) return aa <= S.ac ? S.Ze : S.wb + (S.Ze - S.wb) * (1 - sm((aa - S.ac) / (S.af - S.ac)));
  if (aa <= S.aw) return S.Ze;
  return aa < S.aw + S.da ? S.Ze + (S.wb - S.Ze) * (aa - S.aw) / S.da : S.wb;
}

// Abstand eines Punktes (X, ax) vom Plattenrand im Grundriss (innen positiv)
function planDist(S, X, ax) {
  const qx = Math.abs(X) - (S.Xe - S.rc), qz = ax - (S.Ze - S.rc);
  return -(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - S.rc);
}

function drop(S, X, ax, d) {
  const c = S.c;
  switch (S.bev) {
    case 'chamfer': return Math.max(0, c - d);
    case 'round': return d >= c ? 0 : d <= 0 ? c : c - Math.sqrt(Math.max(0, c * c - (c - d) * (c - d)));
    case 'dome': { const fx = Math.max(0, 1 - (X / S.Xe) * (X / S.Xe)), fz = Math.max(0, 1 - (ax / S.Ze) * (ax / S.Ze)); return c * (1 - fx * fz); }
    default: return 0;
  }
}

// Außenradius am Winkel a und bei Lage x quer zum Band. out: { r, X, d, top }
export function slabRadius(S, a, x, out) {
  const sa = Math.abs(Math.sin(a)), ca = Math.cos(a), ax = Math.abs(x), H = S.H, c = S.c;
  const dz = Math.max(0, ax - (S.Ze - S.rc));
  const inset = S.rc - Math.sqrt(Math.max(0, S.rc * S.rc - dz * dz));      // Grundrissecken gerundet
  const Xw = S.Xe - inset;
  const rWall = S.straight ? (S.Rs - inset) / Math.max(1e-6, Math.cos(S.aw - Math.abs(a))) : sa > 1e-6 ? Xw / sa : 1e9;
  if (ca < 1e-6) { out.r = rWall; out.X = rWall * Math.sin(a); out.d = 0; out.top = false; return rWall; }
  let rTop;
  switch (S.bev) {
    case 'roof': rTop = H / (ca + (c / S.Xe) * sa); break;
    case 'gable': rTop = (H - c * ax / S.Ze) / ca; break;
    case 'step': {
      const r1 = Math.min((H - c) / ca, rWall);
      const r2 = ax <= S.Ze - c ? Math.min(H / ca, sa > 1e-6 ? (Xw - c) / sa : 1e9) : 0;
      rTop = Math.max(r1, r2);
      break;
    }
    case 'frame': {
      const rf = (H - 0.5) / ca, df = planDist(S, rf * sa, ax);
      rTop = df >= c ? rf : H / ca;
      break;
    }
    case 'chamfer': case 'round': case 'dome': {
      let lo = 0, hi = Math.min(H / ca, rWall); // Schnitt des Strahls mit der abgekanteten Platte
      const over = (r) => r * ca - H + drop(S, r * sa, ax, planDist(S, r * sa, ax));
      if (over(hi) > 0) { for (let it = 0; it < 22; it++) { const m = (lo + hi) / 2; if (over(m) > 0) hi = m; else lo = m; } hi = lo; } else hi = H / ca;
      rTop = hi;
      break;
    }
    default: rTop = H / ca;
  }
  const r = Math.min(rTop, rWall);
  out.r = r;
  out.X = r * Math.sin(a);
  out.d = planDist(S, r * sa, ax);
  out.top = r < rWall - 1e-5;
  return r;
}

// ------------------------------------------------------------- Plattenmuster

function hash2(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const gauss = (v, w) => Math.exp(-(v / w) * (v / w));
const periodic = (u, pitch, w) => { const f = u / pitch + 0.5; return gauss((f - Math.floor(f) - 0.5) * pitch, w); };
const tri = (u) => Math.abs(u - Math.floor(u) - 0.5) * 2; // 1 am Zellrand, 0 in der Zellmitte

// Tiefe (mm, nach innen) des Plattenmusters an der Stelle (X, x); d = Abstand vom Rand
export function platePattern(S, p, X, x, d) {
  const dep = p.plateDepth, pitch = 1.4 * p.plateScale, gw = 0.15 * Math.sqrt(p.plateScale);
  switch (p.platePat) {
    case 'frame': {
      let v = 0;
      for (let k = 0; k < p.plateCount; k++) v = Math.max(v, gauss(d - (S.cb + 0.45 + k * 0.75 * Math.sqrt(p.plateScale)), gw));
      return dep * v;
    }
    case 'long': return dep * periodic(X, pitch, gw);
    case 'cross': return dep * periodic(x, pitch, gw);
    case 'hatch': return dep * Math.max(periodic(X, pitch, gw), periodic(x, pitch, gw));
    case 'diamond': return dep * Math.max(periodic(X + x, pitch * 1.3, gw), periodic(X - x, pitch * 1.3, gw));
    case 'pyramids': return dep * Math.max(tri(X / pitch), tri(x / pitch));
    case 'dots': {
      const row = Math.round(x / (pitch * 0.87)), fu = X / pitch + (row & 1 ? 0.5 : 0);
      const du = (fu - Math.round(fu)) * pitch, dv = x - row * pitch * 0.87, R = 0.36 * pitch;
      const rr = (du * du + dv * dv) / (R * R);
      return rr < 1 ? dep * (1 - rr) * (1 - rr) : 0;
    }
    case 'hammer': {
      const cell = 1.7 * p.plateScale, u = (X + 50) / cell, v = (x + 50) / cell, iu = Math.floor(u), iv = Math.floor(v);
      let best = 9;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const ci = iu + di, cj = iv + dj, fx = ci + 0.15 + 0.7 * hash2(ci, cj), fy = cj + 0.15 + 0.7 * hash2(ci + 57, cj + 131);
        best = Math.min(best, (fx - u) * (fx - u) + (fy - v) * (fy - v));
      }
      return dep * Math.max(0, 1 - best / 0.55);
    }
    case 'sunburst': {
      const r = Math.hypot(X, x);
      if (r < 0.6) return 0;
      const n = Math.max(8, Math.round(26 * p.plateScale)), f = Math.atan2(x, X) / (2 * Math.PI) * n + 0.5, k = f - Math.floor(f) - 0.5;
      return dep * gauss(k * 2 * Math.PI * r / n, gw) * sm((r - 0.6) / 1.2);
    }
    case 'checker': {
      const sq = 1.6 * p.plateScale, v = Math.sin(Math.PI * X / sq) * Math.sin(Math.PI * x / sq);
      return dep * sm(v * 5 + 0.5);
    }
    default: return 0;
  }
}
