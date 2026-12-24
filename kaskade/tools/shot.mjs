// Schnelle Bildschirmfotos: node tools/shot.mjs "<query>" out.png [w] [h] [waitMs] [evalJS]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [q = '', out = '/tmp/kshots/a.png', w = '390', hh = '844', ms = '1500', js = ''] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: +w, height: +hh }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
// Notch und Home-Balken nachstellen: SAFE=59,34
if (process.env.SAFE) { const [top, bottom] = process.env.SAFE.split(',').map(Number); const c = await ctx.newCDPSession(p); await c.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom, left: 0, right: 0 } }); }
const errs = [];
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await p.goto('http://localhost:8101/tools/' + (process.env.PAGE || 'dev-game.html') + '?' + q);
await p.waitForTimeout(+ms);
if (js) { await p.evaluate(js); await p.waitForTimeout(600); }
await p.screenshot({ path: out });
console.log(errs.join('\n') || 'no errors');
await b.close();
