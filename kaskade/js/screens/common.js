// Kaskade – gemeinsame Bausteine der Menü-Bildschirme: Tab-Leiste, lebendige Zahlen, kleine Helfer.
import { h, $, $$, tap, go, esc, currentScreen } from '../ui.js';
import { icon, dinoSVG } from '../art.js';
import * as P from '../progress.js';

export const TIERS = ['', 'Schlüpfling', 'Jungdino', 'Raptor', 'T-Rex'];
export const TIER_COLORS = ['', '#8FD68A', '#4AA8F0', '#FF9A5C', '#FF6F61'];
export const MEDALS = ['', 'Bronze', 'Silber', 'Gold'];
export const nf = (n) => Number(n || 0).toLocaleString('de-DE');
export const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

// ---------- Tab-Leiste (bleibt stehen, während die Bildschirme wechseln) ----------
export const TABS = [
  { id: 'home', label: 'Start', icon: 'home' },
  { id: 'map', label: 'Reise', icon: 'map' },
  { id: 'collection', label: 'Sammlung', icon: 'book' },
  { id: 'shop', label: 'Laden', icon: 'shop' },
  { id: 'achievements', label: 'Erfolge', icon: 'trophy' },
];
const TAB_IDS = TABS.map((t) => t.id);
let tabEl = null;
function ensureTabbar() {
  if (tabEl) return tabEl;
  const app = $('#app');
  tabEl = h(`<nav class="tabbar hidden" aria-label="Hauptmenü">${TABS.map((t) => `<button class="tab" data-tab="${t.id}" aria-label="${t.label}"><span class="tab-ic">${icon(t.icon)}</span><span class="tab-l">${t.label}</span></button>`).join('')}</nav>`);
  for (const b of $$('.tab', tabEl))
    tap(b, () => {
      const id = b.dataset.tab;
      if (currentScreen() === id) {
        const sc = $('.screen:not(.leave) .scroll', app);
        if (sc) sc.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      go(id);
    });
  app.appendChild(tabEl);
  // Jeder neue Bildschirm (auch Spieltisch/Ergebnis) entscheidet, ob die Leiste sichtbar ist.
  new MutationObserver((list) => {
    for (const m of list)
      for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement) || !n.classList.contains('screen')) continue;
        const id = [...n.classList].find((c) => c.startsWith('screen-'))?.slice(7);
        syncTabbar(id);
      }
  }).observe(app, { childList: true });
  return tabEl;
}
function syncTabbar(id) {
  const show = TAB_IDS.includes(id);
  tabEl.classList.toggle('hidden', !show);
  for (const b of $$('.tab', tabEl)) b.classList.toggle('on', b.dataset.tab === id);
}
// Für Tab-Bildschirme aufrufen: setzt Abstand unten und zeigt die Leiste.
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
    const k = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = nf(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
    else pop(el.closest('.pill') || el);
  };
  requestAnimationFrame(step);
}
export function pop(el) {
  if (!el) return;
  el.classList.remove('popnum');
  void el.offsetWidth;
  el.classList.add('popnum');
}
// Muschel-Pille mit Zähler, der sich an den letzten Stand erinnert.
export function shellPill(cls = '') {
  const el = h(`<span class="pill shells ${cls}">${icon('shell')}<span class="n">0</span></span>`);
  const now = P.S.shells;
  countUp($('.n', el), lastShown('shells', now), now);
  return el;
}
export function refreshShells(root) {
  for (const el of $$('.pill.shells .n', root)) {
    const from = parseInt(el.textContent.replace(/\D/g, ''), 10) || 0;
    countUp(el, from, P.S.shells, 600);
  }
  lastShown('shells', P.S.shells);
}
export function starPill(cls = '') {
  const n = P.totalStars();
  const el = h(`<span class="pill starsp ${cls}">${icon('star')}<span class="n">0</span><span class="of">/96</span></span>`);
  countUp($('.n', el), lastShown('stars', n), n);
  return el;
}

// ---------- Kleinteile ----------
export const oppDino = (o, extra = {}) => dinoSVG({ species: o.species, color: o.color, accessory: o.accessory, ...extra });
export function clawsHTML(level) {
  let s = `<span class="claws" aria-label="Stärke ${level} von 4">`;
  for (let i = 1; i <= 4; i++) s += `<i class="${i <= level ? 'on' : ''}">${icon('footprint')}</i>`;
  return s + '</span>';
}
export function bar(value, goal, cls = '') {
  const p = goal > 0 ? Math.max(0, Math.min(100, (value / goal) * 100)) : 0;
  return `<div class="bar ${cls}"><i style="width:${p.toFixed(1)}%"></i></div>`;
}
// Balken erst leer anzeigen und dann füllen: wirkt lebendig, kostet nichts.
export function growBars(root) {
  const bars = $$('.bar > i', root);
  const ws = bars.map((b) => b.style.width);
  for (const b of bars) b.style.width = '0%';
  requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach((b, i) => (b.style.width = ws[i]))));
}
export function segmented(items, active, onPick) {
  const el = h(`<div class="seg" role="tablist">${items.map((it) => `<button class="seg-b${it.id === active ? ' on' : ''}" data-id="${it.id}" role="tab">${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span></button>`).join('')}</div>`);
  for (const b of $$('.seg-b', el))
    tap(b, () => {
      if (b.classList.contains('on')) return;
      for (const x of $$('.seg-b', el)) x.classList.toggle('on', x === b);
      onPick(b.dataset.id);
    });
  return el;
}
// Glitzer-Explosion über einem Element (für Käufe/Erfolge).
export function burst(target, n = 12) {
  if (!target || reduced()) return;
  const r = target.getBoundingClientRect();
  const ov = $('#overlay');
  const o = ov.getBoundingClientRect();
  const cols = ['#F7B500', '#FF6F61', '#3DBB78', '#4AA8F0', '#9B6DDE'];
  for (let i = 0; i < n; i++) {
    const s = h(`<i class="spark"></i>`);
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const d = 40 + Math.random() * 40;
    s.style.left = r.left - o.left + r.width / 2 + 'px';
    s.style.top = r.top - o.top + r.height / 2 + 'px';
    s.style.background = cols[i % cols.length];
    s.style.setProperty('--dx', Math.cos(a) * d + 'px');
    s.style.setProperty('--dy', Math.sin(a) * d + 'px');
    ov.appendChild(s);
    setTimeout(() => s.remove(), 700);
  }
}
export function scrollEl(root) {
  return $('.scroll', root);
}
