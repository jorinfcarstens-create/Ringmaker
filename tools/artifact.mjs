// Entwicklungswerkzeug: erzeugt aus index.html die Seitenfassung für die
// claude.ai-Vorschau (kein eigenes <head>, CSS eingebettet).
import { readFileSync, writeFileSync } from 'node:fs';
const out = process.argv[2];
const html = readFileSync('index.html', 'utf8');
const css = readFileSync('css/app.css', 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
const search = html.match(/<meta name="claude:search"[^>]*>/)[0];
writeFileSync(out, `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8">
<title>Ringmaker</title>
${search}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="claude:viewport-fit-sides" content="cover">
<style>
${css}
</style>
<script type="importmap">{ "imports": { "three": "./js/vendor/three.module.min.js" } }</script>
</head><body>
${body.trim()}
</body></html>
`);
