// Kaskade – Spieltisch.
// Regeln kommen ausschließlich aus engine.js (legalMoves/applyMove/useTalisman).
// Die Anzeige folgt einem eigenen "view"-Abbild, das Ereignis für Ereignis nachgeführt wird,
// damit jede Animation genau den sichtbaren Zwischenstand zeigt. Nach jedem Zug wird es mit
// dem echten Spielstand verglichen (Selbstkontrolle) und notfalls neu aufgebaut.
import { h, $, $$, tap, screen, go, modal, esc, wait, haptic } from './ui.js';
import * as P from './progress.js';
import { newGame, applyMove, legalMoves, clone, useTalisman, COMET, top, runLen } from './engine.js';
import { chooseMoves, hint } from './ai.js';
import { dinoSVG, cardSVG, cardBackSVG, icon, DECKS } from './art.js';
import { scene, world } from './scene.js';
import { sfx, setTheme, setSound, initAudio } from './audio.js';
import { TUTORIAL, TALISMANS } from './data.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (arr) => (arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : '');
const SPD = () => clamp(+P.S.settings.speed || 1, 0.25, 8);
const T = (ms) => ms / SPD();
const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
const paint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const V = (c) => c & 15;

// Nur für Tests: hält den Ablauf an benannten Stellen an, bis das Testskript weitergibt.
async function devHold(name) {
  const H = globalThis.__kaskadeHold;
  if (!H || !H.includes(name)) return;
  globalThis.__kaskadeHeld = name;
  await new Promise((r) => (globalThis.__kaskadeRelease = r));
  globalThis.__kaskadeHeld = null;
}

// Wartet auf eine Web-Animation, aber nie länger als nötig (versteckte Tabs pausieren sonst).
function done(anim, ms) {
  return Promise.race([anim.finished.catch(() => {}), wait(ms + 120)]);
}

screen('game', (root, params = {}) => {
  // ---------------------------------------------------------------- Zustand
  let match, g, extra;
  if (params.resume && P.S.current) {
    ({ match, g, extra } = P.S.current);
    extra = { talismanUsed: false, hintsUsed: 0, maxDeficit: 0, coach: [], ...(extra || {}) };
  } else {
    match = params.match;
    g = newGame(match.rules, match.seed);
    extra = { talismanUsed: false, hintsUsed: 0, maxDeficit: 0, coach: [], ai: (match.seed ^ 0x2545f491) | 0 };
  }
  const resumed = !!params.resume;
  const cfg = g.cfg;
  const deck = DECKS[match.deck] ? match.deck : 'nest';
  const D = DECKS[deck];
  const tal = TALISMANS.find((t) => t.id === match.talisman) || null;
  const aiR = { rng: extra.ai | 0 };
  const opp = match.opp;
  let alive = true;
  let busy = false; // Animation oder Gegnerzug läuft
  let ended = false;
  let sel = null; // ausgewählte Quelle, z. B. 'hand:2'
  let talMode = null; // { id, step, from }
  let coach = null; // { blocking, ... }
  let undo = []; // Schnappschüsse vor Veras Zügen in diesem Zug
  const queue = []; // gepufferte Eingaben während kurzer Animationen
  let lastQuoteTurn = -9;
  let hintTimer = 0;
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (alive) fn();
    }, ms);
    timers.add(id);
    return id;
  };

  setTheme(deck);
  const mkView = (s) => ({ ...clone(s), drawN: s.draw.length, recycleN: s.recycle.length });
  let view = mkView(g);

  // ---------------------------------------------------------------- Gerüst
  const world0 = world(deck);
  root.classList.add('gt-root');
  root.style.setProperty('--deep', world0.deep);
  root.style.setProperty('--glow', world0.glow);
  root.innerHTML = `
  <div class="gt-scene"></div>
  <div class="gt">
    <div class="gt-opp">
      <div class="opp-face"></div>
      <div class="opp-side"><span class="opp-name">${esc(opp.name)}</span>
      <button class="opp-cards" aria-label="Karten von ${esc(opp.name)} ansehen">
        <span class="opp-stock" data-o="stock"></span>
        <span class="opp-discs"></span>
      </button></div>
      <button class="round gt-menu" aria-label="Pause">${menuIcon()}</button>
    </div>
    <div class="gt-casc"></div>
    <div class="gt-rail"><div class="turnlbl"></div><div class="chain"></div></div>
    <div class="gt-mine">
      <div class="stock-col">
        <div class="stock-wrap"></div>
        <div class="tools">
          ${tal ? `<button class="round gt-tal" aria-label="Talisman ${esc(tal.name)}">${icon(tal.icon)}</button>` : ''}
          ${P.S.settings.hints !== false ? `<button class="round gt-hint" aria-label="Tipp">${icon('hint')}</button>` : ''}
        </div>
      </div>
      <div class="discs"></div>
    </div>
    <div class="gt-hand"></div>
    <div class="opp-bubble"></div>
    <div class="gt-prompt"></div>
    <div class="gt-fx"></div>
  </div>`;
  const gt = $('.gt', root);
  const fx = $('.gt-fx', root);
  const Z = {
    scene: $('.gt-scene', root),
    face: $('.opp-face', root),
    bubble: $('.opp-bubble', root),
    ocards: $('.opp-cards', root),
    ostock: $('.opp-stock', root),
    odiscs: $('.opp-discs', root),
    casc: $('.gt-casc', root),
    rail: $('.gt-rail', root),
    turn: $('.turnlbl', root),
    chain: $('.chain', root),
    stock: $('.stock-wrap', root),
    discs: $('.discs', root),
    hand: $('.gt-hand', root),
    prompt: $('.gt-prompt', root),
    tal: $('.gt-tal', root),
    hint: $('.gt-hint', root),
  };

  // ---------------------------------------------------------------- Maße
  // Ein Raster für alles: Schatz und Ablagen teilen sich gleich breite Spalten, die Mitte ist
  // etwas größer, die Hand am größten. Reicht die Höhe nicht, schrumpfen alle Reihen gemeinsam.
  let L = {};
  function layout() {
    const cs = getComputedStyle(gt);
    const W = gt.clientWidth;
    const sat = parseFloat(cs.paddingTop), sab = parseFloat(cs.paddingBottom);
    const H = gt.clientHeight - sat - sab;
    if (!W || !H) return;
    const n = cfg.cascades, Dn = cfg.discards;
    const m = clamp(W * 0.034, 10, 20), gap = clamp(W * 0.02, 6, 12);
    const col = Math.min((W - 2 * m - Dn * gap) / (Dn + 1), 92);
    const cgap = n > 4 ? gap : gap * 1.5;
    const cascW = Math.min((W - 2 * m - 20 - (n - 1) * cgap) / n, 104);
    const handW = Math.min((W - 2 * m) / 4.55, 108);
    // k: gemeinsamer Maßstab, damit unter dem Schatz noch ein lesbarer Fächer Platz hat
    const rows = (k) => 100 * Math.max(k, 0.92) + (cascW * 1.4 + 20) * k + 36 + (handW * 1.4 + 22) * k;
    let k = 1;
    const fanNeed = () => Math.max(col * k * 1.4 * 2.25, col * k * 1.4 + 70);
    while (k > 0.62 && H - rows(k) < fanNeed()) k -= 0.02;
    const ccw = cascW * k, hcw = handW * k, dcw = col * Math.max(k, 0.86);
    let spare = H - rows(k) - fanNeed();
    const air = clamp(spare * 0.12, 0, 26);
    const oppH = 100 * Math.max(k, 0.92) + air * 1.3;
    const face = Math.min(clamp(66 + W * 0.045 + air, 70, 112), oppH - 6);
    const cascH = ccw * 1.4 + 20;
    const railH = 36 + air * 0.8;
    const handH = hcw * 1.4 + 22 * k + air * 0.6;
    const mineH = H - oppH - cascH - railH - handH;
    const mcw = clamp((W - 2 * m - 48 - face * 0.9 - 14 - Dn * 4) / (Dn + 1.35), 24, Math.min(38 + air * 0.3, (oppH + Math.min(sat, 12) - 45) / 1.736));
    const horizon = (sat + oppH * 0.74) / gt.clientHeight;
    const same = L.W === W && L.H === H && L.sat === sat;
    L = { W, H, sat, m, gap, oppH, railH, hcw, handH, ccw, cgap, cascH, mineH, scw: dcw, dcw, mcw, k, fanH: mineH - 6 };
    const set = { m, gap, cgap, oppH, railH, handH, cascH, hcw, ccw, dcw, mcw, face };
    for (const q in set) gt.style.setProperty('--' + q.toLowerCase(), set[q] + 'px');
    gt.classList.toggle('tight', mineH < dcw * 1.4 + 150);
    if (!same) {
      const h = Math.round((400 * root.clientHeight) / root.clientWidth);
      Z.scene.innerHTML = scene(deck, { horizon, zoom: clamp((h * horizon) / 190, 0.5, 1), h });
    }
  }

  // ---------------------------------------------------------------- Bausteine
  const cardEl = (c, cls = '', attrs = '', o) => `<div class="card ${cls}" data-card="${c}" ${attrs}>${cardSVG(c, deck, o)}</div>`;
  const mini = (c, cls = '') => cardEl(c, 'mini ' + cls, '', { mini: 1 });
  const backEl = (cls = '') => `<div class="card back ${cls}">${cardBackSVG(match.back || deck)}</div>`;
  // Der Nachziehstapel liegt nicht auf dem Tisch: Karten gleiten vom rechten Rand herein.
  const deckRect = () => {
    const b = root.getBoundingClientRect(), y = Z.rail.getBoundingClientRect();
    return { left: b.right + 12, top: y.top - 10, width: L.dcw, height: L.dcw * 1.4 };
  };
  // Der Gegner spielt "aus den Pfoten": Startpunkt seiner Handkarten ist der Dino.
  const pawRect = () => {
    const r = Z.face.getBoundingClientRect();
    return { left: r.left + r.width * 0.5, top: r.top + r.height * 0.45, width: L.mcw * 0.7, height: L.mcw * 0.98 };
  };

  // ---------------------------------------------------------------- Zeichnen
  // Nur neu aufbauen, was sich wirklich geändert hat (spart auf dem iPhone viel Arbeit).
  const setHTML = (el, html) => {
    if (el._h === html) return false;
    el.innerHTML = html;
    el._h = html;
    return true;
  };
  function legalNow() {
    return view.turn === 0 && g.turn === 0 && g.winner === -1 && !busy ? legalMoves(g) : [];
  }
  function render() {
    if (!alive) return;
    const lm = legalNow();
    const playable = new Set(lm.filter((m) => m.t === 'play').map((m) => (m.from === 'hand' ? 'hand:' + m.i : m.from === 'disc' ? 'disc:' + m.i : 'stock')));
    const showCan = P.S.settings.hints !== false;
    renderOpp();
    renderCasc();
    renderRail(lm);
    renderMine(showCan ? playable : new Set());
    renderHand(showCan ? playable : new Set());
    gt.classList.toggle('their', view.turn === 1);
    applySel();
    updateButtons();
  }

  function renderOpp() {
    const o = view.players[1];
    const n = o.stock.length;
    setHTML(Z.ostock, n ? `${n > 1 ? '<i class="under"></i>' : ''}${mini(top(o.stock), 'top')}<b class="cnt">${n}</b>` : '<span class="hole"></span>');
    setHTML(Z.odiscs, o.discards
      .map((pile, d) => {
        const k = pile.length;
        return `<span class="ofan" data-o="disc:${d}" data-n="${k}"><span class="hole"></span>${k > 1 ? '<i class="under"></i>' : ''}${k ? mini(pile[k - 1], 'top') : ''}</span>`;
      })
      .join(''));
  }

  function renderCasc() {
    setHTML(Z.casc, view.cascades
      .map((c, i) => {
        const n = c.length;
        // Ein Komet zeigt groß die Zahl, die er gerade vertritt.
        const at = (k, cls) => cardEl(c[k], cls, '', c[k] === COMET ? { as: k + 1 } : undefined);
        const slot = `<div class="ghost"><b>${n ? '' : '1'}</b></div>${n > 1 ? '<i class="under"></i>' : ''}${n ? at(n - 1, 'ctop') : ''}`;
        return `<div class="casc" data-tgt="casc:${i}" data-need="${n + 1}"><div class="slot">${slot}</div></div>`;
      })
      .join(''));
  }

  function renderRail(lm) {
    let html = '';
    if (view.winner === -1) {
      if (view.turn === 0) html = lm.some((m) => m.t === 'pass') ? `<button class="btn small primary pass-btn">Zug beenden</button>` : `<span class="tl me">Du bist dran</span>`;
      else html = `<span class="tl them">${esc(opp.name)} überlegt<span class="dots"><i></i><i></i><i></i></span></span>`;
    }
    if (setHTML(Z.turn, html)) {
      const pb = $('.pass-btn', Z.turn);
      if (pb) tap(pb, () => userMove({ t: 'pass' }));
    }
    renderChain(false);
  }
  function renderChain(pop) {
    const c = view.chain;
    const fl = cfg.farblauf;
    const lvl = c >= 12 ? 4 : c >= 8 ? 3 : c >= 5 ? 2 : 1;
    const show = c >= 2;
    Z.chain.className = 'chain lv' + lvl + (show ? ' on' : '');
    Z.rail.classList.toggle('chained', show);
    // Punkte: wie nah ist die nächste Bonuskarte?
    let lauf = '';
    if (show && fl > 1) {
      for (let k = 0; k < fl; k++) lauf += `<i class="${k < c % fl ? 'on' : ''}"></i>`;
      lauf = `<em class="lauf">${lauf}</em>`;
    }
    setHTML(Z.chain, show ? `<span>Kette</span><b>${c}</b>${lauf}` : '');
    if (pop && show) Z.chain.animate([{ transform: 'scale(1.32)' }, { transform: 'none' }], { duration: T(340), easing: 'cubic-bezier(.34,1.56,.64,1)' });
  }

  function renderMine(playable) {
    const me = view.players[0];
    const n = me.stock.length;
    setHTML(Z.stock, n
      ? `<div class="stock ${playable.has('stock') ? 'can' : ''}" data-src="stock">
          ${n > 1 ? '<i class="under"></i>' : ''}${n > 4 ? '<i class="under u2"></i>' : ''}
          ${cardEl(top(me.stock), 'top')}
          <b class="cnt">${n}</b>
        </div>`
      : `<div class="stock done"><div class="hole"></div></div>`);
    const ch = L.dcw * 1.4;
    setHTML(Z.discs, me.discards
      .map((pile, d) => {
        const k = pile.length;
        // Lesbar bleiben: jede Karte zeigt mindestens ihre Eckzahl. Sehr lange Stapel fassen die ältesten zusammen.
        const minStep = ch * 0.235;
        let step = k > 1 ? Math.min(ch * 0.27, (L.fanH - ch) / (k - 1)) : 0;
        let from = 0, off = 0;
        if (k > 1 && step < minStep) {
          const fit = Math.max(2, Math.floor((L.fanH - ch - 16) / minStep) + 1);
          from = k - fit;
          step = minStep;
          off = 16;
        }
        let html = from ? `<div class="pmore">+${from}</div>` : '';
        for (let j = from; j < k; j++) html += cardEl(pile[j], j === k - 1 ? 'ptop' + (playable.has('disc:' + d) ? ' can' : '') : '', `style="top:${off + (j - from) * step}px"`, j === k - 1 ? undefined : { strip: 1 });
        return `<div class="pile" data-tgt="disc:${d}" ${k ? `data-src="disc:${d}"` : ''}><div class="hole"></div>${html}</div>`;
      })
      .join(''));
  }

  function handPos(n) {
    const W = L.W;
    // Viele Karten: lieber etwas schmaler als halb verdeckt
    const cw = n > 5 ? Math.min(L.hcw, (W - 2 * L.m - 6) / (1 + (n - 1) * 0.7)) : L.hcw;
    Z.hand.style.setProperty('--cw', cw + 'px');
    const mid = (n - 1) / 2;
    const rs = n > 1 ? Math.min(2, 7 / n) : 0; // Grad je Karte
    const step = n > 1 ? Math.min(cw + 5, (W - 2 * L.m - 6 - cw) / (n - 1)) : 0;
    const x0 = (W - cw - step * (n - 1)) / 2;
    return Array.from({ length: n }, (_, i) => {
      const d = i - mid;
      return { x: x0 + i * step, r: d * rs, y: d * d * (n > 5 ? 0.9 : 1.5) };
    });
  }
  function renderHand(playable) {
    const hand = view.players[0].hand;
    const pos = handPos(hand.length);
    setHTML(Z.hand, hand
      .map((c, i) => `<div class="hc ${playable.has('hand:' + i) ? 'can' : ''}" data-src="hand:${i}" style="left:${pos[i].x}px;--r:${pos[i].r}deg;--y:${pos[i].y}px;z-index:${i + 1}">${cardEl(c, '', '', hand.length > 5 ? { left: 1 } : undefined)}</div>`)
      .join(''));
  }

  function updateButtons() {
    if (Z.tal) {
      const ok = !extra.talismanUsed && !(tal.id === 'zurueck' && !undo.length);
      Z.tal.classList.toggle('used', !!extra.talismanUsed);
      Z.tal.classList.toggle('idle', !ok);
      Z.tal.classList.toggle('active', !!talMode);
    }
  }

  // ---------------------------------------------------------------- Auswahl
  const srcOf = (key) => {
    const [k, a] = key.split(':');
    return k === 'hand' ? { from: 'hand', i: +a } : k === 'stock' ? { from: 'stock', i: 0 } : { from: 'disc', i: +a };
  };
  function movesFrom(key) {
    const s = srcOf(key);
    return legalMoves(g).filter((m) => (m.t === 'play' && m.from === s.from && m.i === s.i) || (m.t === 'discard' && s.from === 'hand' && m.i === s.i));
  }
  const tgtKey = (m) => (m.t === 'play' ? 'casc:' + m.to : 'disc:' + m.to);
  function applySel() {
    $$('.sel', gt).forEach((e) => e.classList.remove('sel'));
    $$('.tg', gt).forEach((e) => e.classList.remove('tg'));
    if (!sel) return;
    const el = srcElByKey(sel);
    if (el) el.classList.add('sel');
    for (const m of movesFrom(sel)) {
      const t = $(`[data-tgt="${tgtKey(m)}"]`, gt);
      if (t) t.classList.add('tg', m.t === 'play' ? 'tg-play' : 'tg-disc');
    }
  }
  function srcElByKey(key) {
    if (key === 'stock') return $('.stock', Z.stock);
    if (key.startsWith('hand')) return $(`.hc[data-src="${key}"]`, Z.hand);
    const p = $(`.pile[data-src="${key}"]`, Z.discs);
    return p ? $('.card.ptop', p) : null;
  }
  function select(key) {
    sel = key;
    sfx('pick');
    haptic(6);
    clearHint();
    applySel();
  }
  function deselect() {
    if (!sel) return;
    sel = null;
    applySel();
  }
  // Ein Doppeltipp spielt, wenn alle erlaubten Kaskaden gleichwertig sind.
  function autoTarget(key) {
    const ms = movesFrom(key).filter((m) => m.t === 'play');
    if (!ms.length) return null;
    const lens = new Set(ms.map((m) => g.cascades[m.to].length));
    if (ms.length > 1 && lens.size > 1) return null;
    const s = srcOf(key);
    const card = s.from === 'hand' ? g.players[0].hand[s.i] : s.from === 'stock' ? top(g.players[0].stock) : top(g.players[0].discards[s.i]);
    let best = ms[0], bs = -1;
    for (const m of ms) {
      const c = g.cascades[m.to];
      const t = c.length ? c[c.length - 1] : -1;
      const sc = t > 0 && card > 0 && t >> 4 === card >> 4 ? runLen(c) : 0;
      if (sc > bs) {
        bs = sc;
        best = m;
      }
    }
    return best;
  }
  function shake(el) {
    if (!el) return;
    el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 300, composite: 'add' });
  }
  function illegal(el) {
    sfx('error');
    haptic(18);
    shake(el);
    if (sel) shake(srcElByKey(sel));
  }

  const canInput = () => alive && !ended && !busy && g.turn === 0 && g.winner === -1 && !(coach && coach.blocking);

  function onTap(src, tgt, el) {
    if (coach && coach.blocking) return;
    if (!alive || ended || g.winner !== -1) return;
    if (g.turn !== 0) return; // während der Gegner zieht: nichts
    if (busy) {
      if (queue.length < 3) queue.push({ src, tgt });
      return;
    }
    if (talMode) return talTap(src, tgt, el);
    if (sel) {
      if (src && src === sel) {
        const m = autoTarget(sel);
        if (m) return userMove(m);
        return deselect();
      }
      if (tgt) {
        const m = movesFrom(sel).find((x) => tgtKey(x) === tgt);
        if (m) return userMove(m);
        if (src && movesFrom(src).length) return select(src);
        return illegal($(`[data-tgt="${tgt}"]`, gt));
      }
      if (src) return movesFrom(src).length ? select(src) : illegal(srcElByKey(src));
      return deselect();
    }
    if (src) {
      const direct = P.S.settings.quick ? autoTarget(src) : null;
      if (direct) return userMove(direct);
      if (movesFrom(src).length) select(src);
      else illegal(srcElByKey(src));
    }
  }

  // ---------------------------------------------------------------- Zeiger (Tippen + Ziehen)
  let pd = null; // { id, x, y, src, tgt, el, drag }
  function keysAt(el) {
    const s = el && el.closest('[data-src]');
    const t = el && el.closest('[data-tgt]');
    return { src: s ? s.dataset.src : null, tgt: t ? t.dataset.tgt : null };
  }
  function onDown(e) {
    if (e.button > 0 || pd) return;
    if (e.target.closest('button, .coach, .peek, .gt-prompt, .spy')) return;
    initAudio();
    const k = keysAt(e.target);
    pd = { id: e.pointerId, x: e.clientX, y: e.clientY, ...k, el: e.target, drag: null, t: performance.now() };
  }
  function onMove(e) {
    if (!pd || e.pointerId !== pd.id) return;
    const dx = e.clientX - pd.x, dy = e.clientY - pd.y;
    if (!pd.drag) {
      if (Math.hypot(dx, dy) < 8 || !pd.src || !canInput() || talMode) return;
      if (!movesFrom(pd.src).length) return;
      startDrag(e);
    }
    if (pd.drag) moveDrag(e);
  }
  function onUp(e) {
    if (!pd || e.pointerId !== pd.id) return;
    const p = pd;
    pd = null;
    if (p.drag) return endDrag(p, e);
    onTap(p.src, p.tgt, p.el);
  }
  function onCancel(e) {
    if (!pd || e.pointerId !== pd.id) return;
    const p = pd;
    pd = null;
    if (p.drag) springBack(p.drag);
  }

  function startDrag(e) {
    const srcEl = srcElByKey(pd.src);
    if (!srcEl) return;
    const card = srcEl.classList.contains('card') ? srcEl : $('.card', srcEl);
    const r = card.getBoundingClientRect();
    const b = gt.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'drag-card';
    el.innerHTML = card.outerHTML;
    Object.assign(el.style, { left: r.left - b.left + 'px', top: r.top - b.top + 'px', width: r.width + 'px', '--cw': r.width + 'px' });
    fx.appendChild(el);
    card.classList.add('ghosted');
    sel = pd.src;
    applySel();
    sfx('pick');
    haptic(6);
    clearHint();
    pd.drag = { el, card, r, ox: pd.x - r.left, oy: pd.y - r.top, lx: e.clientX, vx: 0, over: null, b };
  }
  function moveDrag(e) {
    const d = pd.drag;
    const x = e.clientX - pd.x, y = e.clientY - pd.y;
    d.vx = d.vx * 0.7 + (e.clientX - d.lx) * 0.3;
    d.lx = e.clientX;
    const rot = clamp(d.vx * 1.2, -14, 14);
    d.el.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg) scale(1.08)`;
    // Ziel unter der Kartenmitte (etwas über dem Finger)
    const cx = e.clientX, cy = e.clientY - d.r.height * 0.25;
    const hit = document.elementFromPoint(cx, cy);
    const t = hit && hit.closest('[data-tgt]');
    const key = t ? t.dataset.tgt : null;
    if (key !== d.over) {
      if (d.overEl) d.overEl.classList.remove('hover');
      d.over = key;
      d.overEl = t && t.classList.contains('tg') ? t : null;
      if (d.overEl) {
        d.overEl.classList.add('hover');
        haptic(4);
      }
    }
  }
  function endDrag(p, e) {
    const d = p.drag;
    if (d.overEl) d.overEl.classList.remove('hover');
    const m = d.over ? movesFrom(p.src).find((x) => tgtKey(x) === d.over) : null;
    if (m) {
      const rect = d.el.firstElementChild.getBoundingClientRect();
      d.el.remove();
      d.card.classList.remove('ghosted');
      userMove(m, rect);
      return;
    }
    if (d.over) illegal($(`[data-tgt="${d.over}"]`, gt));
    springBack(d);
    sel = null;
    applySel();
  }
  function springBack(d) {
    const cur = getComputedStyle(d.el).transform;
    const a = d.el.animate([{ transform: cur === 'none' ? 'none' : cur }, { transform: 'translate(0,0) rotate(0) scale(1)' }], { duration: 300, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'forwards' });
    done(a, 300).then(() => {
      d.el.remove();
      d.card.classList.remove('ghosted');
    });
  }

  gt.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);

  // ---------------------------------------------------------------- Flug-Animationen (FLIP)
  function rel(r) {
    const b = gt.getBoundingClientRect();
    return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
  }
  async function fly(html, from, toEl, { dur = 280, arc = 0.22, rot = 0, cls = '', toRect = null } = {}) {
    const to = toRect || toEl.getBoundingClientRect();
    const a = rel(from), z = rel(to);
    if (!z.w || !a.w) return;
    const el = document.createElement('div');
    el.className = 'fly ' + cls;
    el.innerHTML = html;
    Object.assign(el.style, { left: z.x + 'px', top: z.y + 'px', width: z.w + 'px', height: z.h + 'px', '--cw': z.w + 'px' });
    fx.appendChild(el);
    if (toEl) toEl.style.visibility = 'hidden';
    const sx = a.w / z.w, sy = a.h / z.h;
    const dx = a.x - z.x, dy = a.y - z.y;
    const lift = Math.min(80, Math.hypot(dx, dy) * arc);
    const anim = el.animate(
      [
        { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy}) rotate(${rot}deg)` },
        { transform: `translate(${dx * 0.42}px,${dy * 0.42 - lift}px) scale(${((sx + 1) / 2) * 1.1}) rotate(${rot * 0.4}deg)`, offset: 0.5 },
        { transform: 'translate(0,-3px) scale(1.07)', offset: 0.84 },
        { transform: 'none' },
      ],
      { duration: T(dur), easing: 'cubic-bezier(.33,.75,.42,1)' }
    );
    await done(anim, T(dur));
    if (toEl) toEl.style.visibility = '';
    el.remove();
  }
  function hop(el) {
    if (!el) return;
    el.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-7px) scale(1.06, .97)', offset: 0.35 }, { transform: 'translateY(0) scale(.98, 1.03)', offset: 0.7 }, { transform: 'none' }], { duration: T(260), easing: 'ease-out' });
  }
  function handRects() {
    return $$('.hc', Z.hand).map((e) => e.getBoundingClientRect());
  }
  function flipHand(before, map) {
    $$('.hc', Z.hand).forEach((e, k) => {
      const o = map(k);
      const r0 = o != null ? before[o] : null;
      if (!r0) return;
      const r1 = e.getBoundingClientRect();
      const dx = r0.left - r1.left, dy = r0.top - r1.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      e.firstElementChild.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: T(240), easing: 'cubic-bezier(.22,1,.36,1)' });
    });
  }
  function confetti(rect, colors, n = 26, power = 1) {
    const r = rel(rect);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i');
      c.className = 'conf' + (i % 3 === 0 ? ' round' : '');
      c.style.left = cx + 'px';
      c.style.top = cy + 'px';
      c.style.background = colors[i % colors.length];
      fx.appendChild(c);
      const ang = Math.random() * Math.PI * 2;
      const dist = (40 + Math.random() * 90) * power;
      const tx = Math.cos(ang) * dist, ty = Math.sin(ang) * dist * 0.8 - 30 * power;
      const a = c.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.4) rotate(0)', opacity: 1 },
          { transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) rotate(${Math.random() * 540}deg) scale(1)`, opacity: 1, offset: 0.55 },
          { transform: `translate(calc(-50% + ${tx * 1.15}px), calc(-50% + ${ty + 70 * power}px)) rotate(${Math.random() * 720}deg) scale(.8)`, opacity: 0 },
        ],
        { duration: T(800 + Math.random() * 500), easing: 'cubic-bezier(.2,.8,.4,1)' }
      );
      done(a, T(1400)).then(() => c.remove());
    }
  }
  function stampede(y, color) {
    const el = document.createElement('div');
    el.className = 'stampede';
    el.innerHTML = `<div class="run">${dinoSVG({ species: 'raptor', color, mood: 'cheer' })}</div><div class="run r2">${dinoSVG({ species: 'rex', color: '#FFD84A', mood: 'happy' })}</div>`;
    el.style.top = y + 'px';
    fx.appendChild(el);
    const a = el.animate([{ transform: `translateX(-90px)` }, { transform: `translateX(${L.W + 40}px)` }], { duration: T(1100), easing: 'linear' });
    done(a, T(1100)).then(() => el.remove());
  }
  function ribbon(rect, text, color) {
    const r = rel(rect);
    const el = document.createElement('div');
    el.className = 'ribbon';
    el.style.setProperty('--c', color);
    el.textContent = text;
    el.style.top = r.y + r.h * 0.4 + 'px';
    fx.appendChild(el);
    const half = el.offsetWidth / 2 + 8;
    el.style.left = clamp(r.x + r.w / 2, half, L.W - half) + 'px';
    const a = el.animate(
      [
        { transform: 'translate(-50%,0) scale(.4) rotate(-6deg)', opacity: 0 },
        { transform: 'translate(-50%,-14px) scale(1.12) rotate(-3deg)', opacity: 1, offset: 0.22 },
        { transform: 'translate(-50%,-24px) scale(1) rotate(-3deg)', opacity: 1, offset: 0.75 },
        { transform: 'translate(-50%,-44px) scale(.95) rotate(-3deg)', opacity: 0 },
      ],
      { duration: T(1300), easing: 'ease-out' }
    );
    done(a, T(1300)).then(() => el.remove());
  }

  // ---------------------------------------------------------------- Gegner-Maskottchen
  let moodTimer = 0;
  function mood(m, ms = 1600) {
    Z.face.innerHTML = dinoSVG({ species: opp.species, color: opp.color, accessory: opp.accessory, mood: m, skeleton: deck === 'museum' && opp.boss });
    Z.face.classList.remove('bump');
    void Z.face.offsetWidth;
    Z.face.classList.add('bump');
    clearTimeout(moodTimer);
    if (ms && m !== 'happy') moodTimer = later(() => mood(view.turn === 1 && busy ? 'think' : 'happy', 0), T(ms));
  }
  let bubbleTimer = 0;
  function say(text, ms = 2600) {
    if (!text) return;
    Z.bubble.innerHTML = `<p>${esc(text)}</p>`;
    Z.bubble.classList.remove('show', 'dots');
    void Z.bubble.offsetWidth;
    Z.bubble.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = later(() => Z.bubble.classList.remove('show'), ms);
  }
  function thinking(on) {
    if (on) {
      Z.bubble.innerHTML = `<p><span class="dots"><i></i><i></i><i></i></span></p>`;
      Z.bubble.classList.add('show', 'dots');
    } else if (Z.bubble.classList.contains('dots')) Z.bubble.classList.remove('show', 'dots');
  }
  function quote(kind, chance = 0.6) {
    if (view.turnCount - lastQuoteTurn < 3 || Math.random() > chance) return false;
    lastQuoteTurn = view.turnCount;
    say(pick(opp.quotes && opp.quotes[kind]));
    return true;
  }

  // ---------------------------------------------------------------- Ereignisse abspielen
  function srcEl(p, from, i) {
    if (p === 0) {
      if (from === 'hand') return $(`.hc[data-src="hand:${i}"] .card`, Z.hand);
      if (from === 'stock') return $('.stock .card.top', Z.stock);
      const pile = $(`.pile[data-tgt="disc:${i}"]`, Z.discs);
      return pile && $$('.card', pile).pop();
    }
    if (from === 'hand') return null;
    if (from === 'stock') return $('.mini.top', Z.ostock);
    const f = $(`.ofan[data-o="disc:${i}"]`, Z.odiscs);
    return f && $$('.mini', f).pop();
  }
  const rectOf = (el) => (el ? el.getBoundingClientRect() : null);

  async function evPlay(e, fromRect) {
    const pl = view.players[e.p];
    const sEl = srcEl(e.p, e.from, e.i);
    const fr = fromRect || rectOf(sEl) || pawRect();
    const before = e.p === 0 && e.from === 'hand' ? handRects() : null;
    if (e.from === 'stock') pl.stock.pop();
    else if (e.from === 'hand') pl.hand.splice(e.i, 1);
    else pl.discards[e.i].pop();
    view.cascades[e.to].push(e.card);
    view.chain = e.chain;
    render();
    if (before) flipHand(before, (k) => (k < e.i ? k : k + 1));
    const tgt = $(`.casc[data-tgt="casc:${e.to}"] .card.ctop`, Z.casc);
    if (e.card === COMET) sfx('comet');
    else if (e.from === 'stock') sfx('treasure');
    sfx('place', e.chain);
    if (fr && tgt) await fly(cardSVGwrap(e.card, e.card === COMET ? { as: e.as } : undefined), fr, tgt, { dur: e.from === 'stock' ? 320 : 270, rot: e.p === 0 ? -6 : 6 });
    hop(tgt);
    if (e.p === 0) haptic(8);
    renderChain(true);
    if (e.p === 0 && [5, 8, 12].includes(e.chain)) {
      sfx('roar');
      mood('wow');
      const cr = Z.chain.getBoundingClientRect();
      confetti(cr, ['#F7B500', '#FF6F61', '#4AA8F0', '#9B6DDE', '#3DBB78'], 14 + e.chain, 0.7);
      Z.chain.animate([{ transform: 'scale(1.7) rotate(-6deg)' }, { transform: 'none' }], { duration: T(500), easing: 'cubic-bezier(.34,1.56,.64,1)' });
      if (e.chain >= 8) quote('bad', 0.8);
    }
    if (e.p === 1 && e.from === 'stock') {
      mood('cheer');
      quote('good', 0.45);
    }
    if (e.p === 0 && e.from === 'stock') {
      mood(e.chain >= 3 ? 'wow' : 'sad', 1400);
    }
  }
  const cardSVGwrap = (c, o) => `<div class="card">${cardSVG(c, deck, o)}</div>`;

  async function evComplete(e) {
    const casc = $(`.casc[data-tgt="casc:${e.to}"]`, Z.casc);
    const slot = casc && $('.slot', casc);
    const color = e.domColor >= 0 ? D.colors[e.domColor].main : '#F7B500';
    sfx('cascade');
    if (slot) {
      const r = slot.getBoundingClientRect();
      confetti(r, [color, color, '#FFFFFF', world0.glow, '#FFD84A'], 34, 1.1);
      stampede(rel(r).y + r.height * 0.25, color);
      await devHold('complete');
      const a = slot.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-10px) scale(1.18)', opacity: 1, offset: 0.3 }, { transform: 'translateY(-36px) scale(.6) rotate(8deg)', opacity: 0 }], { duration: T(460), easing: 'ease-in' });
      await done(a, T(460));
    }
    view.cascades[e.to] = [];
    view.recycleN += e.cards.length;
    render();
    const ns = $(`.casc[data-tgt="casc:${e.to}"] .slot`, Z.casc);
    if (ns) ns.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: T(300), easing: 'cubic-bezier(.34,1.56,.64,1)' });
    if (e.p === 0) {
      mood('wow');
      quote('bad', 0.7);
    } else {
      mood('cheer');
      quote('good', 0.6);
    }
  }
  function evReveal(e) {
    const el = e.p === 0 ? $('.stock .card.top', Z.stock) : $('.mini.top', Z.ostock);
    if (el) el.animate([{ transform: 'perspective(400px) rotateY(90deg) scale(1.05)' }, { transform: 'perspective(400px) rotateY(0) scale(1.08)', offset: 0.6 }, { transform: 'none' }], { duration: T(340), easing: 'ease-out' });
  }
  async function evFarblauf(e) {
    const casc = $(`.casc[data-tgt="casc:${e.to}"] .slot`, Z.casc);
    sfx('farblauf');
    if (casc) {
      const r = casc.getBoundingClientRect();
      ribbon(r, e.p === 0 ? 'Lauf! +1 Karte' : 'Lauf für ' + opp.name, D.colors[e.color].main);
      confetti(r, [D.colors[e.color].main, D.colors[e.color].light, '#fff'], 16, 0.6);
      await devHold('farblauf');
    }
    if (e.p === 0) mood('wow', 1200);
    await wait(T(260));
  }
  async function evDraw(e) {
    const pl = view.players[e.p];
    const from = deckRect();
    view.drawN -= e.cards.length;
    if (e.p === 0) {
      const before = handRects();
      const n0 = pl.hand.length;
      pl.hand.push(...e.cards);
      render();
      flipHand(before, (k) => (k < n0 ? k : null));
      const els = $$('.hc', Z.hand).slice(n0);
      els.forEach((x) => (x.style.visibility = 'hidden'));
      await Promise.all(
        els.map(async (x, j) => {
          await wait(T(j * 70));
          if (!alive) return;
          x.style.visibility = '';
          sfx('draw');
          const c = x.firstElementChild;
          await fly(backEl(), from, c, { dur: 260, arc: 0.12, rot: -10 });
          c.animate([{ transform: 'perspective(500px) rotateY(80deg)' }, { transform: 'none' }], { duration: T(180), easing: 'ease-out' });
        })
      );
    } else {
      pl.hand.push(...e.cards);
      render();
      const to = pawRect();
      const n = Math.min(3, e.cards.length);
      const jobs = [];
      for (let j = 0; j < n; j++) jobs.push(wait(T(j * 60)).then(() => alive && fly(backEl(), from, null, { dur: 260, toRect: to, arc: 0.1 })));
      await Promise.all(jobs);
    }
  }
  async function evDiscard(e, fromRect) {
    const pl = view.players[e.p];
    const sEl = srcEl(e.p, 'hand', e.i);
    const fr = fromRect || rectOf(sEl) || pawRect();
    const before = e.p === 0 ? handRects() : null;
    pl.hand.splice(e.i, 1);
    pl.discards[e.to].push(e.card);
    render();
    if (before) flipHand(before, (k) => (k < e.i ? k : k + 1));
    const tgt = e.p === 0 ? $$(`.pile[data-tgt="disc:${e.to}"] .card`, Z.discs).pop() : $(`.ofan[data-o="disc:${e.to}"] .mini`, Z.odiscs);
    sfx('discard');
    if (fr && tgt) await fly(e.p === 0 ? cardSVGwrap(e.card) : mini(e.card), fr, tgt, { dur: 260, rot: e.p === 0 ? 8 : -8 });
    hop(tgt);
  }
  async function evTurn(e) {
    view.turn = e.p;
    view.chain = 0;
    view.turnCount++;
    render();
    if (e.p === 0) {
      undo = [];
      updateButtons();
      sfx('turn');
      Z.hand.classList.remove('rise');
      void Z.hand.offsetWidth;
      Z.hand.classList.add('rise');
      const tl = $('.tl', Z.turn);
      if (tl) tl.animate([{ transform: 'scale(.7)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.6 }, { transform: 'none' }], { duration: T(360), easing: 'ease-out' });
    }
  }

  async function playEvents(ev, opt = {}) {
    for (const e of ev) {
      if (!alive) return;
      switch (e.e) {
        case 'play':
          await evPlay(e, opt.fromRect);
          opt.fromRect = null;
          break;
        case 'complete':
          await evComplete(e);
          break;
        case 'reveal':
          evReveal(e);
          break;
        case 'farblauf':
          await evFarblauf(e);
          break;
        case 'draw':
          await evDraw(e);
          break;
        case 'discard':
          await evDiscard(e, opt.fromRect);
          opt.fromRect = null;
          break;
        case 'turn':
          await evTurn(e);
          break;
        case 'reshuffle':
          view.drawN += view.recycleN;
          view.recycleN = 0;
          render();
          break;
        case 'win':
          view.winner = e.p;
          break;
        case 'pass':
          break;
        case 'peek':
          showPeek(e.cards);
          break;
        case 'shift': {
          const pl = view.players[e.p];
          const fr = rectOf(srcEl(0, 'disc', e.from));
          pl.discards[e.from].pop();
          pl.discards[e.to].push(e.card);
          render();
          const tgt = $$(`.pile[data-tgt="disc:${e.to}"] .card`, Z.discs).pop();
          sfx('pick');
          if (fr && tgt) await fly(cardSVGwrap(e.card), fr, tgt, { dur: 300 });
          hop(tgt);
          break;
        }
        case 'wind': {
          const pl = view.players[e.p];
          const els = $$('.hc .card', Z.hand);
          const to = deckRect();
          sfx('comet');
          await Promise.all(
            els.map(async (x, j) => {
              await wait(T(j * 45));
              const r = x.getBoundingClientRect();
              x.style.visibility = 'hidden';
              await fly(backEl(), r, null, { dur: 260, toRect: to, rot: 20 });
            })
          );
          view.recycleN += pl.hand.length;
          pl.hand = [];
          render();
          break;
        }
        case 'cometize': {
          view.players[e.p].hand[e.i] = COMET;
          render();
          const c = $(`.hc[data-src="hand:${e.i}"] .card`, Z.hand);
          sfx('comet');
          if (c) {
            c.animate([{ transform: 'perspective(500px) rotateY(90deg) scale(1.1)' }, { transform: 'perspective(500px) rotateY(0) scale(1.15)', offset: 0.6 }, { transform: 'none' }], { duration: T(520), easing: 'ease-out' });
            confetti(c.getBoundingClientRect(), D.comet.tail, 18, 0.6);
          }
          await wait(T(300));
          break;
        }
      }
    }
  }

  // Selbstkontrolle: Anzeige == Spielstand?
  function sameAsGame() {
    const a = view, b = g;
    const eq = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
    if (a.turn !== b.turn || a.chain !== b.chain || a.drawN !== b.draw.length) return false;
    for (let i = 0; i < b.cascades.length; i++) if (!eq(a.cascades[i], b.cascades[i])) return false;
    for (let p = 0; p < b.players.length; p++) {
      const x = a.players[p], y = b.players[p];
      if (!eq(x.stock, y.stock) || !eq(x.hand, y.hand)) return false;
      for (let d = 0; d < y.discards.length; d++) if (!eq(x.discards[d], y.discards[d])) return false;
    }
    return true;
  }
  function syncView() {
    const ok = sameAsGame();
    if (!ok) console.warn('Kaskade: Anzeige wich vom Spielstand ab, neu aufgebaut.');
    view = mkView(g);
    if (!ok) render();
    else updateButtons();
  }

  function persist() {
    extra.ai = aiR.rng;
    P.S.current = { match, g, extra };
    P.save();
  }
  function trackDeficit() {
    const d = g.players[0].stock.length - g.players[1].stock.length;
    if (d > (extra.maxDeficit || 0)) extra.maxDeficit = d;
  }

  // ---------------------------------------------------------------- Züge
  async function runMove(m, fromRect) {
    const p = g.turn;
    if (p === 0) undo.push(clone(g));
    let ev;
    try {
      ev = applyMove(g, m);
    } catch (err) {
      console.error('Kaskade: Zug abgelehnt', m, err);
      if (p === 0) undo.pop();
      view = mkView(g);
      render();
      return false;
    }
    trackDeficit();
    if (g.winner === -1) persist();
    await playEvents(ev, { fromRect });
    if (!alive) return true;
    syncView();
    return true;
  }

  async function userMove(m, fromRect) {
    if (!canInput()) return;
    if (m.t === 'discard' && P.S.settings.confirmDiscard) {
      const ok = await modal({ title: 'Zug beenden?', html: '<p>Mit dieser Ablage endet dein Zug.</p>', buttons: [{ label: 'Ja, ablegen', cls: 'primary', value: true }, { label: 'Doch nicht', value: false }] });
      if (!ok) return;
    }
    sel = null;
    clearHint();
    closeCoachSoft();
    busy = true;
    await runMove(m, fromRect);
    busy = false;
    if (!alive) return;
    await afterMove();
  }

  async function afterMove() {
    if (g.winner !== -1) return endMatch();
    if (g.turn === 1) {
      queue.length = 0;
      return oppTurn();
    }
    render();
    checkCoach();
    // gepufferte Eingaben abarbeiten
    while (queue.length && canInput()) {
      const q = queue.shift();
      onTap(q.src, q.tgt, null);
      if (busy) break;
    }
  }

  let coachWait = null;
  async function oppTurn() {
    if (!alive || ended) return;
    busy = true;
    render();
    if (coachWait) await coachWait;
    let guard = 0;
    while (alive && g.turn === 1 && g.winner === -1 && guard++ < 60) {
      mood('think', 0);
      thinking(true);
      await paint();
      await devHold('think');
      const t0 = performance.now();
      let moves;
      try {
        moves = chooseMoves(g, { ...match.ai, r: aiR, budgetMs: 200 });
      } catch (err) {
        console.error('Kaskade: KI-Fehler', err);
        moves = [];
      }
      const pause = clamp(500 - (performance.now() - t0), 150, 700);
      await wait(T(guard === 1 ? pause + 150 : pause * 0.6));
      thinking(false);
      if (!alive) return;
      while (menuOpen && alive) await wait(120); // Pause: Gegner wartet
      if (!moves || !moves.length) moves = [fallbackMove()];
      let applied = 0;
      for (const m of moves) {
        if (!alive || g.turn !== 1 || g.winner !== -1) break;
        const lm = legalMoves(g);
        if (!lm.some((x) => x.t === m.t && x.from === m.from && x.i === m.i && x.to === m.to)) break;
        while (menuOpen && alive) await wait(120);
        mood('happy', 0);
        await runMove(m);
        applied++;
        if (g.turn === 1 && g.winner === -1) await wait(T(200));
      }
      if (!applied && alive && g.turn === 1 && g.winner === -1) await runMove(fallbackMove());
    }
    busy = false;
    if (!alive) return;
    if (g.winner !== -1) return endMatch();
    mood('happy', 0);
    persist();
    render();
    checkCoach();
  }
  function fallbackMove() {
    const lm = legalMoves(g);
    return lm.find((m) => m.t === 'play') || lm.find((m) => m.t === 'discard') || lm[0];
  }

  // ---------------------------------------------------------------- Ende
  async function endMatch(giveUp = false) {
    if (ended) return;
    ended = true;
    busy = true;
    clearHint();
    closeCoach();
    const won = g.winner === 0;
    if (!P.S.tutorialDone) P.S.tutorialDone = true;
    const banner = h(`<div class="endban ${won ? 'won' : 'lost'}"><div class="ed">${dinoSVG({ ...P.S.avatar, mood: won ? 'cheer' : 'happy' })}</div><b>${won ? 'Gewonnen!' : giveUp ? 'Aufgegeben' : 'Knapp daneben'}</b></div>`);
    if (!giveUp) {
      if (won) {
        sfx('win');
        mood('sad', 0);
        const r = gt.getBoundingClientRect();
        confetti({ left: r.left, top: r.top + r.height * 0.3, width: r.width, height: 10 }, ['#F7B500', '#FF6F61', '#4AA8F0', '#9B6DDE', '#3DBB78', '#fff'], 60, 2);
        later(() => confetti({ left: r.left, top: r.top + r.height * 0.5, width: r.width, height: 10 }, ['#F7B500', '#FF6F61', '#4AA8F0', '#9B6DDE', '#3DBB78'], 40, 1.6), T(350));
      } else {
        sfx('lose');
        mood('cheer', 0);
        say(pick(opp.quotes && opp.quotes.win), 3000);
      }
      fx.appendChild(banner);
      await devHold('end');
      await wait(T(1700));
    }
    if (!alive) return;
    const res = P.finishMatch(match, g, { talismanUsed: !!extra.talismanUsed, hintsUsed: extra.hintsUsed || 0, maxDeficit: extra.maxDeficit || 0 });
    go('result', { match, res, g });
  }

  // ---------------------------------------------------------------- Tipp
  function clearHint() {
    clearTimeout(hintTimer);
    $$('.hinted', gt).forEach((e) => e.classList.remove('hinted'));
  }
  async function doHint() {
    if (!canInput() || talMode) return shake(Z.hint);
    Z.hint.classList.add('busy');
    await paint();
    let m;
    try {
      m = hint(g);
    } catch (err) {
      console.error(err);
    }
    Z.hint.classList.remove('busy');
    if (!m || !alive) return;
    extra.hintsUsed = (extra.hintsUsed || 0) + 1;
    persist();
    sel = null;
    applySel();
    clearHint();
    if (m.t === 'pass') {
      const pb = $('.pass-btn', Z.turn);
      if (pb) pb.classList.add('hinted');
    } else {
      const sk = m.t === 'discard' ? 'hand:' + m.i : m.from === 'hand' ? 'hand:' + m.i : m.from === 'stock' ? 'stock' : 'disc:' + m.i;
      const s = srcElByKey(sk);
      const t = $(`[data-tgt="${tgtKey(m)}"]`, gt);
      if (s) s.classList.add('hinted');
      if (t) t.classList.add('hinted');
    }
    hintTimer = later(clearHint, 3200);
  }

  // ---------------------------------------------------------------- Talismane
  function prompt(text, buttons = [{ label: 'Abbrechen', value: 'cancel' }]) {
    Z.prompt.innerHTML = `<div class="pbox"><span class="pi">${tal ? icon(tal.icon) : ''}</span><p>${esc(text)}</p><div class="pb"></div></div>`;
    const pb = $('.pb', Z.prompt);
    for (const b of buttons) pb.appendChild(tap(h(`<button class="btn small ${b.cls || ''}">${esc(b.label)}</button>`), () => onPrompt(b.value)));
    Z.prompt.classList.add('show');
  }
  function closePrompt() {
    Z.prompt.classList.remove('show');
    Z.prompt.innerHTML = '';
  }
  function onPrompt(v) {
    if (v === 'cancel') {
      talMode = null;
      closePrompt();
      $$('.tg', gt).forEach((e) => e.classList.remove('tg', 'tg-disc', 'tg-play'));
      render();
      return;
    }
    if (v === 'wind') return talDo('wind', {});
  }
  function markTargets(keys) {
    $$('.tg', gt).forEach((e) => e.classList.remove('tg', 'tg-disc', 'tg-play'));
    for (const k of keys) {
      const el = k.startsWith('hand') ? $(`.hc[data-src="${k}"]`, Z.hand) : $(`[data-tgt="${k}"]`, gt);
      if (el) el.classList.add('tg', 'tg-disc');
    }
  }
  function onTalisman() {
    if (!tal) return;
    if (extra.talismanUsed) {
      sfx('error');
      shake(Z.tal);
      toastIn('Dein Talisman ist für diese Partie verbraucht.');
      return;
    }
    if (!canInput()) return shake(Z.tal);
    if (talMode) return onPrompt('cancel');
    sel = null;
    applySel();
    clearHint();
    const me = g.players[0];
    const id = tal.id;
    if (id === 'blick') return talDo('blick', {});
    if (id === 'zurueck') {
      if (!undo.length) {
        sfx('error');
        shake(Z.tal);
        toastIn('Zurück geht erst, wenn du in diesem Zug schon etwas gespielt hast.');
        return;
      }
      return talUndo();
    }
    if (id === 'wind') {
      talMode = { id, step: 0 };
      prompt('Frischer Wind: Deine Hand kommt weg und du ziehst neu.', [{ label: 'Los!', cls: 'primary', value: 'wind' }, { label: 'Abbrechen', value: 'cancel' }]);
    } else if (id === 'umschichten') {
      const from = me.discards.map((d, i) => (d.length ? 'disc:' + i : null)).filter(Boolean);
      if (!from.length) {
        sfx('error');
        toastIn('Deine Ablagen sind noch leer.');
        return;
      }
      talMode = { id, step: 0 };
      prompt('Umschichten: Tippe die Ablage, von der du die oberste Karte nimmst.');
      markTargets(from);
    } else if (id === 'schweif') {
      const ks = me.hand.map((c, i) => (c !== COMET ? 'hand:' + i : null)).filter(Boolean);
      if (!ks.length) {
        sfx('error');
        toastIn('Keine passende Handkarte.');
        return;
      }
      talMode = { id, step: 0 };
      prompt('Kometenschweif: Tippe die Handkarte, die zum Kometen wird.');
      markTargets(ks);
    }
    updateButtons();
    sfx('pick');
  }
  function talTap(src, tgt) {
    const me = g.players[0];
    const m = talMode;
    if (m.id === 'umschichten') {
      const key = tgt && tgt.startsWith('disc') ? tgt : null;
      if (!key) return sfx('error');
      const d = +key.split(':')[1];
      if (m.step === 0) {
        if (!me.discards[d].length) return illegal($(`[data-tgt="${key}"]`, gt));
        m.from = d;
        m.step = 1;
        sfx('pick');
        prompt('Und jetzt die Ablage, auf die sie kommt.');
        markTargets(me.discards.map((_, i) => (i !== d ? 'disc:' + i : null)).filter(Boolean));
        const fe = $(`.pile[data-tgt="${key}"] .card.ptop`, Z.discs);
        if (fe) fe.classList.add('sel');
        return;
      }
      if (d === m.from) return onPrompt('cancel');
      return talDo('umschichten', { from: m.from, to: d });
    }
    if (m.id === 'schweif') {
      if (!src || !src.startsWith('hand')) return sfx('error');
      const i = +src.split(':')[1];
      if (me.hand[i] === COMET) return illegal(srcElByKey(src));
      return talDo('schweif', { i });
    }
  }
  async function talDo(id, args) {
    let ev;
    try {
      ev = useTalisman(g, id, args);
    } catch (err) {
      sfx('error');
      toastIn(err.message || 'Das geht gerade nicht.');
      return;
    }
    talMode = null;
    closePrompt();
    extra.talismanUsed = true;
    persist();
    busy = true;
    updateButtons();
    Z.tal.animate([{ transform: 'scale(1.3) rotate(-12deg)' }, { transform: 'none' }], { duration: 400, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    await playEvents(ev);
    busy = false;
    if (!alive) return;
    syncView();
    render();
    if (id !== 'blick') persist();
  }
  async function talUndo() {
    const snap = undo.pop();
    extra.talismanUsed = true;
    undo = [];
    g = snap;
    persist();
    sfx('pick');
    // Karten "zurückspulen": kurz ausblenden, neuer Stand ploppt auf
    gt.classList.add('rewind');
    await wait(T(180));
    view = mkView(g);
    render();
    gt.classList.remove('rewind');
    toastIn('Zug zurückgenommen.');
  }
  function showPeek(cards) {
    const st = $('.stock', Z.stock);
    const el = h(`<div class="peek"><p>Als Nächstes im Schatz</p><div class="pk">${cards.length ? cards.map((c) => cardEl(c)).join('') : '<span>Keine weiteren Karten</span>'}</div><small>Tippen zum Schließen</small></div>`);
    fx.appendChild(el);
    if (st) {
      const r = rel(st.getBoundingClientRect());
      el.style.left = clamp(r.x - 8, 8, L.W - 238) + 'px';
      el.style.top = Math.max(8, r.y - 150) + 'px';
    }
    sfx('unlock');
    const close = () => {
      if (!el.isConnected) return;
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    };
    el.addEventListener('pointerdown', close);
    later(close, 5200);
  }
  // Alle offenen Karten des Gegners, gefächert (auf dem Tisch liegt nur die jeweils oberste).
  function spy() {
    const o = g.players[1];
    const el = h(`<div class="spy"><p>Ablagen von ${esc(opp.name)}</p><div class="spy-row">${o.discards
      .map((d) => `<div class="spy-col">${d.length ? d.slice(-9).map((c, i, a) => `<div class="card" style="--i:${i}">${cardSVG(c, deck, i === a.length - 1 ? { mini: 1 } : { strip: 1 })}</div>`).join('') : '<span class="hole"></span>'}</div>`)
      .join('')}</div></div>`);
    $$('.spy', fx).forEach((x) => x.remove());
    fx.appendChild(el);
    const close = () => el.remove();
    setTimeout(() => window.addEventListener('pointerdown', close, { once: true }), 0);
  }
  function toastIn(text, ms = 2000) {
    const t = h(`<div class="gt-toast">${esc(text)}</div>`);
    fx.appendChild(t);
    later(() => {
      t.classList.add('out');
      later(() => t.remove(), 260);
    }, ms);
  }

  // ---------------------------------------------------------------- Menü
  let menuOpen = false;
  async function openMenu() {
    menuOpen = true;
    try {
      await menu();
    } finally {
      menuOpen = false;
    }
  }
  async function menu() {
    const special = match.note ? `<p class="rules-note">${icon('info')}<span>${esc(match.note.trim())}</span></p>` : '';
    const v = await modal({
      title: 'Pause',
      html: `<p>${esc(match.title || 'Freies Spiel')} gegen ${esc(opp.name)}</p>${special}`,
      buttons: [
        { label: 'Weiterspielen', cls: 'primary', value: 'resume' },
        { label: 'Regeln ansehen', value: 'rules' },
        { label: P.S.settings.sound ? 'Ton ausschalten' : 'Ton einschalten', value: 'sound' },
        { label: 'Später weiterspielen', value: 'later' },
        { label: 'Partie aufgeben', cls: 'ghost danger', value: 'quit' },
      ],
    });
    if (!alive) return;
    if (v === 'rules') {
      await modal({
        title: 'So geht’s',
        html: `<ul class="rules"><li>Leere als Erste deinen <b>Schatz</b>, den Stapel mit der Zahl dran.</li><li>In der Mitte geht es immer der Reihe nach von 1 bis 12.</li><li>Ein <b>Komet</b> passt auf jede Zahl.</li><li>Legst du eine Handkarte auf eine deiner Ablagen, ist dein Zug vorbei.</li>${cfg.farblauf ? `<li>Jede ${cfg.farblauf}. Karte in einem Zug schenkt dir eine <b>Bonuskarte</b>.</li>` : ''}</ul>`,
        buttons: [{ label: 'Alles klar', cls: 'primary', value: true }],
      });
      return alive && menu();
    }
    if (v === 'sound') {
      P.setSetting('sound', !P.S.settings.sound);
      setSound(P.S.settings.sound);
      return menu();
    }
    if (v === 'later') return go('home');
    if (v === 'quit') {
      const ok = await modal({ title: 'Wirklich aufgeben?', html: '<p>Die Partie zählt dann als verloren.</p>', buttons: [{ label: 'Weiterspielen', cls: 'primary', value: false }, { label: 'Ja, aufgeben', cls: 'ghost danger', value: true }] });
      if (ok && alive && !ended) {
        g.winner = 1;
        endMatch(true);
      }
    }
  }

  // ---------------------------------------------------------------- Lern-Hinweise
  const coachDone = new Set(extra.coach || []);
  function focusEl(f) {
    switch (f) {
      case 'goal':
      case 'treasure':
        return $('.stock', Z.stock) || Z.stock;
      case 'cascades':
        return Z.casc;
      case 'hand':
        return Z.hand;
      case 'discards':
        return Z.discs;
      case 'comet': {
        const c = $('.card[data-card="0"]', Z.hand) || $('.stock .card[data-card="0"]', Z.stock);
        return c || Z.hand;
      }
      case 'chain':
        return Z.chain;
      case 'farblauf':
        return Z.chain.classList.contains('on') ? Z.chain : Z.casc;
      case 'talisman':
        return Z.tal;
    }
    return null;
  }
  function coachText(step) {
    let text = step.text;
    if (step.focus === 'hand') text = `Du hast ${cfg.hand} Handkarten. Spielst du alle aus, ziehst du sofort ${cfg.hand} neue.`;
    if (step.focus === 'discards') text = `Mit einer Handkarte auf eine deiner ${cfg.discards} Ablagen beendest du den Zug. Sortiere sie gut!`;
    if (step.focus === 'farblauf' && cfg.farblauf) text = `Jede ${cfg.farblauf === 2 ? 'zweite' : cfg.farblauf === 3 ? 'dritte' : cfg.farblauf + '.'} Karte in einem Zug ist ein Lauf und bringt eine Bonuskarte. Die Punkte an der Kette zeigen, wie weit du bist.`;
    if (step.focus === 'talisman' && tal) text = `Dein Talisman „${tal.name}“: ${tal.desc} Einmal pro Partie, tippe oben auf das Symbol.`;
    return text;
  }
  function showCoach(step, blocking) {
    return new Promise((resolve) => {
      closeCoach();
      const f = focusEl(step.focus);
      const fr = f ? f.getBoundingClientRect() : null;
      const b = gt.getBoundingClientRect();
      const spot = h(`<div class="spot ${blocking ? 'dim' : ''}"></div>`);
      if (fr) {
        const pad = 10;
        Object.assign(spot.style, { left: fr.left - b.left - pad + 'px', top: fr.top - b.top - pad + 'px', width: fr.width + pad * 2 + 'px', height: fr.height + pad * 2 + 'px' });
      } else spot.style.display = 'none';
      const below = fr ? fr.top - b.top + fr.height / 2 < b.height * 0.5 : false;
      const idx = TUTORIAL.indexOf(step);
      const panel = h(`<div class="coach ${below ? 'low' : 'high'} ${blocking ? '' : 'soft'}">
        <div class="cav">${dinoSVG({ ...P.S.avatar, mood: 'happy' })}</div>
        <div class="ctx"><b>${esc(step.title)}</b><p>${esc(coachText(step))}</p>
        <div class="cbtn"><button class="btn small primary c-next">${blocking && idx < 4 ? 'Weiter' : 'Alles klar'}</button><button class="c-skip">Überspringen</button></div></div></div>`);
      if (!below && fr) panel.style.bottom = Math.max(8, b.bottom - fr.top + 14) + 'px';
      if (below && fr) panel.style.top = fr.bottom - b.top + 14 + 'px';
      fx.appendChild(spot);
      fx.appendChild(panel);
      coach = { blocking, spot, panel, resolve, focus: step.focus };
      coachDone.add(step.focus);
      extra.coach = [...coachDone];
      tap($('.c-next', panel), () => {
        closeCoach();
        resolve('next');
      });
      tap($('.c-skip', panel), () => {
        P.S.tutorialDone = true;
        P.save();
        closeCoach();
        resolve('skip');
      });
    }).then((v) => {
      if (coachDone.size >= TUTORIAL.length) {
        P.S.tutorialDone = true;
        P.save();
      }
      return v;
    });
  }
  function closeCoach() {
    if (!coach) return;
    const c = coach;
    coach = null;
    c.spot.remove();
    c.panel.classList.add('out');
    setTimeout(() => c.panel.remove(), 200);
    if (c.resolve) c.resolve('closed');
  }
  function closeCoachSoft() {
    if (coach && !coach.blocking) closeCoach();
  }
  async function introCoach() {
    if (P.S.tutorialDone) return;
    let res;
    coachWait = new Promise((r) => (res = r));
    for (const step of TUTORIAL.slice(0, 5)) {
      if (!alive || P.S.tutorialDone) break;
      if (coachDone.has(step.focus)) continue;
      const v = await showCoach(step, true);
      if (v === 'skip') break;
    }
    persist();
    coachWait = null;
    res();
  }
  function checkCoach() {
    if (P.S.tutorialDone || coach || !alive || ended || g.turn !== 0 || busy) return;
    const me = g.players[0];
    const step = (f) => TUTORIAL.find((t) => t.focus === f);
    const want = (f) => !coachDone.has(f) && step(f);
    let f = null;
    if (want('comet') && (me.hand.includes(COMET) || top(me.stock) === COMET)) f = 'comet';
    else if (want('chain') && g.chain >= 2) f = 'chain';
    else if (want('farblauf') && cfg.farblauf > 1 && g.turn === 0 && g.chain >= 1) f = 'farblauf';
    else if (want('talisman') && tal && !extra.talismanUsed && me.stats.turns >= 2) f = 'talisman';
    if (f) showCoach(step(f), false);
  }

  // ---------------------------------------------------------------- Start
  if (Z.tal) tap(Z.tal, onTalisman, null);
  if (Z.hint) tap(Z.hint, doHint);
  tap($('.gt-menu', root), openMenu);
  tap(Z.ocards, spy);

  const ro = new ResizeObserver(() => {
    const w = L.W, hh = L.H;
    layout();
    if (L.W !== w || L.H !== hh) render();
  });
  ro.observe(gt);
  layout();
  mood('happy', 0);
  render();

  // Debug-Griff für Tests
  window.__kaskade = {
    get g() {
      return g;
    },
    get match() {
      return match;
    },
    get view() {
      return view;
    },
    get extra() {
      return extra;
    },
    state: () => ({ busy, turn: g.turn, winner: g.winner, coach: coach ? (coach.blocking ? 'block' : 'soft') : null, talMode: talMode ? talMode.id : null, sel, ended, idle: canInput() && !talMode, queue: queue.length }),
    legal: () => legalMoves(g),
    skipCoach: () => {
      if (coach) $('.c-skip', coach.panel).click();
    },
  };

  (async () => {
    await raf();
    if (!alive) return;
    layout();
    render();
    if (resumed) toastIn('Weiter geht’s!', 1400);
    else {
      say(opp.intro, 3400);
      lastQuoteTurn = 0;
    }
    const intro = introCoach();
    if (g.turn === 1 && g.winner === -1) {
      await wait(T(resumed ? 400 : 900));
      oppTurn();
    } else {
      Z.hand.classList.add('rise');
      await intro;
      checkCoach();
    }
  })();

  return () => {
    alive = false;
    ro.disconnect();
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    for (const t of timers) clearTimeout(t);
    clearTimeout(moodTimer);
    clearTimeout(bubbleTimer);
    clearTimeout(hintTimer);
    if (window.__kaskade && window.__kaskade.match === match) window.__kaskade = null;
  };
});

const menuIcon = () => `<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>`;
