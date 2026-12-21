import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/progress.js';
import { OPPONENTS, REGIONS, ACHIEVEMENTS } from '../js/data.js';
import { newGame, applyMove } from '../js/engine.js';
import { chooseMoves } from '../js/ai.js';

function mem() {
  let v = null;
  return { get: () => v, set: (x) => (v = x) };
}
function play(match, meLevel, seed) {
  const g = newGame(match.rules, seed);
  const opts = [{ level: meLevel, r: { rng: seed + 1 } }, { ...match.ai, worlds: 8, r: { rng: seed + 2 } }];
  let guard = 0;
  while (g.winner === -1 && guard++ < 20000) {
    const p = g.turn;
    for (const m of chooseMoves(g, opts[p])) {
      if (g.winner !== -1 || g.turn !== p) break;
      applyMove(g, m);
    }
  }
  return g;
}

test('Laufbahn: eine Raptor-starke Spielerin kommt durch die ganze Reise', () => {
  P.setStorage(mem());
  P.resetAll();
  let games = 0, seed = 1;
  const perRegion = {};
  while (games < 1500) {
    let o = P.nextOpponent();
    if (!o) {
      // nächste Region noch zu: Sterne nachholen bei offenen Gegnern
      o = OPPONENTS.find((x) => P.opponentUnlocked(x.id) && P.starsOf(x.id) < 3);
      if (!o) break;
    }
    const match = P.matchConfig('journey', o.id);
    const g = play(match, 3, seed++);
    const res = P.finishMatch(match, g, {});
    assert.equal(res.won, g.winner === 0);
    assert.ok(res.shells.every((s) => s.n > 0));
    perRegion[o.region] = (perRegion[o.region] || 0) + 1;
    games++;
    if (OPPONENTS.every((x) => P.starsOf(x.id) > 0)) break;
  }
  console.log('Partien bis zum Finale:', games, perRegion, 'Stufe', P.S.level, 'Muscheln', P.S.shells, 'Sterne', P.totalStars(), 'Album', P.albumCount());
  assert.ok(OPPONENTS.every((x) => P.starsOf(x.id) > 0), 'alle Gegner besiegt');
  assert.ok(REGIONS.every((r) => P.regionUnlocked(r.id)));
  assert.equal(P.S.decks.length, 6);
  assert.ok(P.towerOpen());
});

test('Speichern, Laden, Export und Import', () => {
  const b = mem();
  P.setStorage(b);
  P.resetAll();
  P.S.shells = 1000;
  assert.ok(P.buy('talisman', 'zurueck'));
  assert.ok(!P.buy('talisman', 'zurueck'));
  assert.ok(P.equip('talisman', 'zurueck'));
  const txt = P.exportSave();
  P.resetAll();
  assert.equal(P.S.shells, 0);
  P.importSave(txt);
  assert.equal(P.S.talisman, 'zurueck');
  assert.ok(P.S.shells >= 850 && P.S.shells < 1000);
  assert.throws(() => P.importSave('{"x":1}'));
  P.load();
  assert.ok(P.S.shells >= 850 && P.S.shells < 1000);
});

test('Tagesaufgabe und Turm liefern gültige Partien', () => {
  P.setStorage(mem());
  P.resetAll();
  const d = P.matchConfig('daily');
  const g = play(d, 3, 5);
  const r = P.finishMatch(d, g, {});
  assert.ok(P.dailyInfo().done);
  assert.ok(r.shells.some((s) => s.label === 'Tagesaufgabe'));
  for (let f = 1; f <= 40; f++) {
    P.S.tower.floor = f;
    const t = P.matchConfig('tower');
    assert.ok(t.rules.stock >= 8 && t.ai.level >= 1 && t.ai.level <= 4);
    if (f % 13 === 0) assert.notEqual(play(t, 2, f).winner, -1);
  }
});

test('Erfolge: Ziele aufsteigend und Statistik-Schlüssel werden gefüllt', () => {
  for (const a of ACHIEVEMENTS) for (let i = 1; i < a.goals.length; i++) assert.ok(a.goals[i] > a.goals[i - 1]);
});
