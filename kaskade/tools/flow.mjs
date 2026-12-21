// Misst den Spielfluss: Anteil der Züge ohne gespielte Karte, längste Pechsträhne, Partielänge.
// Aufruf: node tools/flow.mjs [partien] [cfg-json] [stufeA] [stufeB]
import { newGame, applyMove, legalMoves } from '../js/engine.js';
import { chooseMoves } from '../js/ai.js';
const N = +(process.argv[2] || 300);
const cfg = process.argv[3] ? JSON.parse(process.argv[3]) : {};
const la = +(process.argv[4] || 3), lb = +(process.argv[5] || 3);
let forced = 0, forcedA = 0, turnsA = 0, blankA = 0, turns = 0, blank = 0, worst = 0, sumWorst = 0, games3 = 0, plays = 0, both = 0, first = 0;
for (let g = 0; g < N; g++) {
  const s = newGame({ stock: 12, ...cfg, first: g % 2 }, 5000 + g);
  const o = [{ level: la, r: { rng: g * 3 + 1 } }, { level: lb, r: { rng: g * 3 + 2 } }];
  const streak = [0, 0]; let w = 0, bothRun = 0, bothMax = 0, guard = 0;
  while (s.winner === -1 && guard++ < 20000) {
    const p = s.turn, before = s.players[p].stats.plays;
    const stuck = !legalMoves(s).some((m) => m.t === 'play'); if (stuck) { forced++; if (p === 0) forcedA++; } if (p === 0) turnsA++;
    while (s.turn === p && s.winner === -1) for (const m of chooseMoves(s, o[p])) { if (s.turn !== p || s.winner !== -1) break; applyMove(s, m); }
    const n = s.players[p].stats.plays - before;
    turns++; plays += n;
    if (n === 0 && p === 0) blankA++;
    if (n === 0) { blank++; streak[p]++; w = Math.max(w, streak[p]); bothRun++; bothMax = Math.max(bothMax, bothRun); } else { streak[p] = 0; bothRun = 0; }
  }
  if (s.winner === 0) first++;
  sumWorst += w; worst = Math.max(worst, w); if (w >= 3) games3++; both += bothMax;
}
console.log(JSON.stringify(cfg), `Züge/Partie ${(turns / N).toFixed(1)}  Karten/Zug ${(plays / turns).toFixed(2)}  Leerzüge ${(100 * blank / turns).toFixed(1)}%  Ø längste Pechsträhne ${(sumWorst / N).toFixed(2)}  Partien mit Strähne≥3: ${(100 * games3 / N).toFixed(0)}%  Ø längste gemeinsame Flaute ${(both / N).toFixed(2)}  erzwungen ${(100 * forced / turns).toFixed(1)}%  A: leer ${(100 * blankA / turnsA).toFixed(1)}% erzwungen ${(100 * forcedA / turnsA).toFixed(1)}%  SiegA ${(100 * first / N).toFixed(0)}%`);
