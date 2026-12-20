// Kaskade – kleine UI-Helfer, die alle Bildschirme teilen.
import { icon, dinoSVG, cardSVG, cardBackSVG } from './art.js';
import { sfx, initAudio } from './audio.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// HTML-Text -> Element
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Klick mit Ton. Gibt das Element zurück.
export function tap(el, fn, sound = 'tap') {
  el.addEventListener('click', (e) => {
    initAudio();
    if (sound) sfx(sound);
    fn(e);
  });
  return el;
}

// ---------- Bildschirm-Wechsel ----------
const screens = {};
let current = null; // { id, root, cleanup }
export function screen(id, render) {
  screens[id] = render;
}
export function go(id, params = {}) {
  const app = $('#app');
  const render = screens[id];
  if (!render) throw new Error('Bildschirm fehlt: ' + id);
  const old = current;
  if (old) {
    try {
      old.cleanup && old.cleanup();
    } catch (e) {
      console.error(e);
    }
    old.root.classList.remove('enter');
    old.root.classList.add('leave');
    setTimeout(() => old.root.remove(), 220);
  }
  const root = document.createElement('div');
  root.className = 'screen enter screen-' + id;
  app.appendChild(root);
  current = { id, root, cleanup: null };
  const mine = current;
  const c = render(root, params);
  if (typeof c === 'function') mine.cleanup = c;
  return root;
}
export const currentScreen = () => (current ? current.id : null);

// ---------- Dialog und Hinweis ----------
// modal({ title, html, buttons:[{label, cls, value}] , dismiss:true }) -> Promise(value)
export function modal({ title = '', html = '', buttons = [{ label: 'Okay', cls: 'primary', value: true }], dismiss = true }) {
  return new Promise((resolve) => {
    const back = h(`<div class="modal-back"><div class="modal">${title ? `<h2>${esc(title)}</h2>` : ''}<div class="modal-body">${html}</div><div class="actions"></div></div></div>`);
    const close = (v) => {
      back.remove();
      resolve(v);
    };
    const act = $('.actions', back);
    for (const b of buttons) act.appendChild(tap(h(`<button class="btn block ${b.cls || ''}">${esc(b.label)}</button>`), () => close(b.value)));
    if (dismiss) back.addEventListener('click', (e) => e.target === back && close(undefined));
    $('#overlay').appendChild(back);
  });
}
export function toast(text, ms = 2200) {
  const t = h(`<div class="toast">${esc(text)}</div>`);
  $('#overlay').appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 260);
  }, ms);
}

// ---------- Bausteine ----------
export const ic = (name) => icon(name);
export function starsHTML(n, max = 3) {
  let s = '<span class="stars">';
  for (let i = 0; i < max; i++) s += icon(i < n ? 'star' : 'starEmpty');
  return s + '</span>';
}
export const shellsHTML = (n) => `<span class="pill">${icon('shell')}<span class="n">${n}</span></span>`;
export const dino = (o) => dinoSVG(o);
export const cardHTML = (card, deck, cls = '') => `<div class="card ${cls}">${cardSVG(card, deck)}</div>`;
export const cardBackHTML = (back, cls = '') => `<div class="card back ${cls}">${cardBackSVG(back)}</div>`;
export function topbar(title, { back = null, right = '' } = {}) {
  const el = h(`<div class="topbar">${back ? `<button class="iconbtn" data-back aria-label="Zurück">${icon('back')}</button>` : ''}<h1>${esc(title)}</h1>${right}</div>`);
  if (back) tap($('[data-back]', el), back);
  return el;
}
export function haptic(ms = 10) {
  try {
    navigator.vibrate && navigator.vibrate(ms);
  } catch (e) {}
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
