// Kaskade – Laden (Muscheln ausgeben) und Dino-Editor.
import { h, $, $$, tap, screen, go, esc, topbar, modal, toast } from '../ui.js';
import { icon, dinoSVG, cardBackSVG, BACKS, DECKS, ACCESSORIES, ACCESSORY_NAMES, SPECIES, SPECIES_NAMES } from '../art.js';
import { sfx, setTheme, initAudio } from '../audio.js';
import * as P from '../progress.js';
import { TALISMANS } from '../data.js';
import { withTabs, shellPill, refreshShells, nf, burst, pop } from './common.js';
import { deckFan, deckRegion } from './collection.js';

const DECK_IDS = ['nest', 'vulkan', 'eiszeit', 'urmeer', 'klippen', 'museum'];
const TYPE_LABEL = { talisman: 'Talisman', deck: 'Deck', back: 'Kartenrücken', accessory: 'Accessoire' };
const TAL_COLORS = { blick: '#4AA8F0', zurueck: '#3DBB78', umschichten: '#F7B500', wind: '#9B6DDE', schweif: '#FF6F61' };
export const AVATAR_COLORS = ['#FF8FB1', '#FF6F61', '#FF9A5C', '#F7B500', '#8FC74A', '#3DBB78', '#2FB7B0', '#4AA8F0', '#5B7FE0', '#9B6DDE', '#C79BEA', '#C98A4B'];

const isEquipped = (type, id) => (type === 'deck' ? P.S.deck === id : type === 'back' ? P.S.back === id : type === 'talisman' ? P.S.talisman === id : P.S.avatar.accessory === id);
function doEquip(type, id) {
  P.equip(type, id);
  if (type === 'deck') setTheme(id);
}

function preview(type, id) {
  if (type === 'talisman') {
    const t = TALISMANS.find((x) => x.id === id);
    return `<span class="tal-big" style="--c:${TAL_COLORS[id]}">${icon(t.icon)}</span>`;
  }
  if (type === 'deck') return `<div class="buy-deck" style="background:${DECKS[id].table.bg}">${deckFan(id)}</div>`;
  if (type === 'back') return `<div class="card buy-back">${cardBackSVG(id)}</div>`;
  return `<div class="buy-dino">${dinoSVG({ ...P.S.avatar, accessory: id, mood: 'cheer' })}</div>`;
}
const nameOf = (type, id) => (type === 'talisman' ? TALISMANS.find((x) => x.id === id).name : type === 'deck' ? DECKS[id].name : type === 'back' ? BACKS.find((b) => b.id === id).name : ACCESSORY_NAMES[id]);

screen('shop', (root, params = {}) => {
  withTabs(root, 'shop');
  const tb = topbar('Laden');
  const right = h(`<div class="tb-right"></div>`);
  right.appendChild(shellPill('big'));
  tb.appendChild(right);
  root.appendChild(tb);
  const sc = h(`<div class="scroll shop-scroll"></div>`);
  root.appendChild(sc);

  const intro = h(`<section class="shop-intro panel">
    <button class="si-dino" aria-label="Dino anpassen"><span class="bob">${dinoSVG({ ...P.S.avatar, mood: 'happy' })}</span></button>
    <div class="grow"><b>Dein Muschelbeutel</b><span class="muted">Jede Partie, Kette und Tagesaufgabe füllt ihn ein bisschen.</span><button class="btn small sky" data-av>${icon('user')} Dino anpassen</button></div>
  </section>`);
  tap($('[data-av]', intro), () => go('avatar', { from: 'shop' }));
  tap($('.si-dino', intro), () => go('avatar', { from: 'shop' }));
  sc.appendChild(intro);

  const items = []; // { type, id, el, render }
  function priceBtn(type, id) {
    if (P.owns(type, id)) {
      if (isEquipped(type, id)) return h(`<span class="own-chip on">${icon('check')} ${type === 'accessory' ? 'Trägt sie' : 'Aktiv'}</span>`);
      return tap(h(`<button class="btn small own-btn">${type === 'accessory' ? 'Anlegen' : 'Wählen'}</button>`), () => {
        doEquip(type, id);
        renderAll();
      });
    }
    const p = P.price(type, id);
    if (P.S.shells >= p) return tap(h(`<button class="btn small sun price">${icon('shell')}<span>${nf(p)}</span></button>`), () => purchase(type, id));
    const miss = p - P.S.shells;
    return tap(h(`<button class="btn small price poor" aria-label="Noch ${miss} Muscheln">${icon('shell')}<span>${nf(p)}</span></button>`), () => toast('Dir fehlen noch ' + nf(miss) + ' Muscheln. Ein paar Runden, dann klappt’s!'), 'error');
  }
  function missLine(type, id) {
    if (P.owns(type, id)) return '';
    const miss = P.price(type, id) - P.S.shells;
    return miss > 0 ? `<span class="miss">Noch ${nf(miss)} Muscheln</span>` : '';
  }
  async function purchase(type, id) {
    const p = P.price(type, id);
    const ok = await modal({
      title: '',
      html: `<div class="buy-sheet">${preview(type, id)}<small>${TYPE_LABEL[type]}</small><h2>${esc(nameOf(type, id))}</h2><p class="muted">Für ${nf(p)} Muscheln kaufen? Du hast danach noch ${nf(P.S.shells - p)}.</p></div>`,
      buttons: [
        { label: 'Kaufen', cls: 'sun', value: true },
        { label: 'Lieber nicht', cls: '', value: false },
      ],
    });
    if (!ok) return;
    if (!P.buy(type, id)) return toast('Das hat leider nicht geklappt.');
    doEquip(type, id);
    sfx('unlock');
    renderAll();
    refreshShells(root);
    const it = items.find((x) => x.type === type && x.id === id);
    if (it) {
      pop(it.el);
      burst(it.el, 14);
    }
    toast(nameOf(type, id) + ' gehört jetzt dir!');
  }
  function renderAll() {
    for (const it of items) it.render();
  }
  function section(id, title, sub) {
    const s = h(`<section class="shop-sec" data-sec="${id}"><div class="sec-h"><h3>${title}</h3><span class="muted">${sub}</span></div><div class="shop-list ${id}"></div></section>`);
    sc.appendChild(s);
    return $('.shop-list', s);
  }

  // Talismane
  const tl = section('talisman', 'Talismane', 'Kleine Helfer, einmal pro Partie');
  for (const t of TALISMANS) {
    const el = h(`<article class="shop-row panel"></article>`);
    const render = () => {
      el.innerHTML = `<span class="tal-big sm" style="--c:${TAL_COLORS[t.id]}">${icon(t.icon)}</span><div class="grow"><b>${esc(t.name)}</b><span class="muted">${esc(t.desc)}</span>${missLine('talisman', t.id)}</div><span class="slot"></span>`;
      $('.slot', el).appendChild(priceBtn('talisman', t.id));
      el.classList.toggle('owned', P.owns('talisman', t.id));
    };
    render();
    items.push({ type: 'talisman', id: t.id, el, render });
    tl.appendChild(el);
  }

  // Decks
  const dl = section('deck', 'Decks', 'Früher freischalten als auf der Reise');
  for (const id of DECK_IDS.slice(1)) {
    const el = h(`<article class="shop-row panel deck-row"></article>`);
    const render = () => {
      const reg = deckRegion(id);
      const own = P.owns('deck', id);
      el.innerHTML = `<div class="mini-deck" style="background:${DECKS[id].table.bg}">${deckFan(id, 3)}</div><div class="grow"><b>${esc(DECKS[id].name)}</b><span class="muted">${own ? 'Inklusive Kartenrücken' : 'Oder gratis mit ' + esc(reg.name)}</span>${missLine('deck', id)}</div><span class="slot"></span>`;
      $('.slot', el).appendChild(priceBtn('deck', id));
      el.classList.toggle('owned', own);
    };
    render();
    items.push({ type: 'deck', id, el, render });
    dl.appendChild(el);
  }

  // Kartenrücken (nur die käuflichen; Deck-Rücken kommen mit dem Deck)
  const bl = section('back', 'Kartenrücken', 'So sehen deine Karten verdeckt aus');
  for (const b of BACKS.filter((x) => !DECKS[x.id])) {
    const el = h(`<article class="grid-item"></article>`);
    const render = () => {
      el.innerHTML = `<div class="card">${cardBackSVG(b.id)}</div><b>${esc(b.name)}</b><span class="slot"></span>`;
      $('.slot', el).appendChild(priceBtn('back', b.id));
      el.classList.toggle('owned', P.owns('back', b.id));
    };
    render();
    items.push({ type: 'back', id: b.id, el, render });
    bl.appendChild(el);
  }

  // Accessoires
  const al = section('accessory', 'Accessoires', 'Für deinen Dino');
  for (const a of ACCESSORIES.filter((x) => x !== 'none')) {
    const el = h(`<article class="grid-item acc"></article>`);
    const render = () => {
      el.innerHTML = `<div class="acc-d">${dinoSVG({ ...P.S.avatar, accessory: a, mood: 'happy' })}</div><b>${esc(ACCESSORY_NAMES[a])}</b><span class="slot"></span>`;
      $('.slot', el).appendChild(priceBtn('accessory', a));
      el.classList.toggle('owned', P.owns('accessory', a));
    };
    render();
    items.push({ type: 'accessory', id: a, el, render });
    al.appendChild(el);
  }

  if (params.section) {
    const s = $(`[data-sec="${params.section}"]`, sc);
    if (s) sc.scrollTop = s.offsetTop - 8;
  }
});

// ---------- Dino-Editor ----------
screen('avatar', (root, params = {}) => {
  const from = params.from || 'home';
  root.appendChild(topbar('Dein Dino', { back: () => go(from) }));
  const sc = h(`<div class="scroll av-scroll"></div>`);
  root.appendChild(sc);
  const A = P.S.avatar;
  const stage = h(`<section class="av-stage"><div class="av-disc"></div><div class="av-dino bob"></div><div class="av-name"></div></section>`);
  sc.appendChild(stage);
  const sp = h(`<section class="pre-sec"><h3>Art</h3><div class="sp-grid"></div></section>`);
  const co = h(`<section class="pre-sec"><h3>Farbe</h3><div class="col-grid">${AVATAR_COLORS.map((c) => `<button class="sw" data-c="${c}" style="--c:${c}" aria-label="Farbe ${c}"></button>`).join('')}</div></section>`);
  const ac = h(`<section class="pre-sec"><div class="sec-h"><h3>Accessoire</h3><span class="muted">Mehr im Laden</span></div><div class="acc-grid"></div></section>`);
  sc.append(sp, co, ac);

  const refresh = (bounce) => {
    $('.av-dino', stage).innerHTML = dinoSVG({ ...A, mood: 'cheer' });
    $('.av-name', stage).innerHTML = `<b>${esc(SPECIES_NAMES[A.species] || '')}</b><span class="muted">${A.accessory && A.accessory !== 'none' ? esc(ACCESSORY_NAMES[A.accessory]) : 'ohne Schmuck'}</span>`;
    if (bounce) pop($('.av-dino', stage));
    $('.sp-grid', sp).innerHTML = SPECIES.map((s) => `<button class="sp ${s === A.species ? 'on' : ''}" data-s="${s}" aria-label="${esc(SPECIES_NAMES[s])}">${dinoSVG({ species: s, color: A.color, mood: 'happy' })}</button>`).join('');
    for (const b of $$('.sw', co)) b.classList.toggle('on', b.dataset.c.toLowerCase() === String(A.color).toLowerCase());
    $('.acc-grid', ac).innerHTML = ACCESSORIES.map((a) => {
      const own = P.owns('accessory', a);
      return `<button class="acc-b ${a === A.accessory ? 'on' : ''} ${own ? '' : 'locked'}" data-a="${a}" aria-label="${esc(ACCESSORY_NAMES[a])}">${a === 'none' ? `<span class="acc-none">${icon('close')}</span>` : dinoSVG({ species: A.species, color: A.color, accessory: a, mood: 'happy' })}${own ? '' : `<span class="lock-disc sm">${icon('lock')}</span>`}<small>${esc(ACCESSORY_NAMES[a])}</small></button>`;
    }).join('');
  };
  refresh(false);
  const set = (patch) => {
    P.setAvatar(patch);
    refresh(true);
  };
  // Delegierte Klicks (Gitter werden bei jeder Änderung neu gebaut)
  const delegate = (el, sel, fn) =>
    el.addEventListener('click', (e) => {
      const b = e.target.closest(sel);
      if (!b) return;
      initAudio();
      sfx('tap');
      fn(b);
    });
  delegate(sp, '.sp', (b) => set({ species: b.dataset.s }));
  delegate(co, '.sw', (b) => set({ color: b.dataset.c }));
  delegate(ac, '.acc-b', (b) => {
    if (b.classList.contains('locked')) {
      toast(ACCESSORY_NAMES[b.dataset.a] + ' gibt es im Laden.');
      return;
    }
    P.equip('accessory', b.dataset.a);
    refresh(true);
  });
  const foot = h(`<div class="pre-foot"><button class="btn primary big block">${icon('check')} Fertig</button></div>`);
  tap(foot.firstElementChild, () => go(from));
  root.appendChild(foot);
});
