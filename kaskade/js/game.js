// Kaskade – Spieltisch und Ergebnis-Bildschirm.
// Regeln kommen ausschließlich aus engine.js (legalMoves/applyMove/useTalisman).
// Die Anzeige folgt einem eigenen "view"-Abbild, das Ereignis für Ereignis nachgeführt wird,
// damit jede Animation genau den sichtbaren Zwischenstand zeigt. Nach jedem Zug wird es mit
// dem echten Spielstand verglichen (Selbstkontrolle) und notfalls neu aufgebaut.
import { h, $, $$, tap, screen, go, modal, esc, wait, haptic } from './ui.js';
import * as P from './progress.js';
import { newGame, applyMove, legalMoves, clone, useTalisman, COMET, top, runLen } from './engine.js';
import { chooseMoves, hint } from './ai.js';
import { dinoSVG, cardSVG, cardBackSVG, icon, DECKS, eggSVG } from './art.js';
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
  const tb = D.table;
  root.classList.add('gt-root');
  root.style.setProperty('--tbg', tb.bg);
  root.style.setProperty('--felt', tb.felt);
  root.style.setProperty('--acc', tb.accent);
  root.style.setProperty('--tink', tb.ink);
  const darkTable = isDark(tb.ink) === false; // helle Schrift = dunkler Tisch
  root.classList.toggle('dark', darkTable);

  root.innerHTML = `
  <div class="gt">
    <div class="gt-top">
      <button class="iconbtn gt-menu" aria-label="Menü">${menuIcon()}</button>
      <div class="gt-title"><b>${esc(match.title || 'Kaskade')}</b><span>gegen ${esc(opp.name)}</span></div>
      ${tal ? `<button class="iconbtn gt-tal" aria-label="Talisman ${esc(tal.name)}">${icon(tal.icon)}</button>` : ''}
      ${P.S.settings.hints !== false ? `<button class="iconbtn gt-hint" aria-label="Tipp">${icon('hint')}</button>` : ''}
    </div>
    <div class="gt-opp">
      <div class="opp-who"><div class="opp-face"></div><div class="opp-name">${esc(opp.name)}</div></div>
      <div class="opp-stock" data-o="stock"></div>
      <div class="opp-hand" data-o="hand"></div>
      <div class="opp-discs"></div>
      <div class="opp-bubble"></div>
    </div>
    <div class="gt-casc"></div>
    <div class="gt-rail">
      <div class="drawpile"></div>
      <div class="turnlbl"></div>
      <div class="chain"></div>
    </div>
    <div class="gt-mine">
      <div class="stock-wrap"></div>
      <div class="discs"></div>
    </div>
    <div class="gt-handbg"></div>
    <div class="gt-hand"></div>
    <div class="gt-prompt"></div>
    <div class="gt-fx"></div>
  </div>`;
  const gt = $('.gt', root);
  const fx = $('.gt-fx', root);
  const Z = {
    face: $('.opp-face', root),
    bubble: $('.opp-bubble', root),
    ostock: $('.opp-stock', root),
    ohand: $('.opp-hand', root),
    odiscs: $('.opp-discs', root),
    casc: $('.gt-casc', root),
    draw: $('.drawpile', root),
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
  let L = {};
  function layout() {
    const cs = getComputedStyle(gt);
    const W = gt.clientWidth;
    const H = gt.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (!W || !H) return;
    const n = cfg.cascades, Dn = cfg.discards;
    const small = H < 640;
    const topH = small ? 44 : 50;
    const oppH = clamp(H * 0.135, 78, 112);
    const railH = small ? 30 : 34;
    let hcw = clamp(Math.min((W - 24) / 4.7, H * 0.105), 50, 96);
    let handH = hcw * 1.4 + (small ? 16 : 24);
    let ccw = clamp(Math.min((W - 16 - (n - 1) * 8) / n, H * 0.092, 80), 44, 96);
    const cascMaxW = clamp((W - 16 - (n - 1) * 8) / n, 44, 96);
    let cascPad = small ? 8 : 10;
    let cascH = ccw * 1.4 + 26 + cascPad;
    let avail = H - topH - oppH - railH - handH - cascH;
    // Ablagen und Schatz: so viel Höhe, dass ein Fächer aus ~8 Karten lesbar bleibt
    let scw = clamp(Math.min(W * 0.25, (avail - 44) / 1.4, H * 0.125), 54, 112);
    const dcw = clamp(Math.min((W - 28 - scw - 14 - (Dn - 1) * 7) / Dn, (avail - 14) / 1.4 / 2.2, H * 0.095), 38, 86);
    const dch = dcw * 1.4;
    const mineNeed = Math.max(scw * 1.4 + 46, dch * 3.1 + 14);
    let extra = avail - mineNeed;
    if (extra > 0) {
      // Überschuss: zuerst größere Handkarten, dann größere Kaskaden, Rest als Luft
      const dh = Math.max(0, Math.min(extra * 0.45, (Math.min(96, (W - 24) / 4.4) - hcw) * 1.4));
      hcw += dh / 1.4;
      handH += dh;
      extra -= dh;
      const dc = Math.max(0, Math.min(extra * 0.4, (cascMaxW - ccw) * 1.4, (96 - ccw) * 1.4));
      if (dc > 0) {
        ccw += dc / 1.4;
        cascH += dc;
        extra -= dc;
      }
      const pad = Math.min(extra * 0.3, 18);
      cascPad += pad;
      cascH += pad;
      extra -= pad;
    }
    const mineH = H - topH - oppH - railH - handH - cascH;
    const ow = W - 12 - 58; // Platz neben dem Gegner-Dino
    const mcw = clamp(Math.min((ow - 16 - (Dn + 2) * 6) / (Dn + 2.3), (oppH - 18) / 1.4 / 1.25), 22, 36);
    L = { W, H, topH, oppH, railH, hcw, handH, ccw, cascH, mineH, scw, dcw, mcw, small, fanH: mineH - 14, oFanH: oppH - 14 };
    gt.style.setProperty('--casc-pad', cascPad + 'px');
    const s = gt.style;
    s.setProperty('--top-h', topH + 'px');
    s.setProperty('--opp-h', oppH + 'px');
    s.setProperty('--rail-h', railH + 'px');
    s.setProperty('--hand-h', handH + 'px');
    s.setProperty('--casc-h', cascH + 'px');
    s.setProperty('--hcw', hcw + 'px');
    s.setProperty('--ccw', ccw + 'px');
    s.setProperty('--scw', scw + 'px');
    s.setProperty('--dcw', dcw + 'px');
    s.setProperty('--mcw', mcw + 'px');
    gt.classList.toggle('small', small);
  }

  // ---------------------------------------------------------------- Bausteine
  const cardEl = (c, cls = '', attrs = '') => `<div class="card ${cls}" data-card="${c}" ${attrs}>${cardSVG(c, deck)}</div>`;
  const colorOf = (c) => (c === COMET ? D.comet.core : D.colors[(c >> 4) & 3].main);
  const mini = (c, cls = '', style = '') =>
    c === COMET
      ? `<div class="mini comet ${cls}" data-card="0" style="${style}"><span class="cs">${starIcon()}</span></div>`
      : `<div class="mini ${cls}" data-card="${c}" style="--c:${D.colors[(c >> 4) & 3].main};${style}"><b>${V(c)}</b></div>`;
  const backEl = (cls = '') => `<div class="card back ${cls}">${cardBackSVG(match.back || deck)}</div>`;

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
    setHTML(Z.ostock, n ? `<div class="ostack">${n > 1 ? '<i class="l1"></i>' : ''}${n > 2 ? '<i class="l2"></i>' : ''}${mini(top(o.stock), 'top big')}</div><div class="cnt">${n}</div>` : '<div class="mini empty big"></div>');
    const hn = o.hand.length;
    let backs = '';
    const show = Math.min(hn, 6);
    for (let i = 0; i < show; i++) backs += `<div class="oback" style="--i:${i - (show - 1) / 2}">${cardBackSVG(match.back || deck)}</div>`;
    setHTML(Z.ohand, `<div class="ofan-h">${backs}</div>${hn ? `<div class="cnt sm">${hn}</div>` : ''}`);
    const mh = L.mcw * 1.4;
    setHTML(Z.odiscs, o.discards
      .map((pile, d) => {
        const k = pile.length;
        let step = k > 1 ? Math.min(mh * 0.42, (L.oFanH - mh) / (k - 1)) : 0;
        let from = 0;
        const minStep = Math.max(11, L.mcw * 0.4);
        if (k > 1 && step < minStep) {
          from = Math.max(0, k - Math.floor((L.oFanH - mh) / minStep) - 1);
          step = minStep;
        }
        let html = '';
        for (let j = from; j < k; j++) html += mini(pile[j], j === k - 1 ? 'top' : '', `top:${(j - from) * step}px`);
        if (from) html += `<div class="more">+${from}</div>`;
        return `<div class="ofan" data-o="disc:${d}">${k ? html : '<div class="mini empty"></div>'}</div>`;
      })
      .join(''));
  }

  function renderCasc() {
    const fl = cfg.farblauf;
    setHTML(Z.casc, view.cascades
      .map((c, i) => {
        const n = c.length;
        const t = n ? c[n - 1] : -1;
        let slot;
        if (!n) slot = `<div class="empty-slot"><b>1</b><span>Start</span></div>`;
        else slot = (n > 1 ? cardEl(c[n - 2], 'under') : '') + cardEl(t, 'ctop');
        let pips = '';
        if (fl > 1 && n) {
          const run = runLen(c);
          const filled = run % fl;
          const color = t === COMET ? '' : colorOf(t);
          for (let k = 0; k < fl - 1; k++) pips += `<i class="${k < filled ? 'on' : ''}" style="${k < filled ? `--c:${color}` : ''}"></i>`;
          pips = `<div class="pips" title="Farblauf">${pips}</div>`;
        }
        let prog = '';
        for (let k = 1; k <= 12; k++) prog += `<i class="${k <= n ? 'on' : ''}"></i>`;
        return `<div class="casc ${n === 11 ? 'last' : ''}" data-tgt="casc:${i}">
          <div class="slot">${slot}${pips}</div>
          <div class="need ${n ? '' : 'off'} ${n >= 12 ? 'full' : ''}">${n >= 12 ? '<b>voll!</b>' : `<span>→</span><b>${n + 1}</b>`}</div>
          <div class="prog">${prog}</div>
        </div>`;
      })
      .join(''));
  }

  function renderRail(lm) {
    const dn = view.drawN;
    setHTML(Z.draw, `<div class="dstack">${dn > 0 ? backEl('d1') + (dn > 1 ? backEl('d2') : '') : '<div class="dempty"></div>'}</div><span>${dn}</span>`);
    if (view.winner !== -1) Z.turn.innerHTML = '';
    else if (view.turn === 0) {
      const canPass = lm.some((m) => m.t === 'pass');
      Z.turn.innerHTML = canPass ? `<button class="btn small sun pass-btn">Passen</button>` : `<div class="tl me"><i></i>Du bist dran</div>`;
      const pb = $('.pass-btn', Z.turn);
      if (pb) tap(pb, () => userMove({ t: 'pass' }));
    } else Z.turn.innerHTML = `<div class="tl them"><span class="tn">${esc(opp.name)} ist dran</span><span class="dots"><i></i><i></i><i></i></span></div>`;
    renderChain(false);
  }
  function renderChain(pop) {
    const c = view.chain;
    const lvl = c >= 12 ? 4 : c >= 8 ? 3 : c >= 5 ? 2 : c >= 3 ? 1 : 0;
    Z.chain.className = 'chain lv' + lvl + (c >= 2 ? ' on' : '');
    Z.chain.style.setProperty('--s', 1 + Math.min(c, 14) * 0.035);
    Z.chain.innerHTML = c >= 2 ? `<span>Kette</span><b>×${c}</b>` : '';
    if (pop && c >= 2) {
      const a = Z.chain.animate([{ transform: 'scale(calc(var(--s) * 1.35))' }, { transform: 'scale(var(--s))' }], { duration: T(320), easing: 'cubic-bezier(.34,1.56,.64,1)' });
      a.onfinish = () => {};
    }
  }

  function renderMine(playable) {
    const me = view.players[0];
    const n = me.stock.length;
    setHTML(Z.stock, n
      ? `<div class="stock ${playable.has('stock') ? 'can' : ''}" data-src="stock">
          <div class="halo"></div>
          ${n > 2 ? '<i class="l2"></i>' : ''}${n > 1 ? '<i class="l1"></i>' : ''}
          ${cardEl(top(me.stock), 'top')}
          <div class="cnt">${n}</div>
        </div><div class="stock-lbl">Schatz</div>`
      : `<div class="stock done"><div class="empty-slot"><b>★</b></div></div><div class="stock-lbl">Geschafft!</div>`);
    const ch = L.dcw * 1.4;
    setHTML(Z.discs, me.discards
      .map((pile, d) => {
        const k = pile.length;
        // Lesbar bleiben: jede Karte zeigt mindestens ihre Eckzahl. Sehr lange Stapel fassen die ältesten zusammen.
        const minStep = ch * 0.25;
        let step = k > 1 ? Math.min(ch * 0.3, (L.fanH - ch) / (k - 1)) : 0;
        let from = 0, off = 0;
        if (k > 1 && step < minStep) {
          const fit = Math.max(2, Math.floor((L.fanH - ch - 16) / minStep) + 1);
          from = k - fit;
          step = minStep;
          off = 16;
        }
        let html = from ? `<div class="pmore">+${from}</div>` : '';
        for (let j = from; j < k; j++) html += cardEl(pile[j], j === k - 1 ? 'ptop' + (playable.has('disc:' + d) ? ' can' : '') : '', `style="top:${off + (j - from) * step}px"`);
        return `<div class="pile" data-tgt="disc:${d}" ${k ? `data-src="disc:${d}"` : ''}><div class="pslot"><span>Ablage</span></div>${html}</div>`;
      })
      .join(''));
  }

  function handPos(n) {
    const cw = L.hcw, W = L.W, ch = cw * 1.4;
    const mid = (n - 1) / 2;
    const rs = n > 1 ? Math.min(2.6, 9 / n) : 0; // Grad je Karte
    const edge = (mid * rs * Math.PI) / 180;
    const side = Math.sin(edge) * ch * 1.1 + 2; // seitlicher Ausschlag durch die Drehung
    const avail = W - 16 - side * 2;
    const step = n > 1 ? Math.min(cw * 1.05, (avail - cw) / (n - 1)) : 0;
    const total = cw + step * (n - 1);
    const x0 = (W - total) / 2;
    return Array.from({ length: n }, (_, i) => {
      const d = i - mid;
      return { x: x0 + i * step, r: d * rs, y: d * d * (n > 5 ? 0.6 : 1) };
    });
  }
  function renderHand(playable) {
    const hand = view.players[0].hand;
    const pos = handPos(hand.length);
    setHTML(Z.hand, hand
      .map((c, i) => `<div class="hc ${playable.has('hand:' + i) ? 'can' : ''}" data-src="hand:${i}" style="left:${pos[i].x}px;--r:${pos[i].r}deg;--y:${pos[i].y}px;z-index:${i + 1}">${cardEl(c)}</div>`)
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
    if (e.target.closest('button, .coach, .peek, .gt-prompt')) return;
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
    const b = root.getBoundingClientRect();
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
    const b = root.getBoundingClientRect();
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
    if (from === 'hand') return $('.ofan-h', Z.ohand) || Z.ohand;
    if (from === 'stock') return $('.mini.top', Z.ostock);
    const f = $(`.ofan[data-o="disc:${i}"]`, Z.odiscs);
    return f && $$('.mini', f).pop();
  }
  const rectOf = (el) => (el ? el.getBoundingClientRect() : null);

  async function evPlay(e, fromRect) {
    const pl = view.players[e.p];
    const sEl = srcEl(e.p, e.from, e.i);
    const fr = fromRect || rectOf(sEl);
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
    if (fr && tgt) await fly(cardSVGwrap(e.card), fr, tgt, { dur: e.from === 'stock' ? 320 : 270, rot: e.p === 0 ? -6 : 6 });
    hop(tgt);
    if (e.p === 0) haptic(8);
    renderChain(true);
    if (e.p === 0 && [5, 8, 12].includes(e.chain)) {
      sfx('roar');
      mood('wow');
      const cr = Z.chain.getBoundingClientRect();
      confetti(cr, ['#F7B500', '#FF6F61', '#4AA8F0', '#9B6DDE', '#3DBB78'], 14 + e.chain, 0.7);
      Z.chain.animate([{ transform: 'scale(calc(var(--s) * 1.8)) rotate(-8deg)' }, { transform: 'scale(var(--s))' }], { duration: T(500), easing: 'cubic-bezier(.34,1.56,.64,1)' });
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
  const cardSVGwrap = (c) => `<div class="card">${cardSVG(c, deck)}</div>`;

  async function evComplete(e) {
    const casc = $(`.casc[data-tgt="casc:${e.to}"]`, Z.casc);
    const slot = casc && $('.slot', casc);
    const color = e.domColor >= 0 ? D.colors[e.domColor].main : '#F7B500';
    sfx('cascade');
    if (slot) {
      const r = slot.getBoundingClientRect();
      confetti(r, [color, color, '#FFFFFF', D.table.accent, '#FFD84A'], 34, 1.1);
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
      ribbon(r, e.p === 0 ? 'Farblauf! +1 Karte' : 'Farblauf für ' + opp.name, D.colors[e.color].main);
      confetti(r, [D.colors[e.color].main, D.colors[e.color].light, '#fff'], 16, 0.6);
      await devHold('farblauf');
    }
    if (e.p === 0) mood('wow', 1200);
    await wait(T(260));
  }
  async function evDraw(e) {
    const pl = view.players[e.p];
    const dr = $('.dstack', Z.draw);
    const from = rectOf(dr && dr.lastElementChild) || rectOf(Z.draw);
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
      const to = $('.ofan-h', Z.ohand);
      const n = Math.min(3, e.cards.length);
      const jobs = [];
      for (let j = 0; j < n; j++) jobs.push(wait(T(j * 60)).then(() => alive && fly(backEl(), from, null, { dur: 220, toRect: to.getBoundingClientRect(), arc: 0.1 })));
      await Promise.all(jobs);
    }
  }
  async function evDiscard(e, fromRect) {
    const pl = view.players[e.p];
    const sEl = srcEl(e.p, 'hand', e.i);
    const fr = fromRect || rectOf(sEl);
    const before = e.p === 0 ? handRects() : null;
    pl.hand.splice(e.i, 1);
    pl.discards[e.to].push(e.card);
    render();
    if (before) flipHand(before, (k) => (k < e.i ? k : k + 1));
    const tgt = e.p === 0 ? $$(`.pile[data-tgt="disc:${e.to}"] .card`, Z.discs).pop() : $$(`.ofan[data-o="disc:${e.to}"] .mini`, Z.odiscs).pop();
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
          const to = $('.dstack', Z.draw) || Z.draw;
          sfx('comet');
          await Promise.all(
            els.map(async (x, j) => {
              await wait(T(j * 45));
              const r = x.getBoundingClientRect();
              x.style.visibility = 'hidden';
              await fly(backEl(), r, null, { dur: 260, toRect: to.getBoundingClientRect(), rot: 20 });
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
    const rules = `<p class="rules">Leere als Erste deinen <b>Schatzstapel</b>. Auf die Kaskaden in der Mitte kommt immer die nächste Zahl, von 1 bis 12. <b>Kometen</b> passen überall. Legst du eine Handkarte auf eine deiner Ablagen, endet dein Zug.${cfg.farblauf ? ` ${cfg.farblauf} gleiche Farben in Folge auf einer Kaskade bringen eine Bonuskarte.` : ''}</p>
      <p class="rules-cfg">${cfg.cascades} Kaskaden · ${cfg.hand} Handkarten · ${cfg.discards} Ablagen · Schatz&nbsp;${cfg.stocks ? cfg.stocks[0] : cfg.stock}</p>
      ${match.note ? `<p class="rules-note">${esc(match.note)}</p>` : ''}`;
    const v = await modal({
      title: 'Pause',
      html: rules,
      buttons: [
        { label: 'Weiterspielen', cls: 'primary', value: 'resume' },
        { label: P.S.settings.sound ? 'Ton ausschalten' : 'Ton einschalten', value: 'sound' },
        { label: 'Aufgeben', cls: 'coral', value: 'quit' },
      ],
    });
    if (!alive) return;
    if (v === 'sound') {
      P.setSetting('sound', !P.S.settings.sound);
      setSound(P.S.settings.sound);
      return menu();
    }
    if (v === 'quit') {
      const ok = await modal({ title: 'Wirklich aufgeben?', html: '<p>Die Partie zählt dann als verloren.</p>', buttons: [{ label: 'Ja, aufgeben', cls: 'coral', value: true }, { label: 'Weiterspielen', cls: 'primary', value: false }] });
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
        return $('.casc .pips', Z.casc) ? $('.casc .pips', Z.casc).closest('.casc') : Z.casc;
      case 'talisman':
        return Z.tal;
    }
    return null;
  }
  function coachText(step) {
    let text = step.text;
    if (step.focus === 'hand') text = `Du hast ${cfg.hand} Handkarten. Spielst du alle aus, ziehst du sofort ${cfg.hand} neue.`;
    if (step.focus === 'discards') text = `Mit einer Handkarte auf eine deiner ${cfg.discards} Ablagen beendest du den Zug. Sortiere sie gut!`;
    if (step.focus === 'farblauf' && cfg.farblauf) text = `${cfg.farblauf === 2 ? 'Zwei' : cfg.farblauf === 3 ? 'Drei' : cfg.farblauf} Karten derselben Farbe hintereinander ergeben einen Farblauf. Die Punkte an der Kaskade zeigen, wie weit du bist.`;
    if (step.focus === 'talisman' && tal) text = `Dein Talisman „${tal.name}“: ${tal.desc} Einmal pro Partie, tippe oben auf das Symbol.`;
    return text;
  }
  function showCoach(step, blocking) {
    return new Promise((resolve) => {
      closeCoach();
      const f = focusEl(step.focus);
      const fr = f ? f.getBoundingClientRect() : null;
      const b = root.getBoundingClientRect();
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
    else if (want('farblauf') && cfg.farblauf > 1 && g.cascades.some((c) => c.length && runLen(c) % cfg.farblauf === cfg.farblauf - 1)) f = 'farblauf';
    else if (want('talisman') && tal && !extra.talismanUsed && me.stats.turns >= 2) f = 'talisman';
    if (f) showCoach(step(f), false);
  }

  // ---------------------------------------------------------------- Start
  if (Z.tal) tap(Z.tal, onTalisman, null);
  if (Z.hint) tap(Z.hint, doHint);
  tap($('.gt-menu', root), openMenu);
  Z.tal && (Z.tal.title = tal.name);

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

function isDark(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * gg + 0.114 * b < 140;
}
const menuIcon = () => `<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>`;
const starIcon = () => `<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.1 6.1 20.3l1.3-6.5L2.5 9.3l6.6-.8Z" fill="#FFD84A" stroke="#2B3A2E" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

// ====================================================================== Ergebnis
screen('result', (root, { match, res, g } = {}) => {
  if (!match || !res) {
    go('home');
    return;
  }
  let alive = true;
  const timers = [];
  const won = res.won;
  const opp = match.opp;
  const me = g.players[0], op = g.players[1];
  const goals = match.goals || { chain: 6, lead: 4 };
  const mask = res.starMask || 0;
  const newMask = res.newMask || 0;
  const quote = won ? pick(opp.quotes && opp.quotes.lose) : pick(opp.quotes && opp.quotes.win);
  const sub = won
    ? op.stock.length
      ? `${opp.name} hatte noch ${op.stock.length} ${op.stock.length === 1 ? 'Karte' : 'Karten'} im Schatz.`
      : 'Was für ein Spiel!'
    : g.players[0].stock.length
      ? `Nur noch ${me.stock.length} ${me.stock.length === 1 ? 'Karte' : 'Karten'} bis zum Sieg. Beim nächsten Mal!`
      : 'Beim nächsten Mal klappt es!';
  const levelAfter = P.S.level, xpAfter = P.S.xp;
  const ups = res.levelUps || [];
  const levelBefore = levelAfter - ups.length;
  let xpBefore = xpAfter - (res.xp || 0);
  for (let l = levelBefore; l < levelAfter; l++) xpBefore += P.xpNeed(l);
  xpBefore = Math.max(0, xpBefore);
  const albums = [...(res.album || []), ...ups.filter((u) => u.album).map((u) => u.album)];
  // Erfolge mit mehreren Stufen auf einmal zusammenfassen
  const achs = [];
  for (const a of res.achievements || []) {
    const x = achs.find((y) => y.ach.id === a.ach.id);
    if (x) {
      x.tier = Math.max(x.tier, a.tier);
      x.shells += a.shells;
    } else achs.push({ ...a });
  }
  const achShells = achs.reduce((n, a) => n + a.shells, 0);
  const starLbl = ['Sieg', `Kette ab ${goals.chain}`, `Mit ${goals.lead}+ Karten Vorsprung`];
  const deckName = (id) => (DECKS[id] ? DECKS[id].name : id);
  const rar = (n) => '★'.repeat(n) + '<i>' + '★'.repeat(Math.max(0, 3 - n)) + '</i>';

  root.classList.add('rs-root');
  root.innerHTML = `
  <div class="rs ${won ? 'won' : 'lost'}">
    <div class="rs-fx"></div>
    <div class="rs-body">
      <div class="rs-head">
        <div class="rs-rays"></div>
        <div class="rs-hero">${dinoSVG({ ...P.S.avatar, mood: won ? 'cheer' : 'happy' })}</div>
        <h1>${won ? 'Gewonnen!' : 'Knapp daneben'}</h1>
        <p class="rs-sub">${esc(sub)}</p>
        ${quote ? `<div class="rs-quote"><div class="qf">${dinoSVG({ species: opp.species, color: opp.color, accessory: opp.accessory, mood: won ? 'happy' : 'smug' })}</div><p>„${esc(quote)}“<small>${esc(opp.name)}</small></p></div>` : ''}
      </div>
      ${
        won
          ? `<div class="rs-stars">${[0, 1, 2]
              .map((i) => `<div class="rs-star ${mask & (1 << i) ? 'got' : 'miss'} ${newMask & (1 << i) ? 'new' : ''}" data-i="${i}"><div class="st">${icon('starEmpty')}<span class="full">${icon('star')}</span></div><span class="lb">${esc(starLbl[i])}</span></div>`)
              .join('')}</div>`
          : ''
      }
      <div class="rs-card rs-shells">
        <div class="rows">
        ${(res.shells || []).map((s) => `<div class="srow"><span>${esc(s.label)}</span><b>+${s.n}</b></div>`).join('')}
        ${achShells ? `<div class="srow"><span>${achs.length === 1 ? 'Erfolg' : achs.length + ' Erfolge'}</span><b>+${achShells}</b></div>` : ''}
        </div>
        <div class="stot"><span class="si">${icon('shell')}</span><span>Muscheln</span><b class="tot">+0</b></div>
      </div>
      <div class="rs-card rs-xp">
        <div class="xl"><b class="lvl">Stufe ${levelBefore}</b><span class="xpn">+${res.xp || 0} EP</span></div>
        <div class="bar"><i style="width:${(xpBefore / P.xpNeed(levelBefore)) * 100}%"></i></div>
        <div class="lvup"></div>
      </div>
      ${
        albums.length
          ? `<div class="rs-album">${albums
              .map(
                (a) => `<div class="alb">
          <div class="flip"><div class="fr">${eggSVG({ color: a.entry.deck === 'museum' ? '#E8D2A8' : '#BFE7C8', cracked: 1 })}</div>
          <div class="bk">${dinoSVG({ species: a.entry.species, color: a.entry.color, accessory: a.entry.accessory, mood: 'happy', skeleton: a.entry.deck === 'museum' })}</div></div>
          <div class="an"><small>${a.isNew ? 'Neu im Album' : 'Schon im Album'}</small><b>${esc(a.entry.name)}</b><span class="rar">${rar(a.entry.rarity)}</span>${a.isNew ? '<em class="new">Neu!</em>' : `<em class="dup">+${a.shells} ${icon('shell')}</em>`}</div></div>`
              )
              .join('')}</div>`
          : ''
      }
      <div class="rs-badges">
        ${achs.map((a) => `<div class="badge ach"><span class="bi">${icon(a.ach.icon || 'trophy')}</span><span><small>Erfolg · Stufe ${a.tier}</small><b>${esc(a.ach.name)}</b></span></div>`).join('')}
        ${(res.unlocks || []).map((u) => `<div class="badge unl"><span class="bi">${icon(u.type === 'tower' ? 'tower' : u.type === 'deck' ? 'cards' : 'map')}</span><span><small>${u.type === 'region' ? 'Neue Region' : u.type === 'deck' ? 'Neues Kartendeck' : 'Neu geöffnet'}</small><b>${esc(u.type === 'region' ? u.name : u.type === 'deck' ? deckName(u.id) : 'Sternenturm')}</b></span></div>`).join('')}
        ${res.medalUp ? `<div class="badge med"><span class="bi">${icon('medal')}</span><span><small>Medaille gegen ${esc(opp.name)}</small><b>${['', 'Bronze', 'Silber', 'Gold'][res.medalUp]}</b></span></div>` : ''}
      </div>
    </div>
    <div class="rs-btns">
      ${match.kind !== 'daily' ? `<button class="btn rs-again">Nochmal</button>` : ''}
      <button class="btn primary rs-next">Weiter</button>
    </div>
  </div>`;
  const R = (s) => $(s, root);
  const fxl = R('.rs-fx');
  const body = R('.rs-body');
  const reveal = (el) => {
    if (!el || !body) return;
    const br = body.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.bottom > br.bottom - 4) body.scrollTo({ top: body.scrollTop + (r.bottom - br.bottom) + 12, behavior: instant ? 'auto' : 'smooth' });
  };

  const next = () => {
    if (match.kind === 'journey') {
      const o = P.oppById(match.id);
      go('map', { region: o ? o.region : undefined });
    } else go('home');
  };
  tap(R('.rs-next'), next);
  if (R('.rs-again')) tap(R('.rs-again'), () => go('prematch', { kind: match.kind, id: match.id }));

  // ---- Ablauf
  const steps = [];
  const at = (ms, fn) => steps.push({ ms, fn, done: false });
  let instant = false;
  const snd = (n, a) => !instant && sfx(n, a);

  function burst(el, colors, n = 24, power = 1) {
    if (instant || !el) return;
    const b = root.getBoundingClientRect(), r = el.getBoundingClientRect();
    const cx = r.left - b.left + r.width / 2, cy = r.top - b.top + r.height / 2;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i');
      c.className = 'conf' + (i % 3 ? '' : ' round');
      c.style.cssText = `left:${cx}px;top:${cy}px;background:${colors[i % colors.length]}`;
      fxl.appendChild(c);
      const a = Math.random() * Math.PI * 2, d = (50 + Math.random() * 110) * power;
      const an = c.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
          { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d - 30}px)) rotate(${Math.random() * 600}deg)`, opacity: 1, offset: 0.6 },
          { transform: `translate(calc(-50% + ${Math.cos(a) * d * 1.1}px), calc(-50% + ${Math.sin(a) * d + 80}px)) rotate(${Math.random() * 800}deg)`, opacity: 0 },
        ],
        { duration: 1000 + Math.random() * 600, easing: 'cubic-bezier(.2,.8,.4,1)' }
      );
      done(an, 1700).then(() => c.remove());
    }
  }

  at(0, () => {
    R('.rs').classList.add('in');
    snd(won ? 'win' : 'lose');
    if (won) burst(R('.rs-hero'), ['#F7B500', '#FF6F61', '#4AA8F0', '#9B6DDE', '#3DBB78'], 40, 1.4);
  });
  let t = 650;
  if (won) {
    [0, 1, 2].forEach((i) => {
      at(t, () => {
        const s = $(`.rs-star[data-i="${i}"]`, root);
        s.classList.add('show');
        if (mask & (1 << i)) {
          snd('star', i + 1);
          burst(s, ['#F7B500', '#FFD84A', '#fff'], 12, 0.6);
        }
      });
      t += 380;
    });
  }
  const rows = $$('.rs-shells .srow', root);
  const totalN = res.shellsTotal || 0;
  at(t, () => {
    R('.rs-shells').classList.add('show');
    reveal(R('.rs-shells'));
  });
  t += 200;
  let acc = 0;
  let countTok = 0;
  rows.forEach((row, i) => {
    const n = +row.querySelector('b').textContent.replace('+', '') || 0;
    at(t, () => {
      row.classList.add('show');
      acc += n;
      countTo(R('.tot'), acc - n, acc, instant ? 0 : 260, ++countTok, () => countTok);
      snd('coin');
    });
    t += 190;
  });
  at(t, () => {
    countTok++;
    R('.tot').textContent = '+' + totalN;
    R('.stot').classList.add('pop');
  });
  t += 250;
  at(t, () => {
    R('.rs-xp').classList.add('show');
    reveal(R('.rs-xp'));
    const bar = R('.rs-xp .bar > i');
    if (!ups.length) {
      bar.style.width = (xpAfter / P.xpNeed(levelAfter)) * 100 + '%';
    } else {
      bar.style.width = '100%';
      const up = ups[ups.length - 1];
      const doUp = () => {
        if (!alive) return;
        R('.rs-xp .lvl').textContent = 'Stufe ' + levelAfter;
        bar.style.transition = 'none';
        bar.style.width = '0%';
        void bar.offsetWidth;
        bar.style.transition = '';
        bar.style.width = (xpAfter / P.xpNeed(levelAfter)) * 100 + '%';
        R('.lvup').innerHTML = `<div class="lv"><b>Neue Stufe ${levelAfter}!</b>${up.title ? `<span>Titel: ${esc(up.title)}</span>` : ''}<em>+${ups.reduce((a, u) => a + u.shells, 0)}</em></div>`;
        reveal(R('.rs-xp'));
        R('.rs-xp').classList.add('up');
        snd('level');
        burst(R('.rs-xp'), ['#9B6DDE', '#F7B500', '#fff'], 20, 0.8);
      };
      if (instant) doUp();
      else timers.push(setTimeout(doUp, 650));
    }
  });
  t += ups.length ? 1100 : 600;
  $$('.alb', root).forEach((a, i) => {
    at(t, () => {
      a.classList.add('show');
      reveal(a);
      snd('pick');
    });
    at(t + 450, () => {
      a.classList.add('open');
      snd(albums[i].isNew ? 'unlock' : 'coin');
      burst(a, ['#F7B500', '#FFD84A', '#9B6DDE', '#fff'], albums[i].isNew ? 22 : 8, 0.7);
    });
    t += 700;
  });
  $$('.badge', root).forEach((b) => {
    at(t, () => {
      b.classList.add('show');
      reveal(b);
      snd('unlock');
    });
    t += 260;
  });
  at(t, () => R('.rs-btns').classList.add('show'));
  // Knöpfe sind nach kurzer Zeit immer da, auch wenn der Ablauf noch läuft
  timers.push(setTimeout(() => alive && R('.rs-btns').classList.add('show'), 900));

  const start = performance.now();
  for (const s of steps)
    timers.push(
      setTimeout(() => {
        if (!alive || s.done) return;
        s.done = true;
        s.fn();
      }, s.ms)
    );
  function skipAll() {
    if (instant) return;
    instant = true;
    for (const s of steps)
      if (!s.done) {
        s.done = true;
        s.fn();
      }
    R('.rs').classList.add('instant');
  }
  root.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (performance.now() - start > 150) skipAll();
  });
  window.__kaskadeResult = { res, skip: skipAll };
  return () => {
    alive = false;
    timers.forEach(clearTimeout);
  };
});

function countTo(el, from, to, ms, tok, cur) {
  if (!el) return;
  if (!ms) {
    el.textContent = '+' + to;
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    if (cur() !== tok) return;
    el.textContent = '+' + Math.round(from + (to - from) * k);
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

