// Bedienprobe im Browser: node test/ui.test.mjs [Breite Höhe]   (braucht Playwright, startet selbst einen Webserver)
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [width, height] = [Number(process.argv[2]) || 390, Number(process.argv[3]) || 844];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
const root = new URL('..', import.meta.url).pathname;
const server = createServer(async (q, r) => {
  const path = q.url.split('?')[0];
  try { const d = await readFile(root + (path === '/' ? 'index.html' : path.slice(1))); r.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/html' }).end(d); } catch { r.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, ok));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let fails = 0;
const ok = (cond, label, info = '') => { if (!cond) fails++; console.log((cond ? 'ok     ' : 'FEHLER ') + label, cond ? '' : info); };
async function open(seed) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => ok(false, 'Skriptfehler', e.message));
  if (seed) await page.addInitScript((s) => { if (!localStorage.getItem('ringmaker.v1')) localStorage.setItem('ringmaker.v1', s); }, JSON.stringify(seed));
  await page.goto(url); await page.waitForFunction(() => window.ringmaker);
  return page;
}
const wait = (page, ms = 550) => page.waitForTimeout(ms);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ringmaker.v1')).rings);

{ // Daten der alten Fassung
  const page = await open({ rings: [{ id: 'a', name: 'Alt', params: { form: 'slab', faceAcross: 14, slabH: 1.8 }, created: 1, updated: 1 }, { id: 'b', name: 'Quer', params: { stones: 'solo', stoneShape: 'oval', stoneL: 8, stoneW: 6, stoneTurn: true }, created: 1, updated: 1 }], stack: ['a', { id: 'b', flip: true }], stackMode: 'stack', draftId: 'a', draft: { name: 'Alt', dirty: true, params: { width: 9 } } });
  const r = await saved(page);
  ok(r.length === 3 && r.some((x) => x.name === 'Alt (Entwurf)' && x.params.width === 9), 'offener Entwurf wird übernommen', JSON.stringify(r.map((x) => x.name)));
  await page.locator('.card', { hasText: 'Quer' }).tap(); await wait(page);
  ok(await page.evaluate(() => ringmaker.cur.params.stoneAngle === 90), 'quer liegender Stein bleibt quer');
  await page.locator('#btn-back').tap(); await page.locator('.card', { hasText: /^Alt/ }).last().tap(); await wait(page);
  ok(await page.evaluate(() => ringmaker.cur.params.slabSides === 'straight'), 'alte Tafel bekommt gerade Seiten');
  await page.locator('#btn-back').tap(); await page.locator('#tabbar button').nth(1).tap(); await wait(page);
  ok(await page.locator('.stack-item').count() === 2, 'alter Stapel bleibt erhalten');
  await page.context().close();
}
{ // Anlegen, automatisch speichern, rückgängig, löschen
  const page = await open();
  await page.locator('.card:visible', { hasText: 'Schlichter Reif' }).first().tap(); await wait(page);
  await page.locator('#btn-back').tap(); await wait(page);
  ok((await saved(page)).length === 0, 'nur angeschaute Vorlage bleibt nicht liegen');
  await page.locator('.card:visible', { hasText: 'Schlichter Reif' }).first().tap(); await wait(page);
  await page.getByRole('button', { name: 'Breite erhöhen' }).tap(); await wait(page, 900);
  ok(Math.abs((await saved(page))[0].params.width - 4.1) < 1e-6, 'Änderung ist ohne Zutun gespeichert');
  await page.locator('#btn-undo').tap(); await wait(page, 900);
  ok((await saved(page))[0].params.width === 4, 'Rückgängig');
  await page.locator('#btn-redo').tap(); await wait(page, 900);
  ok(Math.abs((await saved(page))[0].params.width - 4.1) < 1e-6, 'Wiederholen');
  await page.locator('#ring-name').tap(); await page.fill('#f-name', 'Für Sonntage'); await page.getByText('Übernehmen').tap(); await wait(page);
  ok((await saved(page))[0].name === 'Für Sonntage', 'Umbenennen');
  await page.reload(); await page.waitForFunction(() => window.ringmaker); await wait(page);
  ok(await page.locator('#ring-name').textContent() === 'Für Sonntage', 'Neuladen führt zum selben Ring zurück');
  await page.locator('#btn-more').tap(); await page.getByText('Als Kopie weiterbauen').tap(); await wait(page);
  await page.locator('#btn-back').tap(); await wait(page);
  ok((await saved(page)).length === 2, 'Kopie bleibt auch ohne Änderung erhalten');
  await page.locator('.dots').first().tap(); await page.locator('.row.danger').tap(); await wait(page);
  ok((await saved(page)).length === 1, 'Löschen');
  await page.locator('#toast button').tap(); await wait(page);
  ok((await saved(page)).length === 2, 'Löschen zurücknehmen');
  await page.context().close();
}
{ // jede Seite des Editors auf jeder Grundform: kein Fehler, nichts breiter als der Bildschirm, Ziele groß genug
  const page = await open();
  await page.locator('#btn-rings-more').tap(); await page.locator('.row', { hasText: 'Abbrechen' }).tap();
  const bad = [];
  for (const params of [{}, { form: 'taper', stones: 'row', setting: 'cone', trim: 'rope', pierce: 'scrolls' }, { form: 'slab', stones: 'solo', bevel: 'roof', platePat: 'frame', textTable: 'V' }, { form: 'signet', trim: 'wire', inlay: 'center' }, { closure: 'spiral', stones: 'trio', contour: 'crown' }, { feats: [{ type: 'scroll' }, { type: 'pinch', layout: 'around' }], path: 'vee', outline: 'poly', pattern: 'grooves' }]) {
    await page.evaluate((q) => ringmaker.createRing('Probe', q), params);
    for (let c = 0; c < 6; c++) {
      if (c) await page.locator('#cats button').nth(c).tap();
      const n = Math.max(1, await page.locator('#subtabs:not([hidden]) button').count());
      for (let k = 0; k < n; k++) {
        if (n > 1) await page.locator('#subtabs button').nth(k).tap();
        bad.push(...await page.evaluate(([c, k]) => {
          const out = [], W = innerWidth, box = document.querySelector('#controls');
          if (document.documentElement.scrollWidth > W || box.scrollWidth > box.clientWidth) out.push(`${c}/${k} zu breit`);
          for (const b of document.querySelectorAll('#view-edit button')) { const r = b.getBoundingClientRect(); if (r.width && (r.height < 42 || r.width < 42)) out.push(`${c}/${k} kleines Ziel: ${b.textContent || b.getAttribute('aria-label')} ${r.width | 0}x${r.height | 0}`); }
          if (/undefined|NaN/.test(box.textContent)) out.push(`${c}/${k} undefined`);
          return out;
        }, [c, k]));
      }
    }
  }
  ok(!bad.length, 'Editorseiten passen', [...new Set(bad)].join('; '));
  await page.context().close();
}
{ // unpassende Kombination auflösen, Stapel drehen, Export
  const page = await open();
  await page.locator('.card:visible', { hasText: 'Kantiger Siegelring' }).first().tap(); await wait(page);
  await page.locator('#cats button').nth(3).tap(); await page.locator('#subtabs button').nth(1).tap();
  await page.locator('.tile', { hasText: 'Kordel mit' }).tap(); await page.getByText('Ring anpassen').tap(); await wait(page);
  ok(await page.evaluate(() => ringmaker.cur.params.form === 'taper' && ringmaker.cur.params.trim === 'ropewire'), '„Ring anpassen“ macht den Weg frei');
  await page.locator('#btn-more').tap(); await page.locator('.row', { hasText: 'Sichern oder teilen' }).tap();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('3D-Druck-Datei').tap()]);
  ok(file.suggestedFilename() === 'Kantiger-Siegelring.stl', 'STL-Datei', file.suggestedFilename());
  await page.locator('#btn-back').tap(); await page.locator('#tabbar button').nth(1).tap(); await page.getByText('Beispiel mit drei').tap(); await wait(page);
  await page.locator('.stack-head').nth(1).tap(); await page.locator('.stack-tools input').fill('40'); await wait(page);
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ringmaker.v1')).stack[1].rot === 40), 'Ring am Finger drehen');
  await page.locator('#tabbar button').nth(2).tap(); await page.locator('.style-row').nth(4).tap(); await page.getByText('Als Vorlage nehmen').tap(); await wait(page);
  ok(await page.evaluate(() => !document.querySelector('#view-edit').hidden && ringmaker.cur.params.closure === 'open'), 'Vorlage aus dem Stilbuch');
  await page.context().close();
}
await browser.close(); server.close();
console.log(fails ? `${fails} Fehler` : `Bedienung in Ordnung (${width} × ${height})`);
process.exit(fails ? 1 : 0);
