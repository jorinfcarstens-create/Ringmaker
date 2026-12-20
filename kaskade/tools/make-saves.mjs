// Erzeugt drei gültige Spielstände (frisch, mittendrin, spät) mit der echten progress.js-Logik.
// node tools/make-saves.mjs  ->  tools/saves/{fresh,mid,late}.json
import { writeFileSync, mkdirSync } from 'node:fs';
import * as P from '../js/progress.js';
import { OPPONENTS, ALBUM, TALISMANS } from '../js/data.js';
import { BACKS, ACCESSORIES } from '../js/art.js';

let v = null;
P.setStorage({ get: () => v, set: (x) => (v = x) });
let r = 7;
const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);

function fakeGame(won, { chain = 4, lead = 0, stock = 12, plays = 30 } = {}) {
  return {
    winner: won ? 0 : 1,
    cfg: { stock },
    players: [
      { stats: { plays, stockPlays: Math.min(stock, 12), cometPlays: 2, maxChain: chain, farblauf: 2, cascades: 3, colorCascades: chain > 8 ? 1 : 0, pureCascades: 0, turns: stock + 6 } },
      { stock: new Array(lead).fill(5) },
    ],
  };
}
function playJourney(id, stars, times = 1) {
  const m = P.matchConfig('journey', id);
  for (let i = 0; i < times; i++) {
    const want = i === 0 ? stars : 3;
    P.finishMatch(m, fakeGame(true, { chain: want >= 2 ? 7 : 4, lead: want >= 3 ? m.goals.lead + 1 : 0, stock: m.rules.stock || 20 }), {}, rnd);
  }
}
function dailyDays(n, endOffset = 1) {
  const d = new Date();
  d.setDate(d.getDate() - endOffset);
  for (let i = 0; i < n; i++) {
    P.S.daily.days[P.today(d)] = 2;
    d.setDate(d.getDate() - 1);
  }
}
const out = (name) => {
  writeFileSync(new URL('./saves/' + name + '.json', import.meta.url), JSON.stringify(P.S));
  console.log(name, 'stars', P.totalStars(), 'shells', P.S.shells, 'level', P.S.level, 'album', P.albumCount(), 'decks', P.S.decks.join(','), 'tower', P.towerOpen(), P.S.tower.floor);
};
mkdirSync(new URL('./saves/', import.meta.url), { recursive: true });

// frisch
P.resetAll();
out('fresh');

// mittendrin: Farnlichtung + Glutgipfel komplett-ish, Frostschlucht angefangen
P.resetAll();
const plan = { nuckel: [3, 4], broesel: [3, 2], tupfi: [3, 1], moosbart: [3, 1], 'oma-farnwedel': [3, 3], funka: [3, 1], glutnase: [3, 1], zunder: [3, 1], russpfote: [3, 1], 'don-magma': [3, 2], schneeflo: [3, 1], frostine: [2, 1] };
for (const [id, [s, t]] of Object.entries(plan)) playJourney(id, s, 1), t > 1 && playJourney(id, 1, t - 1);
// eine Niederlage
P.finishMatch(P.matchConfig('journey', 'eisbart'), fakeGame(false), {}, rnd);
P.S.tower.floor = 4;
P.S.stats.towerBest = 3;
dailyDays(3, 1);
P.S.stats.dailyDone = 5;
const someAlbum = ALBUM.filter((a) => ['nest', 'vulkan', 'eiszeit'].includes(a.deck)).slice(0, 26).filter((_, i) => i % 4 !== 3);
P.S.album = {};
someAlbum.slice(0, 20).forEach((a, i) => (P.S.album[a.id] = 1 + (i % 3)));
P.S.stats.albumFound = P.albumCount();
P.S.shells = 640;
P.S.lastBackup = 0;
P.checkAchievements();
P.S.shells = 640;
P.save();
out('mid');

// spät: alles freigeschaltet
P.resetAll();
for (const o of OPPONENTS) playJourney(o.id, 3, 11);
P.S.tower.floor = 30;
P.S.stats.towerBest = 29;
dailyDays(12, 0);
P.S.stats.dailyDone = 60;
P.S.stats.dailyStreakBest = 21;
for (const a of ALBUM) P.S.album[a.id] = 1 + (a.rarity === 1 ? 4 : 1);
P.S.stats.albumFound = 72;
P.S.backs = BACKS.map((b) => b.id);
P.S.accessories = [...ACCESSORIES];
P.S.talismans = TALISMANS.map((t) => t.id);
P.S.decks = ['nest', 'vulkan', 'eiszeit', 'urmeer', 'klippen', 'museum'];
P.S.deck = 'urmeer';
P.S.back = 'sterne';
P.S.avatar = { species: 'para', color: '#9B6DDE', accessory: 'crown' };
P.S.stats.winStreakBest = 17;
P.S.lastBackup = Date.now() - 3 * 864e5;
P.checkAchievements();
P.S.shells = 2000;
P.save();
out('late');
