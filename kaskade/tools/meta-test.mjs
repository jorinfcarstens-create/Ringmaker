// Rundgang durch alle Menü-Bildschirme mit drei Spielständen. Erzeugt Screenshots in tools/shots/meta-*.png.
// Vorher: node tools/make-saves.mjs  und  python3 -m http.server 8102 (im Ordner kaskade)
// Aufruf: node tools/meta-test.mjs [--real]   (--real nutzt index.html statt der Testbühne)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = 'http://localhost:8102/';
const REAL = process.argv.includes('--real');
const URL0 = BASE + (REAL ? 'index.html' : 'tools/dev-screens.html');
const SHOTS = new URL('./shots/', import.meta.url).pathname;
const saves = ['fresh', 'mid', 'late'].map((n) => [n, readFileSync(new URL('./saves/' + n + '.json', import.meta.url), 'utf8')]);
const problems = [];
let shots = 0;

async function newPage(browser, save, vp = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, acceptDownloads: true });
  await ctx.addInitScript((s) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('kaskade.save.v1', s);
      sessionStorage.setItem('seeded', '1');
    }
  }, save);
  const page = await ctx.newPage();
  const tag = () => `[${vp.width}x${vp.height}]`;
  page.on('console', (m) => m.type() === 'error' && problems.push(tag() + ' console: ' + m.text()));
  page.on('pageerror', (e) => problems.push(tag() + ' pageerror: ' + e.message));
  await page.goto(URL0);
  await page.waitForTimeout(500);
  if (REAL)
    await page.evaluate(async () => {
      window.go = (await import('/js/ui.js')).go;
      window.P = await import('/js/progress.js');
    });
  return { ctx, page };
}
const cur = (page) => page.evaluate(() => document.querySelector('.screen:not(.leave)')?.className.match(/screen-(\S+)/)?.[1]);
async function expectScreen(page, id, why) {
  await page.waitForTimeout(380);
  const c = await cur(page);
  if (c !== id) problems.push(`${why}: erwartet ${id}, war ${c}`);
}
async function shot(page, name, wait = 450) {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: SHOTS + (REAL ? 'real-' : 'meta-') + name + '.png' });
  shots++;
}
const live = (sel) => `.screen:not(.leave) ${sel}`;
async function click(page, sel, why = sel) {
  const el = await page.$(sel);
  if (!el) {
    problems.push('fehlt: ' + why);
    return false;
  }
  await el.scrollIntoViewIfNeeded();
  await el.click();
  return true;
}
async function scrollTo(page, y) {
  await page.evaluate((y) => {
    const s = document.querySelector('.screen:not(.leave) .scroll');
    if (s) s.scrollTop = y === 'end' ? s.scrollHeight : y;
  }, y);
}
async function closeModal(page) {
  const b = await page.$('#overlay .modal .actions .btn:last-child');
  if (b) await b.click();
  await page.waitForTimeout(150);
}
async function goTo(page, id, params = {}) {
  await page.evaluate(([id, p]) => window.go(id, p), [id, params]);
  await page.waitForTimeout(380);
}

async function walk(browser, name, save) {
  const { ctx, page } = await newPage(browser, save);
  const tab = (id) => click(page, `.tabbar .tab[data-tab="${id}"]`, 'tab ' + id);

  // Start
  await expectScreen(page, 'home', name + ' start');
  await shot(page, `${name}-home`, 1100);
  await scrollTo(page, 'end');
  await shot(page, `${name}-home-bottom`);
  await scrollTo(page, 0);

  // Großer Knopf
  await click(page, live('.cta'), 'cta');
  await page.waitForTimeout(400);
  const afterCta = await cur(page);
  if (!['prematch', 'map', 'game'].includes(afterCta)) problems.push(name + ' cta -> ' + afterCta);
  if (afterCta === 'prematch') {
    await shot(page, `${name}-prematch`, 700);
    await scrollTo(page, 'end');
    await shot(page, `${name}-prematch-bottom`);
    const tals = await page.$$(live('.tal[data-id]'));
    if (tals.length > 1) await tals[tals.length - 1].click();
    await click(page, live('.go-btn'), 'los');
    await expectScreen(page, 'game', name + ' los');
    if (!REAL) {
      const m = await page.evaluate(() => window.__lastGame && window.__lastGame.match);
      if (!m || !m.opp || !m.rules) problems.push(name + ': game ohne match');
      else if (tals.length > 1) {
        const want = await page.evaluate(() => window.P.S.talisman);
        if (m.talisman !== want) problems.push(name + ': talisman nicht übernommen');
      }
    }
    await goTo(page, 'home');
  }

  // Tagesaufgabe, Turm, freies Spiel
  await click(page, live('.way.daily'), 'daily');
  await expectScreen(page, 'prematch', name + ' daily');
  await shot(page, `${name}-prematch-daily`, 600);
  await click(page, live('header.top [data-back]'), 'back');
  await expectScreen(page, 'home', name + ' back from daily');
  await click(page, live('.way.tower'), 'tower');
  await page.waitForTimeout(400);
  if ((await cur(page)) === 'prematch') {
    await shot(page, `${name}-prematch-tower`, 600);
    await click(page, live('header.top [data-back]'), 'back');
    await expectScreen(page, 'home', name + ' back from tower');
  } else {
    await shot(page, `${name}-home-tower`, 200);
    await closeModal(page);
  }
  for (const l of [1, 4]) {
    await click(page, live('.way.free'), 'free');
    await page.waitForTimeout(350);
    if (l === 1) await shot(page, `${name}-free`, 100);
    await click(page, `#overlay .modal .btn.free-b:nth-of-type(${l})`, 'free ' + l);
    await expectScreen(page, 'prematch', name + ' free');
    await click(page, live('header.top [data-back]'), 'back');
    await expectScreen(page, 'home', name + ' back from free');
  }
  // Eigener Dino
  await click(page, live('.hero-dino'), 'avatar');
  await expectScreen(page, 'collection', name + ' avatar');
  await click(page, live('.sp[data-s="ptero"]'), 'species');
  await click(page, live('.sw[data-c="#4AA8F0"]'), 'color');
  const av = await page.evaluate(() => window.P.S.avatar);
  if (av.species !== 'ptero' || av.color !== '#4AA8F0') problems.push(name + ': Dino nicht geändert');
  await shot(page, `${name}-dino`, 500);

  // Reise
  await tab('map');
  await expectScreen(page, 'map', name + ' map');
  await shot(page, `${name}-map`, 600);
  await scrollTo(page, 0);
  await shot(page, `${name}-map-top`);
  await scrollTo(page, 'end');
  await shot(page, `${name}-map-end`);
  await scrollTo(page, 0);
  await click(page, live('.stop.open'), 'stop');
  await expectScreen(page, 'prematch', name + ' stop');
  await click(page, live('header.top [data-back]'), 'back');
  await expectScreen(page, 'map', name + ' back to map');
  const closed = await page.$(live('.stop.closed'));
  if (closed) {
    await closed.scrollIntoViewIfNeeded();
    await closed.click();
    await page.waitForTimeout(300);
    if ((await cur(page)) !== 'map') problems.push(name + ': gesperrter Stopp navigiert');
  }

  // Sammlung
  await tab('collection');
  await expectScreen(page, 'collection', name + ' collection');
  const seg = (id) => click(page, live(`.seg-b[data-id="${id}"]`), 'reiter ' + id);
  await seg('decks');
  await shot(page, `${name}-col-decks`, 500);
  const use = await page.$(live('.deck:not(.locked):not(.on)'));
  if (use) {
    const id = await use.getAttribute('data-id');
    await use.click();
    if ((await page.evaluate(() => window.P.S.deck)) !== id) problems.push(name + ': Deckwechsel');
  }
  // kaufen: Talismane, Rücken, Schmuck – jeweils das Erste, was noch fehlt
  for (const [tab2, sel] of [['talismans', '.li:has(.price)'], ['backs', '.item.locked:has(.price)'], ['dino', '.accs .item.locked']]) {
    await seg(tab2);
    await shot(page, `${name}-col-${tab2}`, 400);
    const it = await page.$(live(sel));
    if (!it) continue;
    const poor = await it.$('.price.poor');
    const before = await page.evaluate(() => window.P.S.shells);
    await it.scrollIntoViewIfNeeded();
    await it.click();
    await shot(page, `${name}-buy-${tab2}`, 450);
    await click(page, '#overlay .modal .btn.primary', 'kaufen');
    await page.waitForTimeout(250);
    const after = await page.evaluate(() => window.P.S.shells);
    if (poor ? after !== before : !(after < before)) problems.push(`${name}: Kauf ${tab2} ${before} -> ${after}`);
  }
  await seg('album');
  await shot(page, `${name}-col-album`, 600);
  const alb = await page.$(live('.alb.has'));
  if (alb) {
    await alb.click();
    await shot(page, `${name}-col-album-detail`, 500);
    await closeModal(page);
  }
  await scrollTo(page, 'end');
  await shot(page, `${name}-col-album-end`);

  // Erfolge
  await tab('achievements');
  await expectScreen(page, 'achievements', name + ' achievements');
  await click(page, live('.seg-b[data-id="ach"]'), 'ach');
  await shot(page, `${name}-ach`, 600);
  await click(page, live('.seg-b[data-id="stats"]'), 'stats');
  await shot(page, `${name}-stats`, 500);
  await scrollTo(page, 'end');
  await shot(page, `${name}-stats-end`);

  // Einstellungen
  await tab('home');
  await click(page, live('[data-settings]'), 'gear');
  await expectScreen(page, 'settings', name + ' settings');
  const tabHidden = await page.evaluate(() => document.querySelector('.tabbar').classList.contains('hidden'));
  if (!tabHidden) problems.push(name + ': Tab-Leiste sichtbar in Einstellungen');
  await shot(page, `${name}-settings`, 400);
  await click(page, live('[data-k="quick"]'), 'quick');
  if (!(await page.evaluate(() => window.P.S.settings.quick))) problems.push('quick not saved');
  await click(page, live('[data-k="music"]'), 'music');
  await click(page, live('.speed button[data-v="2"]'), 'speed');
  if ((await page.evaluate(() => window.P.S.settings.speed)) !== 2) problems.push('speed not saved');
  await click(page, live('[data-rules]'), 'rules');
  await shot(page, `${name}-rules-1`, 450);
  for (let i = 0; i < 4; i++) await click(page, '.tu-next-b', 'weiter');
  await shot(page, `${name}-rules-5`, 400);
  for (let i = 0; i < 5; i++) await click(page, ".tu-next-b", "weiter");
  if (await page.$('.tu')) problems.push('Regeln schließen nicht');
  await click(page, live('[data-reset]'), 'reset');
  await shot(page, `${name}-reset-1`, 400);
  await click(page, '#overlay .modal .actions .btn.danger', 'reset weiter');
  await page.waitForTimeout(300);
  await shot(page, `${name}-reset-2`, 300);
  await click(page, '#overlay .modal .actions .btn.primary', 'behalten');
  await page.waitForTimeout(200);
  if ((await page.evaluate(() => window.P.totalStars())) === 0 && name !== 'fresh') problems.push('reset trotz Abbruch');
  const dl = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
  await click(page, live('[data-export]'), 'export');
  const d = await dl;
  if (!d) problems.push(name + ': kein Download beim Sichern');
  await scrollTo(page, 'end');
  await shot(page, `${name}-settings-end`, 400);
  // Laden einer Datei
  const fs = await import('node:fs');
  const exp = await page.evaluate(() => window.P.exportSave());
  fs.writeFileSync('/tmp/kaskade-import.json', exp);
  const input = await page.$(live('input[type=file]'));
  await input.setInputFiles('/tmp/kaskade-import.json');
  await page.waitForTimeout(400);
  await shot(page, `${name}-import`, 200);
  await click(page, '#overlay .modal .actions .btn.primary', 'import ja');
  await expectScreen(page, 'home', name + ' after import');
  fs.writeFileSync('/tmp/kaskade-bad.json', '{"nope":1}');
  await goTo(page, 'settings');
  await (await page.$(live('input[type=file]'))).setInputFiles('/tmp/kaskade-bad.json');
  await page.waitForTimeout(400);
  if (!(await page.$('#overlay .modal'))) problems.push('kein Fehlerdialog bei falscher Datei');
  await closeModal(page);
  await ctx.close();
}

async function sizes(browser, name, save) {
  for (const vp of [
    { width: 320, height: 568 },
    { width: 430, height: 932 },
  ]) {
    const { ctx, page } = await newPage(browser, save, vp);
    const tag = `${name}-${vp.width}`;
    await shot(page, `${tag}-home`, 1000);
    await goTo(page, 'map');
    await shot(page, `${tag}-map`, 500);
    const next = await page.evaluate(() => window.P.nextOpponent()?.id || 'nuckel');
    await goTo(page, 'prematch', { kind: 'journey', id: next });
    await shot(page, `${tag}-prematch`, 600);
    await ctx.close();
  }
}

const browser = await chromium.launch();
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
for (const [name, save] of saves) {
  if (only && only !== name) continue;
  await walk(browser, name, save);
  if (name !== 'fresh' || !only) await sizes(browser, name, save);
}
await browser.close();
console.log(shots + ' Screenshots.');
if (problems.length) {
  console.log('PROBLEME:\n' + [...new Set(problems)].join('\n'));
  process.exitCode = 1;
} else console.log('Keine Fehler.');
