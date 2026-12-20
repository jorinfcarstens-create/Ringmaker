// KI gegen KI. Aufruf: node tools/sim.mjs A B [partien] [cfg-json] [optsA-json] [optsB-json]
import { newGame, applyMove, checkInvariant } from '../js/engine.js';
import { chooseMoves } from '../js/ai.js';

export function playGame(cfg, seed, optsList, check) {
  const s = newGame(cfg, seed);
  const opts = optsList.map((o, i) => ({ ...o, r: { rng: seed * 7919 + i * 104729 } }));
  let guard = 0;
  while (s.winner === -1 && guard++ < 20000) {
    const p = s.turn;
    const moves = chooseMoves(s, opts[p]);
    for (const m of moves) {
      if (s.winner !== -1 || s.turn !== p) break;
      applyMove(s, m);
    }
    if (check && guard % 50 === 0 && !checkInvariant(s)) throw new Error('Invariante verletzt, seed ' + seed);
  }
  return s;
}

export function match(a, b, n, cfg = {}, seed0 = 1000) {
  let wa = 0, wb = 0, draws = 0, turns = 0, plays = 0, chain = 0, fl = 0, casc = 0, left = 0;
  for (let g = 0; g < n; g++) {
    const flip = g % 2 === 1;
    const s = playGame({ ...cfg, first: 0 }, seed0 + (g >> 1), flip ? [b, a] : [a, b]);
    const wi = s.winner;
    if (wi < 0) draws++;
    else if ((wi === 0) !== flip) wa++;
    else wb++;
    turns += s.turnCount;
    for (const pl of s.players) { plays += pl.stats.plays; fl += pl.stats.farblauf; casc += pl.stats.cascades; chain = Math.max(chain, pl.stats.maxChain); }
    if (wi >= 0) left += s.players[1 - wi].stock.length;
  }
  return { wa, wb, draws, pa: wa / n, turns: turns / n, plays: plays / n, farblauf: fl / n, cascades: casc / n, maxChain: chain, loserLeft: left / n };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const [A, B, N, cfgJ, oa, ob] = process.argv.slice(2);
  const a = { level: +A, ...(oa ? JSON.parse(oa) : {}) };
  const b = { level: +B, ...(ob ? JSON.parse(ob) : {}) };
  const t0 = Date.now();
  const r = match(a, b, +(N || 200), cfgJ ? JSON.parse(cfgJ) : {});
  console.log(`L${A} vs L${B}:`, JSON.stringify(r), ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
