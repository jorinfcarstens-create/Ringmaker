// Kaskade – Regel-Kern. Rein, ohne DOM, serialisierbar (JSON).
// Jeder Zug von Mensch und KI läuft durch applyMove; es gibt keine zweite Regelquelle.
//
// Karte = Zahl: 0 = Komet (Joker), sonst farbe*16 + wert (farbe 0..3, wert 1..max).
// Die Farbe hängt fest an der Zahl (1-3, 4-6, 7-9, 10-12): eine Zahl, eine Farbe.

export const COMET = 0;
export const mk = (c, v) => c * 16 + v;
export const val = (card) => card & 15;
export const col = (card) => (card === 0 ? -1 : card >> 4);

export const DEFAULTS = {
  players: 2,
  stock: 20, // Schatzstapel
  hand: 5,
  cascades: 4,
  discards: 4, // Ablagen je Spielerin
  comets: 12,
  copies: 3, // Kopien je Farbe und Wert
  max: 12,
  colors: 4,
  farblauf: 3, // "Lauf": jede so-vielte Karte in einem Zug bringt eine Bonuskarte (0 = aus)
  luck: 0.9, // Pechschutz: Chance, bei einem Zug ohne spielbare Karte eine passende nachzuziehen (0 = aus)
  maxTurns: 600,
  first: 0,
};

// ---- Zufall (mulberry32, Zustand liegt im Spielstand) ----
export function rnd(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(arr, state) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd(state) * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

export const cardOf = (v, cfg = DEFAULTS) => mk(Math.floor(((v - 1) * cfg.colors) / cfg.max), v);

export function buildDeck(cfg) {
  const deck = [];
  for (let k = 0; k < cfg.copies; k++)
    for (let c = 0; c < cfg.colors; c++) for (let v = 1; v <= cfg.max; v++) deck.push(cardOf(v, cfg));
  for (let k = 0; k < cfg.comets; k++) deck.push(COMET);
  return deck;
}

function newStats() {
  return { plays: 0, stockPlays: 0, cometPlays: 0, maxChain: 0, farblauf: 0, cascades: 0, colorCascades: 0, pureCascades: 0, turns: 0 };
}

export function newGame(cfg = {}, seed = 1) {
  const c = { ...DEFAULTS, ...cfg };
  const state = {
    cfg: c,
    rng: seed | 0,
    draw: [],
    recycle: [],
    cascades: Array.from({ length: c.cascades }, () => []),
    players: [],
    turn: c.first % c.players,
    chain: 0,
    turnCount: 0,
    winner: -1, // -1 läuft, -2 unentschieden, sonst Spielerindex
  };
  const deck = shuffle(buildDeck(c), state);
  for (let p = 0; p < c.players; p++) {
    state.players.push({
      stock: deck.splice(deck.length - ((c.stocks && c.stocks[p]) || c.stock), (c.stocks && c.stocks[p]) || c.stock), // stocks: optional je Spielerin
      hand: [],
      discards: Array.from({ length: c.discards }, () => []),
      stats: newStats(),
    });
  }
  state.draw = deck;
  const events = [];
  startTurn(state, events);
  return state;
}

export function clone(s) {
  return {
    cfg: s.cfg,
    rng: s.rng,
    draw: s.draw.slice(),
    recycle: s.recycle.slice(),
    cascades: s.cascades.map((a) => a.slice()),
    players: s.players.map((p) => ({
      stock: p.stock.slice(),
      hand: p.hand.slice(),
      discards: p.discards.map((d) => d.slice()),
      stats: { ...p.stats },
    })),
    turn: s.turn,
    chain: s.chain,
    turnCount: s.turnCount,
    winner: s.winner,
  };
}

export const need = (state, ci) => state.cascades[ci].length + 1;
export const top = (arr) => (arr.length ? arr[arr.length - 1] : -1);

// Länge der gleichfarbigen Folge am oberen Ende einer Kaskade (Kometen zählen nicht).
export function runLen(casc) {
  const n = casc.length;
  if (!n || casc[n - 1] === COMET) return 0;
  const c = casc[n - 1] >> 4;
  let r = 1;
  while (r < n && casc[n - 1 - r] !== COMET && casc[n - 1 - r] >> 4 === c) r++;
  return r;
}

function drawCards(state, p, n, events, why) {
  const got = [];
  for (let k = 0; k < n; k++) {
    if (!state.draw.length) {
      if (!state.recycle.length) break;
      state.draw = shuffle(state.recycle, state);
      state.recycle = [];
      events.push({ e: 'reshuffle' });
    }
    const card = state.draw.pop();
    state.players[p].hand.push(card);
    got.push(card);
  }
  if (got.length) events.push({ e: 'draw', p, cards: got, why });
  return got.length;
}

function startTurn(state, events) {
  const p = state.turn;
  const pl = state.players[p];
  state.chain = 0;
  state.turnCount++;
  pl.stats.turns++;
  events.push({ e: 'turn', p });
  const miss = state.cfg.hand - pl.hand.length;
  const got = miss > 0 ? drawCards(state, p, miss, events, 'turn') : 0;
  if (got && state.cfg.luck) luckyDraw(state, p, got, events);
}

function anyPlay(state, pl) {
  const needs = new Set(state.cascades.map((c) => c.length + 1));
  const ok = (c) => c === COMET || needs.has(c & 15);
  if (pl.stock.length && ok(top(pl.stock))) return true;
  for (const c of pl.hand) if (ok(c)) return true;
  for (const d of pl.discards) if (d.length && ok(top(d))) return true;
  return false;
}

// Pechschutz, gleich für beide Seiten: Wer nach dem Nachziehen gar nichts legen kann,
// bekommt meist statt der letzten gezogenen Karte eine passende aus dem Nachziehstapel.
function luckyDraw(state, p, got, events) {
  const pl = state.players[p];
  if (anyPlay(state, pl)) return;
  if (rnd(state) >= state.cfg.luck) return;
  const needs = new Set(state.cascades.map((c) => c.length + 1));
  const d = state.draw;
  for (let k = d.length - 1; k >= Math.max(0, d.length - 40); k--) {
    if (d[k] !== COMET && !needs.has(d[k] & 15)) continue;
    const hi = pl.hand.length - 1; // zuletzt gezogene Karte
    const old = pl.hand[hi];
    pl.hand[hi] = d[k];
    d[k] = old;
    const ev = events[events.length - 1];
    if (ev && ev.e === 'draw') ev.cards[ev.cards.length - 1] = pl.hand[hi];
    return;
  }
}

function endTurn(state, events) {
  if (state.turnCount >= state.cfg.maxTurns) {
    // Notbremse: wer den kleinsten Schatzstapel hat, gewinnt.
    let best = -2,
      bestN = Infinity,
      tie = false;
    state.players.forEach((pl, i) => {
      if (pl.stock.length < bestN) {
        bestN = pl.stock.length;
        best = i;
        tie = false;
      } else if (pl.stock.length === bestN) tie = true;
    });
    state.winner = tie ? -2 : best;
    events.push({ e: 'win', p: state.winner });
    return;
  }
  state.turn = (state.turn + 1) % state.cfg.players;
  startTurn(state, events);
}

// Alle erlaubten Züge der Spielerin am Zug.
// {t:'play', from:'stock'|'hand'|'disc', i, to} | {t:'discard', i, to} | {t:'pass'}
export function legalMoves(state) {
  const out = [];
  if (state.winner !== -1) return out;
  const pl = state.players[state.turn];
  const nc = state.cascades.length;
  const tryPlay = (card, from, i) => {
    for (let c = 0; c < nc; c++) if (card === COMET || (card & 15) === state.cascades[c].length + 1) out.push({ t: 'play', from, i, to: c });
  };
  if (pl.stock.length) tryPlay(pl.stock[pl.stock.length - 1], 'stock', 0);
  for (let i = 0; i < pl.hand.length; i++) tryPlay(pl.hand[i], 'hand', i);
  for (let d = 0; d < pl.discards.length; d++) if (pl.discards[d].length) tryPlay(top(pl.discards[d]), 'disc', d);
  for (let i = 0; i < pl.hand.length; i++) for (let d = 0; d < pl.discards.length; d++) out.push({ t: 'discard', i, to: d });
  if (!pl.hand.length) out.push({ t: 'pass' });
  return out;
}

export function canPlay(state, card, ci) {
  return card === COMET || (card & 15) === state.cascades[ci].length + 1;
}

// Führt einen Zug aus (verändert state) und liefert Ereignisse für die Anzeige.
export function applyMove(state, m) {
  if (state.winner !== -1) throw new Error('Spiel ist vorbei');
  const events = [];
  const p = state.turn;
  const pl = state.players[p];
  if (m.t === 'play') {
    let card;
    if (m.from === 'stock') {
      if (!pl.stock.length) throw new Error('Schatzstapel leer');
      card = top(pl.stock);
    } else if (m.from === 'hand') {
      if (!(m.i >= 0 && m.i < pl.hand.length)) throw new Error('Handkarte fehlt');
      card = pl.hand[m.i];
    } else if (m.from === 'disc') {
      if (!pl.discards[m.i] || !pl.discards[m.i].length) throw new Error('Ablage leer');
      card = top(pl.discards[m.i]);
    } else throw new Error('Unbekannte Quelle');
    const casc = state.cascades[m.to];
    if (!casc) throw new Error('Kaskade fehlt');
    if (!canPlay(state, card, m.to)) throw new Error('Karte passt nicht');
    if (m.from === 'stock') pl.stock.pop();
    else if (m.from === 'hand') pl.hand.splice(m.i, 1);
    else pl.discards[m.i].pop();
    casc.push(card);
    state.chain++;
    const st = pl.stats;
    st.plays++;
    if (card === COMET) st.cometPlays++;
    if (m.from === 'stock') st.stockPlays++;
    if (state.chain > st.maxChain) st.maxChain = state.chain;
    events.push({ e: 'play', p, from: m.from, i: m.i, to: m.to, card, as: casc.length, chain: state.chain });

    const fl = state.cfg.farblauf;
    const bonus = fl > 0 && state.chain % fl === 0;

    if (casc.length === state.cfg.max) {
      const pure = !casc.includes(COMET); // Reine Kaskade: ganz ohne Komet
      const blitz = state.chain >= 5; // Blitzkaskade: im Schwung einer Kette ab 5 vollendet
      st.cascades++;
      if (blitz) st.colorCascades++;
      if (pure) st.pureCascades++;
      events.push({ e: 'complete', p, to: m.to, cards: casc.slice(), pure, blitz, domColor: card === COMET ? 3 : card >> 4 });
      for (const cd of casc) state.recycle.push(cd);
      casc.length = 0;
    }
    if (m.from === 'stock') {
      if (!pl.stock.length) {
        state.winner = p;
        events.push({ e: 'win', p });
        return events;
      }
      events.push({ e: 'reveal', p, card: top(pl.stock) });
    }
    if (bonus) {
      st.farblauf++;
      events.push({ e: 'farblauf', p, to: m.to, color: card === COMET ? 3 : card >> 4, chain: state.chain });
      drawCards(state, p, 1, events, 'farblauf');
    }
    if (m.from === 'hand' && !pl.hand.length) drawCards(state, p, state.cfg.hand, events, 'refill');
    return events;
  }
  if (m.t === 'discard') {
    if (!(m.i >= 0 && m.i < pl.hand.length)) throw new Error('Handkarte fehlt');
    if (!pl.discards[m.to]) throw new Error('Ablage fehlt');
    const card = pl.hand.splice(m.i, 1)[0];
    pl.discards[m.to].push(card);
    events.push({ e: 'discard', p, i: m.i, to: m.to, card });
    endTurn(state, events);
    return events;
  }
  if (m.t === 'pass') {
    if (pl.hand.length) throw new Error('Passen nur mit leerer Hand');
    events.push({ e: 'pass', p });
    endTurn(state, events);
    return events;
  }
  throw new Error('Unbekannter Zug');
}

// Prüft, dass keine Karte verloren ging oder doppelt ist (für Tests und Selbstkontrolle).
export function checkInvariant(state) {
  const cnt = new Map();
  const add = (c) => cnt.set(c, (cnt.get(c) || 0) + 1);
  state.draw.forEach(add);
  state.recycle.forEach(add);
  state.cascades.forEach((a) => a.forEach(add));
  for (const pl of state.players) {
    pl.stock.forEach(add);
    pl.hand.forEach(add);
    pl.discards.forEach((d) => d.forEach(add));
  }
  const want = new Map();
  buildDeck(state.cfg).forEach((c) => want.set(c, (want.get(c) || 0) + 1));
  if (want.size !== cnt.size) return false;
  for (const [k, v] of want) if (cnt.get(k) !== v) return false;
  for (const casc of state.cascades) for (let i = 0; i < casc.length; i++) if (casc[i] !== COMET && (casc[i] & 15) !== i + 1) return false;
  return true;
}

// ---------- Talismane (einmal pro Partie, nur für die Spielerin; bewusst außerhalb der Grundregeln) ----------
// Liefert Ereignisse wie applyMove. Wirft bei ungültiger Nutzung.
export function useTalisman(state, id, args = {}) {
  const p = state.turn;
  const pl = state.players[p];
  const events = [];
  if (state.winner !== -1) throw new Error('Spiel ist vorbei');
  if (id === 'blick') {
    // die nächsten drei Karten unter der offenen Schatzkarte ansehen (ändert nichts)
    const n = pl.stock.length;
    events.push({ e: 'peek', p, cards: pl.stock.slice(Math.max(0, n - 4), Math.max(0, n - 1)).reverse() });
  } else if (id === 'umschichten') {
    const a = pl.discards[args.from],
      b = pl.discards[args.to];
    if (!a || !b || a === b || !a.length) throw new Error('Umschichten geht so nicht');
    const card = a.pop();
    b.push(card);
    events.push({ e: 'shift', p, from: args.from, to: args.to, card });
  } else if (id === 'wind') {
    const old = pl.hand.splice(0);
    for (const c of old) state.recycle.push(c);
    events.push({ e: 'wind', p, cards: old });
    drawCards(state, p, state.cfg.hand, events, 'wind');
  } else if (id === 'schweif') {
    if (!(args.i >= 0 && args.i < pl.hand.length) || pl.hand[args.i] === COMET) throw new Error('Diese Karte geht nicht');
    const old = pl.hand[args.i];
    pl.hand[args.i] = COMET; // die alte Karte verlässt das Spiel
    events.push({ e: 'cometize', p, i: args.i, card: old });
  } else throw new Error('Unbekannter Talisman');
  return events;
}
