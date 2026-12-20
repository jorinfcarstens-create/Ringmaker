// Kaskade – Computer-Gegner. Vier Stufen, alle spielen über denselben Regel-Kern.
// Keine Stufe schummelt: gerechnet wird auf einer Kopie, in der alle verdeckten Karten
// (Nachziehstapel, fremde Hände, Schatzstapel unter der offenen Karte) neu gemischt sind.
import { clone, applyMove, legalMoves, COMET, top, rnd, shuffle } from './engine.js';

export const LEVEL_NAMES = ['', 'Schlüpfling', 'Jungdino', 'Raptor', 'T-Rex'];
export const BASE_W = { block: 1, comet: 1, chain: 1, tidy: 1, greed: 1 };

const V = (c) => c & 15;

// ---------- Verdecktes neu mischen ----------
export function determinize(state, p, r) {
  const s = clone(state);
  const pool = [];
  for (const c of s.draw) pool.push(c);
  s.players.forEach((pl, i) => {
    if (i !== p) for (const c of pl.hand) pool.push(c);
    for (let k = 0; k < pl.stock.length - 1; k++) pool.push(pl.stock[k]);
  });
  shuffle(pool, r);
  let k = 0;
  for (let i = 0; i < s.draw.length; i++) s.draw[i] = pool[k++];
  s.players.forEach((pl, i) => {
    if (i !== p) for (let j = 0; j < pl.hand.length; j++) pl.hand[j] = pool[k++];
    for (let j = 0; j < pl.stock.length - 1; j++) pl.stock[j] = pool[k++];
  });
  s.rng = (r.rng ^ 0x5bd1e995) | 0;
  return s;
}

// ---------- Hilfen ----------
// Abstand: wie viele Karten fehlen auf der besten Kaskade, bis Wert tv gelegt werden kann.
function distTo(s, tv) {
  let d = 99;
  for (const c of s.cascades) {
    const n = c.length + 1;
    const dd = tv >= n ? tv - n : tv + s.cfg.max - n;
    if (dd < d) d = dd;
  }
  return d;
}

// Sucht den ersten Zug einer Brücke, die den eigenen Schatz (Wert tv) spielbar macht.
function bridge(s, p, tv) {
  const pl = s.players[p];
  let best = null;
  for (let ci = 0; ci < s.cascades.length; ci++) {
    const n = s.cascades[ci].length + 1;
    if (tv < n) continue;
    if (tv === n) return { first: { t: 'play', from: 'stock', i: 0, to: ci }, comets: 0, len: 0 };
    const usedHand = new Set();
    const ptr = pl.discards.map((d) => d.length - 1);
    let comets = 0,
      first = null,
      ok = true;
    for (let k = n; k < tv; k++) {
      let mv = null;
      for (let d = 0; d < ptr.length && !mv; d++)
        if (ptr[d] >= 0 && V(pl.discards[d][ptr[d]]) === k) {
          mv = { t: 'play', from: 'disc', i: d, to: ci };
          ptr[d]--;
        }
      if (!mv)
        for (let h = 0; h < pl.hand.length; h++)
          if (!usedHand.has(h) && V(pl.hand[h]) === k) {
            mv = { t: 'play', from: 'hand', i: h, to: ci };
            usedHand.add(h);
            break;
          }
      if (!mv)
        for (let h = 0; h < pl.hand.length; h++)
          if (!usedHand.has(h) && pl.hand[h] === COMET) {
            mv = { t: 'play', from: 'hand', i: h, to: ci };
            usedHand.add(h);
            comets++;
            break;
          }
      if (!mv)
        for (let d = 0; d < ptr.length && !mv; d++)
          if (ptr[d] >= 0 && pl.discards[d][ptr[d]] === COMET) {
            mv = { t: 'play', from: 'disc', i: d, to: ci };
            ptr[d]--;
            comets++;
          }
      if (!mv) {
        ok = false;
        break;
      }
      if (!first) first = mv;
    }
    if (ok) {
      const len = tv - n;
      if (!best || comets < best.comets || (comets === best.comets && len < best.len)) best = { first, comets, len };
    }
  }
  return best;
}

function nextOppTop(s, p) {
  const o = s.players[(p + 1) % s.players.length];
  return o.stock.length ? V(top(o.stock)) : -1;
}

// Güte einer Ablage (höher = besser).
function discardScore(s, p, card, d, ov) {
  const pile = s.players[p].discards[d];
  const v = V(card);
  if (card === COMET) return -60;
  let sc = 0;
  if (!pile.length) sc = 3 + v * 0.25;
  else {
    const t = V(top(pile));
    if (t === 0) sc = -25;
    else if (t === v) sc = 9;
    else if (t === v + 1) sc = 7;
    else if (t > v) sc = 4 - (t - v) * 0.3;
    else sc = -4 - Math.min(v - t, 5) - pile.length * 0.4;
  }
  // Karten, die bald passen, lieber behalten
  const dist = distTo(s, v);
  sc += Math.min(dist, 6) * 0.9;
  if (v === ov) sc += 1.5; // Gegner braucht den Wert: aus der Hand ist er unschädlich, aber gebunden
  return sc;
}

function bestDiscard(s, p) {
  const pl = s.players[p];
  const ov = nextOppTop(s, p);
  let best = null,
    bs = -1e9;
  for (let i = 0; i < pl.hand.length; i++)
    for (let d = 0; d < pl.discards.length; d++) {
      const sc = discardScore(s, p, pl.hand[i], d, ov);
      if (sc > bs) {
        bs = sc;
        best = { t: 'discard', i, to: d };
      }
    }
  return best || { t: 'pass' };
}

// ---------- Stufe 1: Schlüpfling ----------
function hatchling(s, r) {
  const moves = legalMoves(s);
  const plays = moves.filter((m) => m.t === 'play');
  const stock = plays.filter((m) => m.from === 'stock');
  if (stock.length && rnd(r) < 0.85) return stock[Math.floor(rnd(r) * stock.length)];
  if (plays.length && rnd(r) < 0.6) return plays[Math.floor(rnd(r) * plays.length)];
  const rest = moves.filter((m) => m.t !== 'play');
  return rest[Math.floor(rnd(r) * rest.length)];
}

// ---------- Stufe 2: Jungdino (gierig) ----------
function youngster(s) {
  const p = s.turn;
  const pl = s.players[p];
  const moves = legalMoves(s);
  const plays = moves.filter((m) => m.t === 'play');
  let m = plays.find((x) => x.from === 'stock');
  if (m) return m;
  m = plays.find((x) => x.from === 'hand');
  if (m) return m;
  m = plays.find((x) => x.from === 'disc');
  if (m) return m;
  if (!pl.hand.length) return { t: 'pass' };
  // höchste Karte ablegen, am liebsten auf gleiche Zahl oder leeren Platz
  let hi = 0;
  for (let i = 1; i < pl.hand.length; i++) if (V(pl.hand[i]) > V(pl.hand[hi])) hi = i;
  const v = V(pl.hand[hi]);
  let to = pl.discards.findIndex((d) => d.length && V(top(d)) === v);
  if (to < 0) to = pl.discards.findIndex((d) => !d.length);
  if (to < 0) {
    to = 0;
    for (let d = 1; d < pl.discards.length; d++) if (V(top(pl.discards[d])) > V(top(pl.discards[to]))) to = d;
  }
  return { t: 'discard', i: hi, to };
}

// ---------- Schnelle Spielweise für Probe-Partien ----------
function policy(s) {
  const p = s.turn;
  const pl = s.players[p];
  const ov = nextOppTop(s, p);
  if (pl.stock.length) {
    const t = top(pl.stock);
    if (t === COMET) {
      let bc = 0,
        bsc = -1;
      for (let c = 0; c < s.cascades.length; c++) {
        const n = s.cascades[c].length + 1;
        const sc = (n + 1 === ov ? 0 : 20) + n;
        if (sc > bsc) {
          bsc = sc;
          bc = c;
        }
      }
      return { t: 'play', from: 'stock', i: 0, to: bc };
    }
    const b = bridge(s, p, V(t));
    if (b && b.comets <= 1) return b.first;
  }
  // Hand leeren hilft (mehr Nachziehen) – aber dem Gegner nichts vorlegen
  for (let i = 0; i < pl.hand.length; i++) {
    const c = pl.hand[i];
    if (c === COMET) continue;
    for (let ci = 0; ci < s.cascades.length; ci++) {
      const n = s.cascades[ci].length + 1;
      if (V(c) === n && n + 1 !== ov) return { t: 'play', from: 'hand', i, to: ci };
    }
  }
  return bestDiscard(s, p);
}

// ---------- Bewertung für Raptor / T-Rex ----------
const THREAT = [46, 15, 8, 4, 2, 1];
const OWN = [38, 17, 10, 6, 4, 2, 1];

function evalState(s, p, w, skipOwn) {
  const pl = s.players[p];
  const np = s.players.length;
  let v = -100 * w.greed * pl.stock.length;
  // Vorlagen für Gegner
  for (let k = 1; k < np; k++) {
    const o = s.players[(p + k) % np];
    if (!o.stock.length) continue;
    const t = top(o.stock);
    if (t === COMET) continue;
    const tv = V(t);
    const d = distTo(s, tv);
    let pen = THREAT[d] || 0;
    if (d >= 1 && d <= 3) {
      // können sie die Lücke mit offenen Ablagen schließen?
      let have = 0;
      for (const dp of o.discards) if (dp.length) {
        const x = V(top(dp));
        if (x === 0 || (x < tv && x >= tv - d)) have++;
      }
      if (have >= d) pen *= 1.8;
    }
    v -= w.block * (k === 1 ? 1 : 0.45) * pen * (o.stock.length <= 5 ? 1.5 : 1);
  }
  // eigener Schatz
  if (!skipOwn && pl.stock.length) {
    const t = top(pl.stock);
    if (t === COMET) v += 40;
    else {
      const d = distTo(s, V(t));
      v += OWN[d] || 0;
      if (d >= 1) {
        const b = bridge(s, p, V(t));
        if (b) v += 22 - b.comets * 6;
      }
    }
  }
  // Kometen
  let hc = 0;
  for (const c of pl.hand) if (c === COMET) hc++;
  v += w.comet * 24 * hc;
  // Ablagen
  let tidy = 0;
  for (const pile of pl.discards) {
    const n = pile.length;
    if (!n) {
      tidy += 2.5;
      continue;
    }
    if (pile[n - 1] === COMET) tidy += 12;
    for (let j = 1; j < n; j++) {
      const a = V(pile[j]),
        b = V(pile[j - 1]);
      if (!a || !b) {
        if (!b) tidy -= 14; // Komet begraben
        continue;
      }
      if (a === b) tidy += 1.5;
      else if (a === b - 1) tidy += 2.5;
      else if (a < b) tidy += 1;
      else tidy -= 3 + Math.min(a - b, 4);
    }
    if (n > 3) tidy -= 0.6 * (n - 3);
  }
  v += w.tidy * tidy;
  // Handkarten nahe an einer Kaskade sind nützlich
  for (const c of pl.hand) if (c !== COMET && distTo(s, V(c)) <= 1) v += 1.5;
  return v;
}

// Durchsucht alle Zugfolgen bis zur nächsten aufgedeckten Karte oder bis zum Ablegen.
function searchTurn(root, p, w, nodeCap) {
  const leaves = [];
  const seen = new Set();
  let nodes = 0;
  const sig = (s) => {
    const pl = s.players[p];
    let k = '';
    for (const c of s.cascades) k += c.length + '.' + (c.length ? c[c.length - 1] >> 4 : 0) + ',';
    k += '|' + pl.hand.slice().sort((a, b) => a - b).join(',') + '|';
    for (const d of pl.discards) k += d.length + ',';
    return k + pl.stock.length;
  };
  const rec = (s, path, bonus) => {
    if (nodes++ > nodeCap) return;
    const pl = s.players[p];
    // Ende durch Ablegen
    const doneC = new Set();
    for (let i = 0; i < pl.hand.length; i++) {
      const card = pl.hand[i];
      if (doneC.has(card)) continue;
      doneC.add(card);
      let emptyDone = false;
      for (let d = 0; d < pl.discards.length; d++) {
        if (!pl.discards[d].length) {
          if (emptyDone) continue;
          emptyDone = true;
        }
        pl.hand.splice(i, 1);
        pl.discards[d].push(card);
        const val = evalState(s, p, w, false) + bonus;
        pl.discards[d].pop();
        pl.hand.splice(i, 0, card);
        leaves.push({ moves: path.concat([{ t: 'discard', i, to: d }]), val, end: true });
      }
    }
    if (!pl.hand.length) leaves.push({ moves: path.concat([{ t: 'pass' }]), val: evalState(s, p, w, false) + bonus, end: true });
    // Karten spielen
    const tried = new Set();
    const tryPlay = (card, from, i) => {
      for (let ci = 0; ci < s.cascades.length; ci++) {
        const casc = s.cascades[ci];
        if (!(card === COMET || (card & 15) === casc.length + 1)) continue;
        const key = from[0] + (from === 'disc' ? i : '') + ':' + card + ':' + casc.length + ':' + (casc.length ? casc[casc.length - 1] : -1);
        if (tried.has(key)) continue;
        tried.add(key);
        const s2 = clone(s);
        const m = { t: 'play', from, i, to: ci };
        const ev = applyMove(s2, m);
        const path2 = path.concat([m]);
        let b2 = bonus + (from === 'hand' ? 5 * w.chain : from === 'disc' ? 3 : 0);
        let reveal = false,
          drawn = 0,
          win = false;
        for (const e of ev) {
          if (e.e === 'win') win = true;
          else if (e.e === 'reveal') reveal = true;
          else if (e.e === 'draw') {
            drawn += e.cards.length;
            b2 += e.why === 'refill' ? 30 : 11;
          } else if (e.e === 'complete') b2 += 3;
        }
        if (win) {
          leaves.push({ moves: path2, val: 1e6, end: false });
          continue;
        }
        if (reveal || drawn) {
          const h = s2.players[p].hand;
          h.length -= drawn; // gezogene Karten sind unbekannt
          leaves.push({ moves: path2, val: evalState(s2, p, w, reveal) + b2 + (reveal ? 18 : 0), end: false });
          continue;
        }
        const k = sig(s2);
        if (seen.has(k)) continue;
        seen.add(k);
        rec(s2, path2, b2);
      }
    };
    if (pl.stock.length) tryPlay(top(pl.stock), 'stock', 0);
    for (let i = 0; i < pl.hand.length; i++) tryPlay(pl.hand[i], 'hand', i);
    for (let d = 0; d < pl.discards.length; d++) if (pl.discards[d].length) tryPlay(top(pl.discards[d]), 'disc', d);
  };
  rec(root, [], 0);
  return leaves;
}

function raptor(state, p, w, r) {
  const s = determinize(state, p, r);
  const leaves = searchTurn(s, p, w, 2500);
  let best = leaves[0];
  for (const l of leaves) if (l.val > best.val) best = l;
  return best.moves;
}

// ---------- Stufe 4: T-Rex (Probe-Partien über gemischte Welten) ----------
function rollout(s, p, turns) {
  const np = s.players.length;
  const endCount = s.turnCount + turns;
  let guard = 0;
  while (s.winner === -1 && s.turnCount <= endCount && guard++ < 400) applyMove(s, policy(s));
  const me = s.players[p].stock.length;
  let opp = 99;
  for (let i = 0; i < np; i++) if (i !== p && s.players[i].stock.length < opp) opp = s.players[i].stock.length;
  if (s.winner === p) return 30 + opp;
  if (s.winner >= 0) return -30 - me;
  return opp - me;
}

function trex(state, p, w, r, o) {
  const s0 = determinize(state, p, r);
  const leaves = searchTurn(s0, p, w, 2500);
  leaves.sort((a, b) => b.val - a.val);
  if (leaves[0].val >= 1e6) return leaves[0].moves;
  // Kandidaten: beste Folgen mit unterschiedlichem Verlauf
  const cands = [];
  const keys = new Set();
  for (const l of leaves) {
    const key = JSON.stringify(l.moves);
    if (keys.has(key)) continue;
    keys.add(key);
    cands.push(l);
    if (cands.length >= (o.cands || 6)) break;
  }
  if (cands.length === 1) return cands[0].moves;
  const sums = new Float64Array(cands.length);
  const worlds = o.worlds || 40;
  const turns = (o.depth || 3) * state.players.length;
  const t0 = o.budgetMs ? Date.now() : 0;
  let n = 0;
  for (; n < worlds; n++) {
    const wld = determinize(state, p, r);
    for (let c = 0; c < cands.length; c++) {
      const s = clone(wld);
      let ok = true;
      for (const m of cands[c].moves) {
        if (s.winner !== -1) break;
        try {
          applyMove(s, m);
        } catch (e) {
          ok = false; // Folge passt in dieser Welt nicht (sollte nicht vorkommen)
          break;
        }
      }
      sums[c] += ok ? rollout(s, p, turns) : -5;
    }
    if (o.budgetMs && n >= 8 && Date.now() - t0 > o.budgetMs) {
      n++;
      break;
    }
  }
  let bi = 0,
    bv = -1e9;
  const mix = o.mix ?? 0.03;
  for (let c = 0; c < cands.length; c++) {
    const sc = sums[c] / n + (cands[c].val - cands[0].val) * mix;
    if (sc > bv) {
      bv = sc;
      bi = c;
    }
  }
  return cands[bi].moves;
}

// ---------- Öffentliche Schnittstelle ----------
// Liefert die nächsten Züge (mindestens einen) für die Spielerin am Zug.
// Aufrufer führt sie aus und fragt erneut, solange dieselbe Spielerin dran ist.
// opts: { level 1..4, w: Gewichte, r: {rng}, worlds, depth, budgetMs, slip }
export function chooseMoves(state, opts = {}) {
  const p = state.turn;
  const level = opts.level || 3;
  const r = opts.r || (opts.r = { rng: (state.rng ^ 0x1234567) | 0 });
  const w = { ...BASE_W, ...(opts.w || {}) };
  // "slip": gelegentliche Unachtsamkeit, macht Stufen feiner abstufbar
  if (opts.slip && rnd(r) < opts.slip) return [level >= 3 ? youngster(determinize(state, p, r)) : hatchling(state, r)];
  if (level <= 1) return [hatchling(state, r)];
  if (level === 2) return [youngster(state)];
  if (level === 3) return raptor(state, p, w, r);
  return trex(state, p, w, r, opts);
}

// Tipp für die Spielerin: bester nächster Zug aus Sicht des T-Rex.
export function hint(state, r) {
  return chooseMoves(state, { level: 4, r: r || { rng: (state.rng ^ 0x777) | 0 }, worlds: 30, budgetMs: 250 })[0];
}
