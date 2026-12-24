// Spielt in einer älteren Fassung eine Partie an und lädt den Stand in der jetzigen.
// Aufruf: node tools/upgrade-test.mjs <alte-adresse> <neue-adresse>
import { createRequire } from 'module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [alt = 'http://localhost:8110/', neu = 'http://localhost:8103/'] = process.argv.slice(2);
const b = await chromium.launch();
const open = async (url, save) => {
  const c = await b.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
  const p = await c.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text()));
  await c.addInitScript((s) => localStorage.getItem('kaskade.save.v1') || localStorage.setItem('kaskade.save.v1', s), save);
  await p.goto(url);
  await p.waitForTimeout(900);
  return p;
};
const read = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('kaskade.save.v1')));
let bad = 0;
for (const n of ['fresh', 'mid', 'late']) {
  const p = await open(alt, readFileSync(new URL(`./saves/${n}.json`, import.meta.url), 'utf8'));
  await p.evaluate(async () => {
    const { go } = await import('./js/ui.js');
    const P = await import('./js/progress.js');
    P.S.tutorialDone = true;
    go('game', { match: P.matchConfig('free', 2) });
  });
  for (let k = 0, t = 0; k < 6 && t < 400; t++) {
    k += await p.evaluate(async () => {
      const K = window.__kaskade;
      if (!K || !K.state().idle) return 0;
      const m = (await import('./js/ai.js')).chooseMoves(K.g, { level: 3, r: { rng: 5 } })[0];
      const el = (s) => document.querySelector(s);
      const src = m.from === 'stock' ? el('.stock') : m.from === 'disc' ? el(`.pile[data-src="disc:${m.i}"] .card.ptop`) : el(`.hc[data-src="hand:${m.i}"]`);
      const tgt = m.t === 'play' ? el(`.casc[data-tgt="casc:${m.to}"] .slot`) : el(`.pile[data-tgt="disc:${m.to}"]`);
      for (const e of [src, tgt]) {
        const r = e.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + Math.min(30, r.height / 2), pointerId: 1, isPrimary: true };
        e.dispatchEvent(new PointerEvent('pointerdown', o));
        e.dispatchEvent(new PointerEvent('pointerup', o));
        await new Promise((f) => setTimeout(f, 60));
      }
      return 1;
    });
    await p.waitForTimeout(120);
  }
  await p.waitForTimeout(1500);
  const old = await read(p);
  const q = await open(neu, JSON.stringify(old));
  await q.tap('.cta');
  await q.waitForTimeout(1200);
  const g = await q.evaluate(() => window.__kaskade && JSON.parse(JSON.stringify(window.__kaskade.g)));
  const now = await read(q);
  const same = ['stars', 'shells', 'xp', 'level', 'album', 'decks', 'avatar', 'stats', 'tower', 'daily'].filter((k) => JSON.stringify(old[k]) !== JSON.stringify(now[k]));
  const partie = !!old.current && JSON.stringify(old.current.g.players[0]) === JSON.stringify(g?.players[0]);
  await q.screenshot({ path: `tools/shots/upgrade-${n}.png` });
  console.log(n, 'Partie übernommen:', partie, 'gespielt', old.current?.g.players[0].stats.plays, 'Fortschritt abweichend:', same.join() || 'nichts', 'Fehler:', q.errs.join(' | ') || 'keine');
  if (!partie || same.length || q.errs.length) bad++;
}
await b.close();
process.exit(bad ? 1 : 0);
