// Ende-zu-Ende: frischer Spielstand, über die echte Oberfläche mehrere Reise-Partien spielen.
// Aufruf: (python3 -m http.server 8103 &) ; node tools/e2e.mjs [partien]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const N = +(process.argv[2] || 3);
const [VW, VH] = (process.argv[3] || '393x852').split('x').map(Number);
const URL = 'http://localhost:8103/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
page.on('pageerror', (e) => errors.push('EXC ' + e.message));
await page.goto(URL);
await page.evaluate(() => { localStorage.clear(); });
await page.reload();
await sleep(600);
const shot = (n) => page.screenshot({ path: 'tools/shots/e2e-' + VW + '-' + n + '.png' });
const tapSel = async (sel) => {
  const b = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 40) }; }, sel);
  if (!b) throw new Error('fehlt: ' + sel);
  await page.touchscreen.tap(b.x, b.y);
};
const tapText = async (txt) => {
  const b = await page.evaluate((t) => { const e = [...document.querySelectorAll('button')].filter((x) => x.offsetParent && x.textContent.includes(t)).pop(); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, txt);
  if (!b) throw new Error('Knopf fehlt: ' + txt);
  await page.touchscreen.tap(b.x, b.y);
};
await shot('01-home');
let wins = 0;
for (let n = 1; n <= N; n++) {
  await page.evaluate(async () => { const P = await import('./js/progress.js'); P.S.settings.speed = 2; P.save(); });
  await tapSel('.screen-home .cta');
  await sleep(700);
  if (n === 1) await shot('02-prematch');
  await tapText('Los geht');
  await sleep(1500);
  if (n === 1) { await shot('03-coach'); }
  await page.evaluate(() => window.__kaskade.skipCoach());
  let moves = 0;
  while (true) {
    const s = await page.evaluate(() => (document.querySelector('.screen-result:not(.leave)') ? 'result' : window.__kaskade ? window.__kaskade.state() : null));
    if (s === 'result') break;
    if (!s || !s.idle) { await sleep(60); continue; }
    if (s.coach) await page.evaluate(() => window.__kaskade.skipCoach());
    const m = await page.evaluate(async () => { const ai = await import('./js/ai.js'); return ai.chooseMoves(window.__kaskade.g, { level: 3, r: { rng: (Math.random() * 1e9) | 0 } })[0]; });
    if (m.t === 'pass') { await tapText('Zug beenden'); }
    else {
      const src = m.from === 'hand' || m.t === 'discard' ? `.hc[data-src="hand:${m.i}"]` : m.from === 'stock' ? '.stock' : `.pile[data-src="disc:${m.i}"] .card.ptop`;
      const tgt = m.t === 'play' ? `.casc[data-tgt="casc:${m.to}"] .slot` : `.pile[data-tgt="disc:${m.to}"]`;
      await tapSel(src); await sleep(50); await tapSel(tgt);
    }
    moves++;
    if (n === 1 && moves === 14) await shot('04-game');
    await sleep(120);
  }
  await sleep(5200);
  const won = await page.evaluate(() => window.__kaskadeResult.res.won);
  wins += won ? 1 : 0;
  if (n <= 2) await shot('05-result-' + n);
  await tapText('Weiter');
  await sleep(900);
  if (n === 1) await shot('06-map');
  await tapSel('.tabbar button, [class*=tab] button');
  await sleep(600);
  console.log('Partie', n, won ? 'gewonnen' : 'verloren', 'Züge', moves);
}
await shot('07-home-after');
const st = await page.evaluate(async () => { const P = await import('./js/progress.js'); return { stars: P.totalStars(), shells: P.S.shells, level: P.S.level, album: P.albumCount(), games: P.S.stats.games }; });
console.log('Stand', JSON.stringify(st), 'Siege', wins, 'Fehler', errors.length, errors.slice(0, 5));
await browser.close();
process.exit(errors.length ? 1 : 0);
