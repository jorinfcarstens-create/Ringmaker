// Erzeugt die App-Symbole aus dem Logo. Aufruf: node tools/icons.mjs (Server auf 8103)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const b = await chromium.launch();
for (const [name, size] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.goto('http://localhost:8103/tools/dev-game.html?noop=1').catch(() => {});
  await p.setContent(`<link rel="stylesheet" href="http://localhost:8103/css/base.css"><body style="margin:0;overflow:hidden"><div id="l" style="width:100vw"></div><script type="module">import {logoSVG} from 'http://localhost:8103/js/art.js';document.getElementById('l').innerHTML=logoSVG();await document.fonts.load('600 40px Fredoka');document.body.dataset.ok=1</script></body>`);
  await p.waitForSelector('body[data-ok]');
  await p.screenshot({ path: `icons/${name}.png` });
  await p.close();
}
await b.close();
