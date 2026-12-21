// Spielt ganze Partien über die echte Oberfläche (Tippen, Doppeltippen, Ziehen) und prüft nach
// jedem Zug, dass die Anzeige dem Spielstand der Engine entspricht.
// Aufruf (Server muss laufen: python3 -m http.server 8101 im Ordner kaskade):
//   node tools/bot-game.mjs            alle Szenarien
//   node tools/bot-game.mjs nest-win   nur eines
// Bildschirmfotos landen in tools/shots/game-*.png
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = 'http://localhost:8101/tools/dev-game.html?';
const SHOTS = new URL('./shots/', import.meta.url).pathname;
const only = process.argv[2];

const SCEN = [
  { name: 'nest-win', q: 'deck=nest&level=1&slip=0.7&stock=8&seed=11&first=0', vp: [390, 844], strat: 'smart', expect: 'win', talisman: 'blick', hint: true, shots: { start: 'game-start-390', opp: 'game-opp-turn-390', win: 'game-result-win-390' } },
  { name: 'vulkan-5c-loss', q: 'deck=vulkan&cascades=5&level=4&stock=8&seed=5&first=1', vp: [390, 844], strat: 'bad', expect: 'loss', talisman: 'wind', shots: { start: 'game-vulkan-5c-390', lose: 'game-result-lose-390', complete: 'game-complete-390' } },
  { name: 'museum-h6-d3', q: 'deck=museum&hand=6&discards=3&level=2&slip=0.5&stock=9&seed=21&first=0', vp: [430, 932], strat: 'good', talisman: 'umschichten', shots: { start: 'game-museum-430', farblauf: 'game-farblauf-430' } },
  { name: 'eiszeit-3c-resume', q: 'deck=eiszeit&cascades=3&level=1&slip=0.5&stock=8&seed=33&first=0', vp: [320, 568], strat: 'smart', expect: 'win', talisman: 'zurueck', resumeAfter: 6, shots: { start: 'game-eiszeit-3c-320', win: 'game-result-320', farblauf: 'game-farblauf-320' } },
  { name: 'urmeer-giveup', q: 'deck=urmeer&cascades=5&level=3&stock=10&seed=44&first=0', vp: [390, 844], strat: 'good', talisman: 'schweif', giveUpAfter: 10, shots: { start: 'game-urmeer-390' } },
  { name: 'klippen-coach', q: 'deck=klippen&level=1&slip=0.6&stock=6&seed=55&first=0&tutorial=1&farblauf=2', vp: [390, 844], strat: 'good', coach: true, shots: { coach: 'game-coach-390', coach2: 'game-coach-context-390' } },
  { name: 'nest-drag', q: 'deck=nest&level=1&slip=0.5&stock=7&seed=66&first=0&discards=3&hand=6', vp: [430, 932], strat: 'smart', expect: 'win', drag: true, shots: { win: 'game-result-430' } },
];

const fansShots = [
  { q: 'setup=fans', vp: [390, 844], out: 'game-mid-fans-390' },
  { q: 'setup=fans&deck=vulkan&cascades=5&discards=3', vp: [320, 568], out: 'game-mid-fans-vulkan-320' },
  { q: 'setup=fans&deck=urmeer&cascades=5', vp: [430, 932], out: 'game-mid-fans-urmeer-430' },
  { q: 'setup=fans&deck=museum', vp: [390, 844], out: 'game-mid-fans-museum-390' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(browser, vp) {
  const ctx = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  return { ctx, page, errors };
}

const st = (page) => page.evaluate(() => (window.__kaskade ? window.__kaskade.state() : null));
const onResult = (page) => page.evaluate(() => !!document.querySelector('.screen-result:not(.leave)'));

// Prüft DOM gegen Engine. Liefert Liste von Abweichungen.
function domCheck(page) {
  return page.evaluate(() => {
    const K = window.__kaskade;
    const g = K.g;
    const bad = [];
    const me = g.players[0], op = g.players[1];
    const hand = [...document.querySelectorAll('.gt-hand .hc > .card')].map((e) => +e.dataset.card);
    if (hand.join() !== me.hand.join()) bad.push(`Hand DOM ${hand} != ${me.hand}`);
    const sc = document.querySelector('.stock .cnt');
    if (me.stock.length && (!sc || +sc.textContent !== me.stock.length)) bad.push(`Schatz ${sc && sc.textContent} != ${me.stock.length}`);
    const stTop = document.querySelector('.stock .card.top');
    if (me.stock.length && (!stTop || +stTop.dataset.card !== me.stock[me.stock.length - 1])) bad.push('Schatz-Karte falsch');
    const oc = document.querySelector('.opp-stock .cnt');
    if (op.stock.length && (!oc || +oc.textContent !== op.stock.length)) bad.push(`Gegner-Schatz ${oc && oc.textContent} != ${op.stock.length}`);
    g.cascades.forEach((c, i) => {
      const el = document.querySelector(`.casc[data-tgt="casc:${i}"] .card.ctop`);
      if (!c.length) {
        if (el || !document.querySelector(`.casc[data-tgt="casc:${i}"] .empty-slot`)) bad.push(`Kaskade ${i} sollte leer sein`);
      } else if (!el || +el.dataset.card !== c[c.length - 1]) bad.push(`Kaskade ${i} oben ${el && el.dataset.card} != ${c[c.length - 1]}`);
      const need = document.querySelector(`.casc[data-tgt="casc:${i}"] .need b`);
      if (!need || +need.textContent !== c.length + 1) bad.push(`Kaskade ${i} Zielzahl falsch`);
    });
    me.discards.forEach((d, i) => {
      const cs = [...document.querySelectorAll(`.pile[data-tgt="disc:${i}"] > .card`)].map((e) => +e.dataset.card);
      const pm = document.querySelector(`.pile[data-tgt="disc:${i}"] .pmore`);
      const hid = pm ? +pm.textContent.replace('+', '') : 0;
      if (cs.join() !== d.slice(hid).join()) bad.push(`Ablage ${i}: ${cs} (+${hid}) != ${d}`);
    });
    op.discards.forEach((d, i) => {
      const f = document.querySelector(`.ofan[data-o="disc:${i}"]`);
      const cs = [...f.querySelectorAll('.mini:not(.empty)')].map((e) => +e.dataset.card);
      const more = f.querySelector('.more');
      const hidden = more ? +more.textContent.replace('+', '') : 0;
      if (cs.length + hidden !== d.length || cs.join() !== d.slice(hidden).join()) bad.push(`Gegner-Ablage ${i}: ${cs} (+${hidden}) != ${d}`);
    });
    const dn = document.querySelector('.drawpile span');
    if (!dn || +dn.textContent !== g.draw.length) bad.push(`Nachziehstapel ${dn && dn.textContent} != ${g.draw.length}`);
    // nichts außerhalb des Bildschirms (Handkarten, Kaskaden, Ablagen)
    const W = innerWidth, H = innerHeight;
    for (const e of document.querySelectorAll('.hc > .card, .casc .slot, .pile > .card, .stock, .gt-top .iconbtn, .gt-opp')) {
      const r = e.getBoundingClientRect();
      if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) {
        bad.push(`Außerhalb: ${e.className} ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`);
        break;
      }
    }
    if (document.scrollingElement.scrollHeight > H + 1 || document.scrollingElement.scrollWidth > W + 1) bad.push('Seite scrollt');
    return bad;
  });
}

// Strategien wählen einen erlaubten Zug.
function choose(g, lm, strat) {
  const me = g.players[0];
  const V = (c) => c & 15;
  const plays = lm.filter((m) => m.t === 'play');
  if (strat === 'bad') {
    const d = lm.filter((m) => m.t === 'discard');
    return d[0] || lm[0];
  }
  const stk = plays.filter((m) => m.from === 'stock');
  if (stk.length) return stk[0];
  const stockTop = me.stock.length ? me.stock[me.stock.length - 1] : -1;
  // Komet nur, wenn er den Schatz direkt spielbar macht
  for (const m of plays) {
    const card = m.from === 'hand' ? me.hand[m.i] : me.discards[m.i][me.discards[m.i].length - 1];
    if (card === 0) {
      if (stockTop > 0 && g.cascades[m.to].length + 2 === V(stockTop)) return m;
      continue;
    }
    if (m.from === 'hand') return m;
  }
  for (const m of plays) {
    const card = m.from === 'disc' ? me.discards[m.i][me.discards[m.i].length - 1] : -1;
    if (m.from === 'disc' && card !== 0) return m;
  }
  const disc = lm.filter((m) => m.t === 'discard');
  if (!disc.length) return lm[0];
  // höchste Nicht-Komet-Karte auf passende Ablage
  let best = disc[0], bs = -1e9;
  for (const m of disc) {
    const c = me.hand[m.i];
    const pile = me.discards[m.to];
    const t = pile.length ? V(pile[pile.length - 1]) : 99;
    let s = c === 0 ? -100 : V(c);
    if (!pile.length) s += 3;
    else if (t >= V(c)) s += 5 - (t - V(c)) * 0.5;
    else s -= 8;
    if (s > bs) {
      bs = s;
      best = m;
    }
  }
  return best;
}

async function center(page, sel) {
  const r = await page.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + Math.min(b.height / 2, 40) };
  }, sel);
  if (!r) throw new Error('Element fehlt: ' + sel);
  return r;
}
async function tapSel(page, sel) {
  const c = await center(page, sel);
  await page.touchscreen.tap(c.x, c.y);
}
async function dragSel(page, from, to) {
  const a = await center(page, from), b = await center(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) {
    await page.mouse.move(a.x + ((b.x - a.x) * k) / 8, a.y + ((b.y - a.y) * k) / 8 + 20);
    await sleep(12);
  }
  await page.mouse.move(b.x, b.y + 20);
  await sleep(30);
  await page.mouse.up();
}
const srcSel = (m) => (m.from === 'hand' || m.t === 'discard' ? `.hc[data-src="hand:${m.i}"]` : m.from === 'stock' ? '.stock' : `.pile[data-src="disc:${m.i}"] .card.ptop`);
const tgtSel = (m) => (m.t === 'play' ? `.casc[data-tgt="casc:${m.to}"] .slot` : `.pile[data-tgt="disc:${m.to}"]`);

async function waitIdle(page, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await onResult(page)) return 'result';
    const s = await st(page);
    if (s && s.ended) {
      await sleep(50);
      continue;
    }
    if (s && s.idle) return 'idle';
    if (s && s.coach === 'block') return 'coach';
    if (await page.evaluate(() => !!globalThis.__kaskadeHeld)) return 'held';
    await sleep(40);
  }
  throw new Error('Zeitüberschreitung beim Warten');
}

async function shot(page, name) {
  await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
  await page.screenshot({ path: SHOTS + name + '.png' });
  await page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  console.log('   📸', name);
}

async function runScenario(browser, sc) {
  const { ctx, page, errors } = await newPage(browser, sc.vp);
  const q = sc.q + `&fresh=1&speed=${sc.speed || 3}` + (sc.talisman ? `&talisman=${sc.talisman}` : '');
  const holds = [];
  if (sc.shots.opp) holds.push('think');
  if (sc.shots.farblauf) holds.push('farblauf');
  if (sc.shots.complete) holds.push('complete');
  await page.addInitScript((h) => (globalThis.__kaskadeHold = h), holds);
  await page.goto(BASE + q);
  await page.waitForFunction(() => window.__kaskade);
  const R = { name: sc.name, moves: 0, checks: 0, mismatches: [], talisman: null, result: null, resumed: false, drags: 0, dbl: 0, taps: 0 };
  const taken = new Set();
  let talDone = false;
  await sleep(700);
  let guard = 0;
  while (guard++ < 1500) {
    const w = await waitIdle(page);
    if (w === 'result') break;
    if (w === 'held') {
      const h = await page.evaluate(() => globalThis.__kaskadeHeld);
      const key = h === 'think' ? 'opp' : h;
      if (sc.shots[key] && !taken.has(key)) {
        taken.add(key);
        await sleep(h === 'think' ? 250 : 120);
        await shot(page, sc.shots[key]);
      }
      await page.evaluate(() => {
        const r = globalThis.__kaskadeRelease;
        globalThis.__kaskadeHold = globalThis.__kaskadeHold.filter((x) => x !== globalThis.__kaskadeHeld);
        r && r();
      });
      continue;
    }
    if (w === 'coach') {
      if (sc.shots.coach && !taken.has('coach')) {
        taken.add('coach');
        await sleep(350);
        await shot(page, sc.shots.coach);
      }
      await tapSel(page, '.coach .c-next');
      await sleep(250);
      continue;
    }
    // weiche Lern-Hinweise
    const soft = await page.evaluate(() => !!document.querySelector('.coach.soft:not(.out)'));
    if (soft) {
      if (sc.shots.coach2 && !taken.has('coach2')) {
        taken.add('coach2');
        await sleep(350);
        await shot(page, sc.shots.coach2);
      }
      await tapSel(page, '.coach .c-next');
      await sleep(200);
    }
    if (sc.shots.start && !taken.has('start')) {
      taken.add('start');
      await sleep(200);
      await shot(page, sc.shots.start);
    }
    // DOM-Prüfung (erst wenn endliche Animationen fertig sind)
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
    const bad = await domCheck(page);
    R.checks++;
    if (bad.length) R.mismatches.push({ move: R.moves, bad });

    // Neu laden mitten in der Partie
    if (sc.resumeAfter && !R.resumed && R.moves >= sc.resumeAfter) {
      const before = await page.evaluate(() => JSON.stringify(window.__kaskade.g));
      await page.goto(BASE + 'resume=1&speed=' + (sc.speed || 3));
      await page.waitForFunction(() => window.__kaskade);
      await sleep(600);
      const after = await page.evaluate(() => JSON.stringify(window.__kaskade.g));
      R.resumed = before === after ? 'gleich' : 'ABWEICHUNG';
      continue;
    }
    // Aufgeben
    if (sc.giveUpAfter && R.moves >= sc.giveUpAfter) {
      await tapSel(page, '.gt-menu');
      await sleep(300);
      await page.click('.modal .btn.coral');
      await sleep(250);
      await page.click('.modal .btn.coral');
      R.gaveUp = true;
      await page.waitForSelector('.screen-result', { timeout: 10000 });
      break;
    }

    if (sc.hint && !R.hint && R.moves >= 2) {
      await tapSel(page, '.gt-hint');
      await page.waitForSelector('.hinted', { timeout: 4000 }).then(() => (R.hint = 'Tipp markiert')).catch(() => (R.hint = 'KEIN TIPP'));
      await sleep(250);
      await shot(page, 'game-hint-' + sc.vp[0]);
      if (R.hint !== 'Tipp markiert') R.mismatches.push({ move: R.moves, bad: ['Tipp fehlt'] });
    }
    const { g, lm } = await page.evaluate(() => ({ g: window.__kaskade.g, lm: window.__kaskade.legal() }));
    // Talisman einmal einsetzen
    if (sc.talisman && !talDone) {
      const me = g.players[0];
      const t = sc.talisman;
      if (t === 'blick' && R.moves >= 1) {
        await tapSel(page, '.gt-tal');
        await page.waitForSelector('.peek', { timeout: 3000 });
        const n = await page.evaluate(() => document.querySelectorAll('.peek .card').length);
        await sleep(300);
        await shot(page, 'game-talisman-blick-' + sc.vp[0]);
        await tapSel(page, '.peek');
        R.talisman = `blick: ${n} Karten gezeigt`;
        talDone = true;
        continue;
      }
      if (t === 'wind' && R.moves >= 1) {
        await tapSel(page, '.gt-tal');
        await page.waitForSelector('.gt-prompt.show');
        await sleep(200);
        await shot(page, 'game-talisman-wind-' + sc.vp[0]);
        await page.tap('.gt-prompt .btn.primary');
        await waitIdle(page);
        const n = await page.evaluate(() => window.__kaskade.g.players[0].hand.length);
        R.talisman = `wind: Hand ${n} (soll ${g.cfg.hand})`;
        if (n !== g.cfg.hand) R.mismatches.push({ move: R.moves, bad: ['Wind: falsche Handgröße'] });
        talDone = true;
        continue;
      }
      if (t === 'schweif' && R.moves >= 2) {
        const i = me.hand.findIndex((c) => c !== 0);
        if (i >= 0) {
          await tapSel(page, '.gt-tal');
          await page.waitForSelector('.gt-prompt.show');
          await tapSel(page, `.hc[data-src="hand:${i}"]`);
          await waitIdle(page);
          const c = await page.evaluate((k) => window.__kaskade.g.players[0].hand[k], i);
          R.talisman = `schweif: Karte ${i} ist jetzt ${c === 0 ? 'Komet' : c}`;
          if (c !== 0) R.mismatches.push({ move: R.moves, bad: ['Schweif fehlgeschlagen'] });
          await shot(page, 'game-talisman-schweif-' + sc.vp[0]);
          talDone = true;
          continue;
        }
      }
      if (t === 'umschichten') {
        const from = me.discards.findIndex((d) => d.length);
        if (from >= 0 && R.moves >= 4) {
          const to = (from + 1) % me.discards.length;
          const a0 = me.discards[from].length, b0 = me.discards[to].length;
          await tapSel(page, '.gt-tal');
          await page.waitForSelector('.gt-prompt.show');
          await tapSel(page, `.pile[data-tgt="disc:${from}"]`);
          await sleep(150);
          await shot(page, 'game-talisman-umschichten-' + sc.vp[0]);
          await tapSel(page, `.pile[data-tgt="disc:${to}"]`);
          await waitIdle(page);
          const r = await page.evaluate(([f, t2]) => [window.__kaskade.g.players[0].discards[f].length, window.__kaskade.g.players[0].discards[t2].length], [from, to]);
          R.talisman = `umschichten: ${a0}/${b0} -> ${r[0]}/${r[1]}`;
          if (r[0] !== a0 - 1 || r[1] !== b0 + 1) R.mismatches.push({ move: R.moves, bad: ['Umschichten falsch'] });
          talDone = true;
          continue;
        }
      }
    }

    let m = sc.strat === 'smart' ? await page.evaluate(async () => (await import('/js/ai.js')).hint(window.__kaskade.g)) : choose(g, lm, sc.strat);
    if (!m || !lm.some((x) => x.t === m.t && x.from === m.from && x.i === m.i && x.to === m.to)) m = choose(g, lm, 'good');
    const before = JSON.stringify(g);
    // Methode wählen: Ziehen, Doppeltipp oder Tipp-Tipp
    const n = R.moves;
    if (m.t === 'pass') {
      await tapSel(page, '.pass-btn');
    } else if ((sc.drag && n % 2 === 0) || n % 5 === 3) {
      await dragSel(page, srcSel(m), tgtSel(m));
      R.drags++;
    } else {
      const auto = m.t === 'play' ? await page.evaluate((mm) => {
        const g2 = window.__kaskade.g;
        const ms = window.__kaskade.legal().filter((x) => x.t === 'play' && x.from === mm.from && x.i === mm.i);
        const lens = new Set(ms.map((x) => g2.cascades[x.to].length));
        return ms.length === 1 || lens.size === 1 ? ms.length : 0;
      }, m) : 0;
      if (auto === 1 && n % 3 === 1) {
        await tapSel(page, srcSel(m));
        await sleep(60);
        await tapSel(page, srcSel(m));
        R.dbl++;
      } else {
        await tapSel(page, srcSel(m));
        await sleep(60);
        await tapSel(page, tgtSel(m));
        R.taps++;
      }
    }
    R.moves++;
    await sleep(40);
    // Zug muss angekommen sein
    const t0 = Date.now();
    while (Date.now() - t0 < 4000) {
      const now = await page.evaluate(() => (window.__kaskade ? JSON.stringify(window.__kaskade.g) : 'gone'));
      if (now !== before) break;
      await sleep(40);
    }
    const still = await page.evaluate(() => (window.__kaskade ? JSON.stringify(window.__kaskade.g) : 'gone'));
    if (still === before) R.mismatches.push({ move: R.moves, bad: ['Zug kam nicht an: ' + JSON.stringify(m)] });

    // Zurück-Talisman direkt nach einem gespielten (nicht zugbeendenden) Zug
    if (sc.talisman === 'zurueck' && !talDone && m.t === 'play') {
      const w2 = await waitIdle(page);
      if (w2 === 'idle') {
        const s2 = await st(page);
        if (s2.turn === 0) {
          await tapSel(page, '.gt-tal');
          await sleep(400);
          await waitIdle(page);
          const after = await page.evaluate(() => JSON.stringify(window.__kaskade.g));
          R.talisman = 'zurueck: ' + (after === before ? 'Stand exakt wiederhergestellt' : 'ABWEICHUNG');
          if (after !== before) R.mismatches.push({ move: R.moves, bad: ['Zurück stellte nicht wieder her'] });
          talDone = true;
        }
      }
    }
  }
  // Ergebnis
  await page.waitForSelector('.screen-result', { timeout: 15000 });
  const res = await page.evaluate(() => window.__kaskadeResult && window.__kaskadeResult.res);
  R.result = res ? (res.won ? 'Sieg' : 'Niederlage') + `, ${res.shellsTotal} Muscheln, ${res.xp} EP, Sterne ${res.starMask}` : 'kein Ergebnis';
  const key = res && res.won ? 'win' : 'lose';
  if (sc.shots[key]) {
    await sleep(2600);
    await shot(page, sc.shots[key] + '-anim');
    await page.touchscreen.tap(20, 300);
    await sleep(700);
    await shot(page, sc.shots[key]);
  }
  if (sc.expect && res && (sc.expect === 'win') !== res.won) R.mismatches.push({ move: R.moves, bad: [`Erwartet ${sc.expect}, bekam ${res.won ? 'win' : 'loss'}`] });
  await page.waitForSelector('.rs-btns.show', { timeout: 8000 });
  await page.tap('.rs-next');
  await sleep(500);
  R.after = await page.evaluate(() => (document.querySelector('.screen:not(.leave) .dev-stub h1') || {}).textContent || '?');
  R.errors = errors;
  await ctx.close();
  return R;
}

async function fans(browser) {
  for (const f of fansShots) {
    const { ctx, page, errors } = await newPage(browser, f.vp);
    await page.goto(BASE + f.q + '&fresh=1');
    await page.waitForFunction(() => window.__kaskade);
    await sleep(2200);
    const bad = await domCheck(page);
    // eine Karte anwählen, damit Ziele sichtbar werden
    const lm = await page.evaluate(() => window.__kaskade.legal());
    const m = lm.find((x) => x.t === 'play' && x.from === 'hand') || lm[0];
    await tapSel(page, srcSel(m));
    await sleep(350);
    await shot(page, f.out);
    console.log(' ', f.out, bad.length ? 'ABWEICHUNG ' + bad.join('; ') : 'DOM ok', errors.length ? 'FEHLER ' + errors.join(' | ') : '');
    await ctx.close();
  }
}

const browser = await chromium.launch();
const out = [];
try {
  if (!only || only === 'fans') await fans(browser);
  for (const sc of SCEN) {
    if (only && only !== sc.name && only !== 'all') continue;
    const t0 = Date.now();
    console.log('▶', sc.name);
    try {
      const r = await runScenario(browser, sc);
      r.secs = ((Date.now() - t0) / 1000).toFixed(1);
      out.push(r);
      console.log(`  Züge ${r.moves} (Tipp ${r.taps}, Doppel ${r.dbl}, Ziehen ${r.drags}), Prüfungen ${r.checks}, Abweichungen ${r.mismatches.length}, Fehler ${r.errors.length}, ${r.result}, danach: ${r.after}${r.resumed ? ', Fortsetzen: ' + r.resumed : ''}${r.talisman ? ', ' + r.talisman : ''}${r.gaveUp ? ', aufgegeben' : ''}${r.hint ? ', ' + r.hint : ''} [${r.secs}s]`);
      for (const mm of r.mismatches.slice(0, 5)) console.log('   ✗', mm.move, mm.bad.join(' | '));
      for (const e of r.errors.slice(0, 5)) console.log('   ✗', e);
    } catch (e) {
      console.log('  ✗ Abbruch:', e.message);
      out.push({ name: sc.name, crashed: e.message });
    }
  }
} finally {
  await browser.close();
}
const fail = out.filter((r) => r.crashed || (r.mismatches && r.mismatches.length) || (r.errors && r.errors.length));
console.log(`\n${out.length - fail.length}/${out.length} Szenarien ohne Befund.`);
process.exit(fail.length ? 1 : 0);
