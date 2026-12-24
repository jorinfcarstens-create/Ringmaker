// Kaskade – Fortschritt: Spielstand, Sterne, Muscheln, Stufen, Album, Erfolge, Tagesaufgabe, Turm.
// Reine Logik ohne DOM. Speicherort ist austauschbar (setStorage), Standard: localStorage.
import { OPPONENTS, REGIONS, ACHIEVEMENTS, ALBUM, TITLES, TALISMANS, DAILY_TWISTS } from './data.js';

const KEY = 'kaskade.save.v1';
let backend = {
  get() {
    try {
      return globalThis.localStorage ? globalThis.localStorage.getItem(KEY) : null;
    } catch (e) {
      return null;
    }
  },
  set(v) {
    try {
      if (globalThis.localStorage) globalThis.localStorage.setItem(KEY, v);
    } catch (e) {}
  },
};
export function setStorage(b) {
  backend = b;
}

export const BACK_PRICES = { sterne: 150, streifen: 250, tatzen: 400, bernstein: 600, regenbogen: 900, nacht: 1200 };
export const ACCESSORY_PRICES = { none: 0, leaf: 0, bow: 60, flower: 90, scarf: 120, bandana: 160, hat: 200, glasses: 260, star: 320, headphones: 400, monocle: 500, crown: 800 };
export const DECK_PRICES = { nest: 0, vulkan: 400, eiszeit: 700, urmeer: 1000, klippen: 1400, museum: 1800 };
export const CHAIN_GOAL = 6;

function fresh() {
  return {
    v: 1,
    created: Date.now(),
    name: 'Vera',
    shells: 0,
    xp: 0,
    level: 1,
    stars: {}, // Gegner-id -> Bitmaske (1 Sieg, 2 Kette, 4 deutlich)
    wins: {},
    losses: {},
    decks: ['nest'],
    deck: 'nest',
    backs: ['nest'],
    back: 'nest',
    talismans: ['blick'],
    talisman: 'blick',
    accessories: ['none', 'leaf'],
    avatar: { species: 'bronto', color: '#FF8FB1', accessory: 'leaf' },
    album: {},
    ach: {}, // Erfolg-id -> erreichte Stufe
    stats: {},
    daily: { last: '', streak: 0, days: {} },
    tower: { floor: 1 },
    streak: 0,
    settings: { sound: true, music: false, speed: 1, hints: true, confirmDiscard: false, quick: false },
    tutorialDone: false,
    lastBackup: 0,
    current: null, // laufende Partie (zum Fortsetzen)
  };
}

export let S = fresh();

export function load() {
  const raw = backend.get();
  if (raw) {
    try {
      const o = JSON.parse(raw);
      if (o && o.v === 1) S = merge(fresh(), o);
    } catch (e) {}
  }
  return S;
}
function merge(base, o) {
  for (const k of Object.keys(o)) {
    if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && k !== 'current') base[k] = { ...base[k], ...o[k] };
    else base[k] = o[k];
  }
  return base;
}
// ---------- Zweite Sicherung in IndexedDB ----------
// localStorage und IndexedDB werden beide beschrieben; beim Start gewinnt der neuere Stand.
// So überlebt der Fortschritt, wenn das Gerät einen der beiden Speicher leert.
function idb(mode, fn) {
  return new Promise((resolve) => {
    try {
      if (!globalThis.indexedDB) return resolve(null);
      const rq = globalThis.indexedDB.open('kaskade', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onerror = () => resolve(null);
      rq.onsuccess = () => {
        try {
          const tx = rq.result.transaction('kv', mode);
          const r = fn(tx.objectStore('kv'));
          tx.oncomplete = () => resolve(r ? r.result : null);
          tx.onerror = tx.onabort = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      };
    } catch (e) {
      resolve(null);
    }
  });
}
let mirrorTimer = 0;
function mirror(text) {
  if (!globalThis.indexedDB) return;
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(() => idb('readwrite', (st) => st.put(text, KEY)), 400);
}
// Beim Start aufrufen (nach load): holt den Stand aus IndexedDB, falls er neuer ist oder localStorage leer.
export async function restoreMirror() {
  const raw = await idb('readonly', (st) => st.get(KEY));
  if (!raw) return false;
  try {
    const o = JSON.parse(raw);
    if (o && o.v === 1 && (o.savedAt || 0) > (S.savedAt || 0)) {
      S = merge(fresh(), o);
      backend.set(JSON.stringify(S));
      return true;
    }
  } catch (e) {}
  return false;
}

let listeners = [];
export function onChange(fn) {
  listeners.push(fn);
}
export function save() {
  S.savedAt = Date.now();
  const text = JSON.stringify(S);
  backend.set(text);
  mirror(text);
  for (const fn of listeners) fn(S);
}
export function resetAll() {
  S = fresh();
  save();
}
export function exportSave() {
  S.lastBackup = Date.now();
  save();
  return JSON.stringify({ app: 'kaskade', when: new Date().toISOString(), save: S });
}
export function importSave(text) {
  const o = JSON.parse(text);
  if (!o || o.app !== 'kaskade' || !o.save || o.save.v !== 1) throw new Error('Das ist kein Kaskade-Spielstand.');
  S = merge(fresh(), o.save);
  save();
}

// ---------- Abfragen ----------
const bits = (n) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
export const stat = (k) => S.stats[k] || 0;
export const starsOf = (oppId) => bits(S.stars[oppId] || 0);
export const starMask = (oppId) => S.stars[oppId] || 0;
export function totalStars() {
  let n = 0;
  for (const k in S.stars) n += bits(S.stars[k]);
  return n;
}
export const xpNeed = (level) => 60 + 30 * level;
export function titleFor(level) {
  let t = TITLES[0].title;
  for (const x of TITLES) if (level >= x.level) t = x.title;
  return t;
}
export function nextTitle(level) {
  return TITLES.find((x) => x.level > level) || null;
}
export const oppById = (id) => OPPONENTS.find((o) => o.id === id);
export const regionOpps = (rid) => OPPONENTS.filter((o) => o.region === rid);
export function regionUnlocked(rid) {
  const i = REGIONS.findIndex((r) => r.id === rid);
  if (i <= 0) return true;
  const prevBoss = regionOpps(REGIONS[i - 1].id).at(-1);
  return totalStars() >= REGIONS[i].starsNeeded && (S.stars[prevBoss.id] || 0) > 0;
}
// Warum eine Region noch zu ist: { stars: fehlende Sterne, boss: Name des offenen Bosses | null }
export function regionLockInfo(rid) {
  const i = REGIONS.findIndex((r) => r.id === rid);
  if (i <= 0) return null;
  const prevBoss = regionOpps(REGIONS[i - 1].id).at(-1);
  return { stars: Math.max(0, REGIONS[i].starsNeeded - totalStars()), boss: (S.stars[prevBoss.id] || 0) > 0 ? null : prevBoss.name };
}
export function opponentUnlocked(id) {
  const o = oppById(id);
  if (!regionUnlocked(o.region)) return false;
  const list = regionOpps(o.region);
  const i = list.indexOf(o);
  return i === 0 || (S.stars[list[i - 1].id] || 0) > 0;
}
export function nextOpponent() {
  for (const o of OPPONENTS) if (!(S.stars[o.id] > 0)) return opponentUnlocked(o.id) ? o : null;
  return null;
}
export function medal(id) {
  const w = S.wins[id] || 0;
  return w >= 10 ? 3 : w >= 3 ? 2 : w >= 1 ? 1 : 0;
}
export function albumCount() {
  return Object.keys(S.album).length;
}
export function achState(a) {
  const tier = S.ach[a.id] || 0;
  const value = stat(a.stat);
  const goal = a.goals[Math.min(tier, a.goals.length - 1)];
  return { tier, tiers: a.goals.length, value, goal, done: tier >= a.goals.length };
}

// ---------- Kaufen und Ausrüsten ----------
export function price(type, id) {
  if (type === 'deck') return DECK_PRICES[id] ?? 999;
  if (type === 'back') return BACK_PRICES[id] ?? 0;
  if (type === 'accessory') return ACCESSORY_PRICES[id] ?? 100;
  if (type === 'talisman') return TALISMANS.find((t) => t.id === id)?.price ?? 0;
  return 0;
}
const LISTS = { deck: 'decks', back: 'backs', accessory: 'accessories', talisman: 'talismans' };
export const owns = (type, id) => S[LISTS[type]].includes(id);
export function buy(type, id) {
  if (owns(type, id)) return false;
  const p = price(type, id);
  if (S.shells < p) return false;
  S.shells -= p;
  S[LISTS[type]].push(id);
  if (type === 'deck' && !S.backs.includes(id)) S.backs.push(id);
  S.stats.decksOwned = S.decks.length;
  checkAchievements();
  save();
  return true;
}
export function equip(type, id) {
  if (!owns(type, id)) return false;
  if (type === 'deck') S.deck = id;
  else if (type === 'back') S.back = id;
  else if (type === 'talisman') S.talisman = id;
  else if (type === 'accessory') S.avatar.accessory = id;
  save();
  return true;
}
export function setAvatar(patch) {
  Object.assign(S.avatar, patch);
  save();
}
export function setSetting(k, v) {
  S.settings[k] = v;
  save();
}

// ---------- Partien vorbereiten ----------
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function today(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
export function dailyInfo(date = today()) {
  const h = hash('kaskade' + date);
  const twist = DAILY_TWISTS[h % DAILY_TWISTS.length];
  // Gegner aus dem bereits erreichten Bereich, damit die Tagesaufgabe fair bleibt
  let reach = OPPONENTS.filter((o) => (S.stars[o.id] || 0) > 0).length;
  reach = Math.max(4, Math.min(OPPONENTS.length, reach + 2));
  const opp = OPPONENTS[(h >>> 8) % reach];
  return { date, twist, opp, seed: h, done: S.daily.days[date] !== undefined, streak: dailyStreak() };
}
export function dailyStreak() {
  // Serie zählt aufeinanderfolgende Tage bis heute oder gestern
  let n = 0;
  const d = new Date();
  if (S.daily.days[today(d)] === undefined) d.setDate(d.getDate() - 1);
  while (S.daily.days[today(d)] !== undefined) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
export function towerInfo(floor = S.tower.floor) {
  const h = hash('turm' + floor);
  const level = floor <= 2 ? 1 : floor <= 6 ? 2 : floor <= 12 ? 3 : 4;
  const slipBase = { 1: 0.4, 2: 0.3, 3: 0.25, 4: 0.3 }[level];
  const start = { 1: 1, 2: 3, 3: 7, 4: 13 }[level];
  const slip = Math.max(0, +(slipBase - (floor - start) * 0.04).toFixed(2));
  const stock = Math.min(20, 10 + Math.floor(floor / 3));
  const handicap = floor > 22 ? Math.min(8, Math.floor((floor - 20) / 3)) : 0; // ab hier startet Vera mit mehr Karten
  const twist = floor % 3 === 0 ? DAILY_TWISTS[h % DAILY_TWISTS.length] : null;
  const opp = OPPONENTS[(h >>> 5) % OPPONENTS.length];
  return { floor, level, slip, stock, handicap, twist, opp };
}

// Liefert alles, was der Spieltisch für eine Partie braucht.
// kind: 'journey' (id = Gegner-id) | 'daily' | 'tower' | 'free' (id = Stufe 1..4)
export function matchConfig(kind, id) {
  let opp, rules, level, slip, w, seed = (Math.random() * 2 ** 31) | 0, note = '', title = '';
  if (kind === 'journey') {
    opp = oppById(id);
    rules = { ...opp.rules };
    level = opp.level;
    slip = opp.slip;
    w = opp.w;
    note = opp.ruleNote;
    title = REGIONS.find((r) => r.id === opp.region).name;
  } else if (kind === 'daily') {
    const d = dailyInfo();
    opp = d.opp;
    rules = { stock: 12, ...d.twist.rules };
    level = opp.level;
    slip = opp.slip;
    w = opp.w;
    seed = d.seed | 0;
    note = d.twist.desc;
    title = 'Tagesaufgabe: ' + d.twist.name;
    id = d.date;
  } else if (kind === 'tower') {
    const t = towerInfo();
    opp = t.opp;
    rules = { stock: t.stock, ...(t.twist ? t.twist.rules : {}) };
    if (t.twist) rules.stock = Math.max(rules.stock, t.stock);
    if (t.handicap) rules.stocks = [rules.stock + t.handicap, rules.stock];
    level = t.level;
    slip = t.slip;
    w = opp.w;
    note = (t.twist ? t.twist.desc : '') + (t.handicap ? ' Du startest mit ' + t.handicap + ' Karten mehr.' : '');
    title = 'Sternenturm, Etage ' + t.floor;
    id = t.floor;
  } else {
    level = +id || 2;
    const pool = OPPONENTS.filter((o) => o.level === level);
    opp = pool[Math.floor(Math.random() * pool.length)];
    rules = { stock: 12 };
    slip = 0;
    w = opp.w;
    title = 'Freies Spiel';
  }
  const stock = rules.stock || 20;
  return {
    kind,
    id,
    title,
    note,
    opp: { id: opp.id, name: opp.name, species: opp.species, color: opp.color, accessory: opp.accessory, style: opp.style, intro: opp.intro, quotes: opp.quotes, boss: !!opp.boss && kind === 'journey' },
    rules: { players: 2, ...rules, first: kind === 'daily' ? 0 : Math.random() < 0.5 ? 0 : 1 },
    ai: { level, slip, w },
    seed,
    deck: S.deck,
    back: S.back,
    talisman: S.talisman,
    goals: { chain: CHAIN_GOAL, lead: Math.max(2, Math.ceil(stock * 0.3)) },
  };
}

// ---------- Partie abrechnen ----------
function add(k, n = 1) {
  S.stats[k] = (S.stats[k] || 0) + n;
}
function best(k, n) {
  if (n > (S.stats[k] || 0)) S.stats[k] = n;
}
function grantAlbum(preferNew, rnd = Math.random) {
  const pool = ALBUM.filter((a) => S.decks.includes(a.deck));
  const missing = pool.filter((a) => !S.album[a.id]);
  const from = missing.length && (preferNew || rnd() < 0.65) ? missing : pool;
  // seltene Dinos sind seltener
  const weights = from.map((a) => [6, 3, 1][a.rarity - 1] || 1);
  let t = rnd() * weights.reduce((x, y) => x + y, 0);
  let pick = from[0];
  for (let i = 0; i < from.length; i++) {
    t -= weights[i];
    if (t <= 0) {
      pick = from[i];
      break;
    }
  }
  const isNew = !S.album[pick.id];
  S.album[pick.id] = (S.album[pick.id] || 0) + 1;
  let shells = 0;
  if (isNew) add('albumFound');
  else {
    shells = 5 * pick.rarity;
    S.shells += shells;
    add('shellsEarned', shells);
  }
  return { entry: pick, isNew, shells };
}
export function checkAchievements() {
  const out = [];
  S.stats.level = S.level;
  S.stats.stars = totalStars();
  S.stats.decksOwned = S.decks.length;
  for (const a of ACHIEVEMENTS) {
    let tier = S.ach[a.id] || 0;
    while (tier < a.goals.length && stat(a.stat) >= a.goals[tier]) {
      S.shells += a.shells[tier];
      add('shellsEarned', a.shells[tier]);
      out.push({ ach: a, tier: tier + 1, shells: a.shells[tier], goal: a.goals[tier] });
      tier++;
    }
    S.ach[a.id] = tier;
  }
  return out;
}
function addXp(n, levelUps) {
  S.xp += n;
  while (S.xp >= xpNeed(S.level)) {
    S.xp -= xpNeed(S.level);
    S.level++;
    const shells = Math.min(150, 20 + 5 * S.level);
    S.shells += shells;
    add('shellsEarned', shells);
    const t = TITLES.find((x) => x.level === S.level);
    levelUps.push({ level: S.level, shells, title: t ? t.title : null, album: S.level % 5 === 0 ? grantAlbum(true) : null });
  }
}

// match: Ergebnis von matchConfig. g: Endzustand der Engine. extra: { talismanUsed, hintsUsed, maxDeficit }
// Spielerin ist immer Index 0.
export function finishMatch(match, g, extra = {}, rnd = Math.random) {
  const me = g.players[0],
    op = g.players[1],
    st = me.stats;
  const won = g.winner === 0;
  const res = { won, kind: match.kind, shells: [], xp: 0, levelUps: [], album: [], achievements: [], unlocks: [], starsBefore: 0, starsAfter: 0, starMask: 0, newMask: 0, goals: match.goals, medalUp: 0 };
  const regionsBefore = REGIONS.filter((r) => regionUnlocked(r.id)).map((r) => r.id);
  const giveShells = (label, n) => {
    if (n > 0) {
      res.shells.push({ label, n });
      S.shells += n;
      add('shellsEarned', n);
    }
  };

  add('games');
  add('cardsPlayed', st.plays);
  add('treasurePlayed', st.stockPlays);
  add('cometsPlayed', st.cometPlays);
  add('farblauf', st.farblauf);
  add('cascades', st.cascades);
  add('colorCascades', st.colorCascades);
  add('pureCascades', st.pureCascades);
  best('maxChain', st.maxChain);
  if (extra.talismanUsed) add('talismansUsed');
  add('hintsUsed', extra.hintsUsed || 0);

  // Sterne (auch einzeln sammelbar)
  let mask = 0;
  if (won) {
    mask |= 1;
    if (st.maxChain >= match.goals.chain) mask |= 2;
    if (op.stock.length >= match.goals.lead) mask |= 4;
  }
  res.starMask = mask;

  if (won) {
    add('wins');
    S.streak++;
    best('winStreakBest', S.streak);
    if (op.stock.length * 2 >= (g.cfg.stocks ? g.cfg.stocks[1] : g.cfg.stock)) add('perfectWins');
    if (st.turns <= (g.cfg.stocks ? g.cfg.stocks[0] : g.cfg.stock) + 2) add('fastWins');
    if ((extra.maxDeficit || 0) >= 5) add('comebackWins');
    if (st.cometPlays === 0) add('noCometWins');
    giveShells('Sieg', 20 + 5 * match.ai.level);
  } else {
    S.streak = 0;
    giveShells('Fürs Mitspielen', 5 + Math.min(10, st.stockPlays));
  }
  if (st.maxChain >= 5) giveShells('Kette ×' + st.maxChain, st.maxChain * 2);
  if (st.farblauf) giveShells(st.farblauf === 1 ? 'Lauf' : st.farblauf + ' Läufe', st.farblauf);
  if (st.cascades) giveShells(st.cascades === 1 ? 'Kaskade vollendet' : st.cascades + ' Kaskaden vollendet', st.cascades * 3);
  if (st.colorCascades) giveShells(st.colorCascades === 1 ? 'Blitzkaskade' : st.colorCascades + ' Blitzkaskaden', st.colorCascades * 10);
  if (st.pureCascades) giveShells('Kaskade ohne Komet', st.pureCascades * 5);

  if (match.kind === 'journey') {
    const id = match.id;
    const before = S.stars[id] || 0;
    res.starsBefore = bits(before);
    const medalBefore = medal(id);
    if (won) {
      S.wins[id] = (S.wins[id] || 0) + 1;
      S.stars[id] = before | mask;
      res.newMask = mask & ~before;
      if (bits(res.newMask)) giveShells(bits(res.newMask) === 1 ? 'Neuer Stern' : bits(res.newMask) + ' neue Sterne', bits(res.newMask) * 15);
      if (match.opp.boss) {
        add('bossWins');
        if (!before) giveShells('Boss besiegt', 100);
      }
      if (medal(id) > medalBefore) {
        res.medalUp = medal(id);
        if (res.medalUp === 3) add('goldMedals');
        giveShells(['', 'Bronze-Medaille', 'Silber-Medaille', 'Gold-Medaille'][res.medalUp], [0, 5, 20, 60][res.medalUp]);
      }
    } else S.losses[id] = (S.losses[id] || 0) + 1;
    res.starsAfter = bits(S.stars[id] || 0);
  } else if (match.kind === 'daily') {
    const date = match.id;
    const first = S.daily.days[date] === undefined;
    const prev = S.daily.days[date] || 0;
    S.daily.days[date] = Math.max(prev, bits(mask));
    S.daily.last = date;
    if (first) {
      add('dailyDone');
      best('dailyStreakBest', dailyStreak());
      giveShells('Tagesaufgabe', won ? 40 : 15);
      const s = dailyStreak();
      if (s > 1) giveShells('Serie: ' + s + ' Tage', Math.min(50, s * 5));
    }
    res.starsAfter = bits(mask);
  } else if (match.kind === 'tower') {
    if (won) {
      best('towerBest', S.tower.floor);
      giveShells('Etage ' + S.tower.floor + ' geschafft', 10 + S.tower.floor * 2);
      S.tower.floor++;
    }
    res.starsAfter = bits(mask);
  } else res.starsAfter = bits(mask);

  // Album: ein Fund pro Sieg, Glücksfund bei Niederlage, Extra bei besonderen Zügen
  if (won || rnd() < 0.25) res.album.push(grantAlbum(false, rnd));
  if (st.maxChain >= 10) res.album.push(grantAlbum(true, rnd));

  const xp = st.plays + (won ? 40 : 10) + bits(mask) * 10;
  res.xp = xp;
  addXp(xp, res.levelUps);

  // Regionen und ihre Decks freischalten
  const regionsDone = REGIONS.filter((r) => (S.stars[regionOpps(r.id).at(-1).id] || 0) > 0).length;
  S.stats.regionsDone = regionsDone;
  for (const r of REGIONS)
    if (regionUnlocked(r.id) && !regionsBefore.includes(r.id)) {
      res.unlocks.push({ type: 'region', id: r.id, name: r.name });
      if (!S.decks.includes(r.deck)) {
        S.decks.push(r.deck);
        if (!S.backs.includes(r.deck)) S.backs.push(r.deck);
        res.unlocks.push({ type: 'deck', id: r.deck, name: r.deck });
      }
    }
  if (regionsDone >= 2 && !S.towerOpen) {
    S.towerOpen = true;
    res.unlocks.push({ type: 'tower', id: 'tower', name: 'Sternenturm' });
  }
  res.achievements = checkAchievements();
  S.current = null;
  save();
  res.shellsTotal = res.shells.reduce((a, b) => a + b.n, 0) + res.achievements.reduce((a, b) => a + b.shells, 0);
  return res;
}
export const towerOpen = () => !!S.towerOpen;
