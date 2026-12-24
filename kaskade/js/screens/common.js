// Kaskade – gemeinsame Bausteine der Menü-Bildschirme: Landschaft, Tab-Leiste, lebendige Zahlen, Kaufen.
import { h, $, $$, tap, go, esc, currentScreen, modal, toast, starsHTML } from '../ui.js';
import { icon, dinoSVG, cardBackSVG, cardSVG, BACKS, DECKS, ACCESSORY_NAMES } from '../art.js';
import { scene, world } from '../scene.js';
import { sfx, setTheme } from '../audio.js';
import { TALISMANS } from '../data.js';
import * as P from '../progress.js';

export const TIERS = ['', 'Schlüpfling', 'Jungdino', 'Raptor', 'T-Rex'];
export const nf = (n) => Number(n || 0).toLocaleString('de-DE');
export const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

// ---------- Landschaft hinter dem Bildschirm ----------
// feet(): Element, dessen Unterkante auf dem Boden steht. Ohne feet liegt der Horizont bei `at` (0..1).
export function landscape(root, id, { feet = null, lift = 0.1, at = 0.4, zoom = 1 } = {}) {
  const W = world(id);
  const box = h('<div class="land"></div>');
  root.prepend(box);
  root.classList.add('on-land');
  root.style.setProperty('--deep', W.deep);
  root.style.setProperty('--glow', W.glow);
  root.style.setProperty('--on', W.on || '#fff');
  root.classList.toggle('light', !!W.on);
  const draw = () => {
    const w = root.clientWidth, hh = root.clientHeight;
    if (!w || !hh) return;
    let y = hh * at;
    if (feet) {
      const a = root.getBoundingClientRect(), b = feet().getBoundingClientRect();
      y = b.bottom - a.top - b.height * lift;
    }
    // Die Ferne darf den Himmel nie sprengen: Größe richtet sich nach Breite und Höhe des Himmels
    box.innerHTML = scene(id, { w, h: hh, horizon: y / hh, zoom: Math.max(w / 800, Math.min(1, w / 400), Math.min(w / 340, y / 330)) * zoom });
  };
  const ro = new ResizeObserver(draw);
  ro.observe(root);
  draw();
  return { draw, stop: () => ro.disconnect() };
}
// Kopf der Listen-Bildschirme: ein Streifen Landschaft mit dem Titel darin.
export function banner(root, bar) {
  const W = world(P.S.deck);
  const el = h(`<div class="banner ${W.on ? 'light' : ''}" style="--on:${W.on || '#fff'}"><div class="land"></div></div>`);
  el.appendChild(bar);
  root.appendChild(el);
  const ro = new ResizeObserver(() => {
    if (!el.isConnected) return ro.disconnect();
    const w = el.clientWidth, hh = el.clientHeight;
    el.firstElementChild.innerHTML = scene(P.S.deck, { w, h: hh, horizon: 0.78, zoom: Math.max(w / 800, 0.72) });
  });
  ro.observe(el);
  return el;
}

// ---------- Tab-Leiste (bleibt stehen, während die Bildschirme wechseln) ----------
export const TABS = [
  { id: 'home', label: 'Spielen', icon: 'cards' },
  { id: 'map', label: 'Reise', icon: 'map' },
  { id: 'collection', label: 'Sammlung', icon: 'book' },
  { id: 'achievements', label: 'Erfolge', icon: 'trophy' },
];
const TAB_IDS = TABS.map((t) => t.id);
let tabEl = null;
function ensureTabbar() {
  if (tabEl) return tabEl;
  const app = $('#app');
  tabEl = h(`<nav class="tabbar hidden" aria-label="Hauptmenü">${TABS.map((t) => `<button class="tab" data-tab="${t.id}">${icon(t.icon)}<span>${t.label}</span></button>`).join('')}</nav>`);
  for (const b of $$('.tab', tabEl))
    tap(b, () => {
      const id = b.dataset.tab;
      if (currentScreen() !== id) return go(id);
      const sc = $('.screen:not(.leave) .scroll', app);
      if (sc) sc.scrollTo({ top: 0, behavior: 'smooth' });
    });
  app.appendChild(tabEl);
  // Jeder neue Bildschirm (auch Spieltisch/Ergebnis) entscheidet, ob die Leiste sichtbar ist.
  new MutationObserver((list) => {
    for (const m of list)
      for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement) || !n.classList.contains('screen')) continue;
        syncTabbar([...n.classList].find((c) => c.startsWith('screen-'))?.slice(7));
      }
  }).observe(app, { childList: true });
  return tabEl;
}
function syncTabbar(id) {
  tabEl.classList.toggle('hidden', !TAB_IDS.includes(id));
  for (const b of $$('.tab', tabEl)) b.classList.toggle('on', b.dataset.tab === id);
}
export function withTabs(root, id) {
  ensureTabbar();
  root.classList.add('has-tabs');
  syncTabbar(id);
}

// ---------- lebendige Zahlen ----------
// Merkt sich, was zuletzt angezeigt wurde, damit Änderungen beim nächsten Anzeigen hochzählen.
const shown = {};
export function lastShown(key, now) {
  const v = key in shown ? shown[key] : now;
  shown[key] = now;
  return v;
}
export function countUp(el, from, to, ms = 700) {
  if (!el) return;
  if (from === to || reduced()) {
    el.textContent = nf(to);
    return;
  }
  const t0 = performance.now();
  const dur = Math.min(ms, 250 + Math.abs(to - from) * 12);
  el.textContent = nf(from);
  const step = (t) => {
    if (!el.isConnected && t - t0 > 50) return;
    const k = Math.min(1, Math.max(0, (t - t0) / dur));
    el.textContent = nf(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
    if (k < 1) requestAnimationFrame(step);
    else pop(el.closest('.count') || el);
  };
  requestAnimationFrame(step);
}
export function pop(el) {
  if (!el) return;
  el.classList.remove('popnum');
  void el.offsetWidth;
  el.classList.add('popnum');
}
export function shellCount() {
  const el = h(`<span class="count shells" aria-label="Muscheln">${icon('shell')}<span class="n">0</span></span>`);
  countUp($('.n', el), lastShown('shells', P.S.shells), P.S.shells);
  return el;
}
export function refreshShells(root) {
  for (const el of $$('.shells .n', root)) countUp(el, parseInt(el.textContent.replace(/\D/g, ''), 10) || 0, P.S.shells, 600);
  lastShown('shells', P.S.shells);
}
export function starCount() {
  const n = P.totalStars();
  const el = h(`<span class="count" aria-label="Sterne">${icon('star')}<span class="n">0</span></span>`);
  countUp($('.n', el), lastShown('stars', n), n);
  return el;
}

// ---------- Kleinteile ----------
export const oppDino = (o, extra = {}) => dinoSVG({ species: o.species, color: o.color, accessory: o.accessory, ...extra });
export function strengthHTML(level) {
  return `<span class="strength" aria-label="Stärke ${level} von 4">${[1, 2, 3, 4].map((i) => `<i class="${i <= level ? 'on' : ''}"></i>`).join('')}<span>${TIERS[level]}</span></span>`;
}
export function bar(value, goal, cls = '') {
  const p = goal > 0 ? Math.max(0, Math.min(100, (value / goal) * 100)) : 0;
  return `<div class="bar ${cls}"><i style="width:${p.toFixed(1)}%"></i></div>`;
}
// Auswahl-Reiter unter dem Titel
export function segmented(items, active, onPick) {
  const el = h(`<div class="seg" role="tablist">${items.map((it) => `<button class="seg-b${it.id === active ? ' on' : ''}" data-id="${it.id}" role="tab">${esc(it.label)}</button>`).join('')}</div>`);
  const mark = (id) => {
    for (const x of $$('.seg-b', el)) x.classList.toggle('on', x.dataset.id === id);
  };
  for (const b of $$('.seg-b', el))
    tap(b, () => {
      if (b.classList.contains('on')) return;
      mark(b.dataset.id);
      onPick(b.dataset.id);
    });
  el.mark = mark;
  return el;
}
// Funkeln über einem Element (für Käufe und Erfolge)
export function burst(target, n = 12) {
  if (!target || reduced()) return;
  const r = target.getBoundingClientRect();
  const ov = $('#overlay');
  const o = ov.getBoundingClientRect();
  const cols = ['#FFC02E', '#F0574A', '#2FA56C', '#4AA8F0', '#9B6DDE'];
  for (let i = 0; i < n; i++) {
    const s = h('<i class="spark"></i>');
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const d = 40 + Math.random() * 40;
    s.style.cssText = `left:${r.left - o.left + r.width / 2}px;top:${r.top - o.top + r.height / 2}px;background:${cols[i % cols.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`;
    ov.appendChild(s);
    setTimeout(() => s.remove(), 700);
  }
}
export const deckFan = (id, n = 3) =>
  `<div class="fan" aria-hidden="true">${[1, 20, 39, 58, 0].slice(0, n).map((c, i) => `<div class="card" style="--i:${i - (n - 1) / 2}">${cardSVG(c, id)}</div>`).join('')}</div>`;

// ---------- Kaufen (Decks, Rücken, Talismane, Schmuck) ----------
export const itemName = (type, id) => (type === 'talisman' ? TALISMANS.find((x) => x.id === id).name : type === 'deck' ? 'Deck ' + DECKS[id].name : type === 'back' ? 'Rücken ' + BACKS.find((b) => b.id === id).name : ACCESSORY_NAMES[id]);
export function equipItem(type, id) {
  P.equip(type, id);
  if (type === 'deck') setTheme(id);
}
export const priceHTML = (type, id) => {
  const p = P.price(type, id);
  return `<span class="price ${P.S.shells >= p ? '' : 'poor'}">${icon('shell')}${nf(p)}</span>`;
};
function preview(type, id) {
  if (type === 'talisman') return `<span class="tal-ic big">${icon(TALISMANS.find((x) => x.id === id).icon)}</span>`;
  if (type === 'deck') return deckFan(id, 5);
  if (type === 'back') return `<div class="card">${cardBackSVG(id)}</div>`;
  return `<div class="buy-dino">${dinoSVG({ ...P.S.avatar, accessory: id, mood: 'cheer' })}</div>`;
}
// Fragt nach, kauft und rüstet aus. Gibt true zurück, wenn gekauft wurde.
export async function buyItem(type, id, text = '') {
  const p = P.price(type, id);
  const miss = p - P.S.shells;
  const ok = await modal({
    html: `<div class="buy">${preview(type, id)}<h2>${esc(itemName(type, id))}</h2>${text ? `<p>${esc(text)}</p>` : ''}${miss > 0 ? `<p class="buy-miss">Kostet ${nf(p)} Muscheln. Dir fehlen noch ${nf(miss)}.</p>` : ''}</div>`,
    buttons: miss > 0 ? [{ label: 'Weiter sammeln', cls: 'primary', value: false }] : [{ label: `Für ${nf(p)} Muscheln holen`, cls: 'primary buy-ok', value: true }, { label: 'Lieber nicht', cls: 'ghost', value: false }],
  });
  if (!ok || !P.buy(type, id)) return false;
  equipItem(type, id);
  sfx('unlock');
  toast(itemName(type, id) + ' gehört jetzt dir!');
  return true;
}
export { starsHTML };
