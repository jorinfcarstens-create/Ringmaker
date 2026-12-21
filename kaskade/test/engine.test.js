import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyMove, legalMoves, checkInvariant, mk, COMET, runLen, clone, buildDeck, DEFAULTS } from '../js/engine.js';
import { chooseMoves, determinize } from '../js/ai.js';
import { playGame } from '../tools/sim.mjs';

test('Deck: 144 Zahlen + 12 Kometen', () => {
  const d = buildDeck(DEFAULTS);
  assert.equal(d.length, 156);
  assert.equal(d.filter((c) => c === COMET).length, 12);
});

test('Start: Stapel, Hand, Invariante', () => {
  const s = newGame({}, 5);
  assert.equal(s.players[0].stock.length, 20);
  assert.equal(s.players[1].stock.length, 20);
  assert.equal(s.players[0].hand.length, 5);
  assert.equal(s.players[1].hand.length, 0);
  assert.ok(checkInvariant(s));
});

test('Nur passende Karten dürfen gelegt werden', () => {
  const s = newGame({}, 5);
  s.players[0].hand = [mk(0, 1), mk(1, 3), mk(2, 2), COMET, mk(3, 9)];
  assert.throws(() => applyMove(s, { t: 'play', from: 'hand', i: 1, to: 0 }));
  applyMove(s, { t: 'play', from: 'hand', i: 0, to: 0 });
  applyMove(s, { t: 'play', from: 'hand', i: 1, to: 0 }); // die 2
  applyMove(s, { t: 'play', from: 'hand', i: 1, to: 0 }); // Komet als 3
  assert.equal(s.cascades[0].length, 3);
  assert.equal(s.chain, 3);
  assert.throws(() => applyMove(s, { t: 'pass' }));
});

test('Eine Zahl, eine Farbe', () => {
  const byVal = new Map();
  for (const c of buildDeck(DEFAULTS)) if (c !== COMET) {
    if (!byVal.has(c & 15)) byVal.set(c & 15, c);
    assert.equal(byVal.get(c & 15), c);
  }
  assert.equal(byVal.size, 12);
});

test('Lauf: jede dritte Karte in einem Zug zieht eine Bonuskarte', () => {
  const s = newGame({}, 9);
  s.players[0].hand = [mk(0, 1), mk(0, 2), mk(0, 1), mk(0, 9), mk(0, 8)];
  applyMove(s, { t: 'play', from: 'hand', i: 0, to: 2 });
  applyMove(s, { t: 'play', from: 'hand', i: 0, to: 2 });
  const ev = applyMove(s, { t: 'play', from: 'hand', i: 0, to: 1 });
  assert.ok(ev.some((e) => e.e === 'farblauf'));
  assert.equal(s.players[0].hand.length, 3);
});

test('Pechschutz: wer nichts legen kann, zieht meist eine passende Karte', () => {
  let helped = 0, stuck = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const s = newGame({ luck: 1 }, seed);
    const needs = new Set(s.cascades.map((c) => c.length + 1));
    const pl = s.players[0];
    const can = [pl.stock.at(-1), ...pl.hand].some((c) => c === COMET || needs.has(c & 15));
    assert.ok(can, 'mit luck 1 ist immer etwas spielbar');
    const s0 = newGame({ luck: 0 }, seed);
    const p0 = s0.players[0];
    if (![p0.stock.at(-1), ...p0.hand].some((c) => c === COMET || (c & 15) === 1)) stuck++;
    else helped++;
    assert.ok(checkInvariant(s));
  }
  assert.ok(stuck > 20);
});

test('Volle Kaskade wird abgeräumt, leere Hand wird aufgefüllt, Ablegen beendet den Zug', () => {
  const s = newGame({ farblauf: 0 }, 11);
  s.cascades[1] = Array.from({ length: 11 }, (_, i) => mk(i % 4, i + 1));
  s.players[0].hand = [mk(0, 12)];
  const ev = applyMove(s, { t: 'play', from: 'hand', i: 0, to: 1 });
  assert.ok(ev.some((e) => e.e === 'complete'));
  assert.equal(s.cascades[1].length, 0);
  assert.equal(s.recycle.length, 12);
  assert.equal(s.players[0].hand.length, 5);
  applyMove(s, { t: 'discard', i: 0, to: 3 });
  assert.equal(s.turn, 1);
  assert.equal(s.players[1].hand.length, 5);
});

test('Letzte Schatzkarte gewinnt', () => {
  const s = newGame({}, 3);
  s.players[0].stock = [mk(0, 1)];
  const ev = applyMove(s, { t: 'play', from: 'stock', i: 0, to: 0 });
  assert.equal(s.winner, 0);
  assert.ok(ev.some((e) => e.e === 'win'));
  assert.equal(legalMoves(s).length, 0);
});

test('KI sieht keine verdeckten Karten: Mischen ändert nur Verdecktes', () => {
  const s = newGame({}, 21);
  const d = determinize(s, 0, { rng: 4 });
  assert.deepEqual(d.players[0].hand, s.players[0].hand);
  assert.equal(d.players[0].stock.at(-1), s.players[0].stock.at(-1));
  assert.equal(d.players[1].stock.at(-1), s.players[1].stock.at(-1));
  assert.deepEqual(d.cascades, s.cascades);
  assert.ok(checkInvariant(d));
});

test('KI-Entscheidung hängt nicht von verdeckten Karten ab (Raptor)', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = newGame({}, seed);
    const a = chooseMoves(clone(s), { level: 3, r: { rng: 77 } });
    const s2 = determinize(s, 0, { rng: 999 + seed });
    const b = chooseMoves(s2, { level: 3, r: { rng: 77 } });
    assert.deepEqual(a, b);
  }
});

test('Alle Stufen spielen 2- bis 4-Spieler-Partien regelgerecht zu Ende', () => {
  let n = 0;
  for (const players of [2, 3, 4])
    for (let seed = 1; seed <= 6; seed++) {
      const lv = [1, 2, 3, 4].map((l) => ({ level: l, worlds: 6 }));
      const s = playGame({ players, stock: 10 }, seed * 31, lv.slice(0, players).reverse(), true);
      assert.notEqual(s.winner, -1);
      assert.ok(checkInvariant(s));
      n++;
    }
  assert.equal(n, 18);
});

test('Regel-Varianten: 3 Kaskaden, 3 Ablagen, kein Komet', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const s = playGame({ cascades: 3, discards: 3, comets: 0, stock: 8 }, seed, [{ level: 3 }, { level: 2 }], true);
    assert.notEqual(s.winner, -1);
  }
});
