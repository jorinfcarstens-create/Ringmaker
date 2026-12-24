// Kaskade – Sammlung: Album, Decks, Kartenrücken, Talismane und der eigene Dino.
// Was noch fehlt, zeigt seinen Preis und lässt sich gleich hier holen.
import { h, $, $$, tap, screen, esc, topbar, modal, toast } from '../ui.js';
import { icon, dinoSVG, eggSVG, cardBackSVG, BACKS, DECKS, SPECIES, SPECIES_NAMES, ACCESSORIES, ACCESSORY_NAMES } from '../art.js';
import { sfx, initAudio } from '../audio.js';
import { scene } from '../scene.js';
import * as P from '../progress.js';
import { REGIONS, ALBUM, TALISMANS } from '../data.js';
import { withTabs, banner, segmented, shellCount, refreshShells, bar, burst, pop, deckFan, buyItem, equipItem, priceHTML } from './common.js';

const DECK_IDS = ['nest', 'vulkan', 'eiszeit', 'urmeer', 'klippen', 'museum'];
const RARITY = ['', 'Häufig', 'Selten', 'Sehr selten'];
export const AVATAR_COLORS = ['#FF8FB1', '#FF6F61', '#FF9A5C', '#F7B500', '#8FC74A', '#3DBB78', '#2FB7B0', '#4AA8F0', '#5B7FE0', '#9B6DDE', '#C79BEA', '#C98A4B'];
const TABS = [
  { id: 'album', label: 'Album' },
  { id: 'decks', label: 'Decks' },
  { id: 'backs', label: 'Rücken' },
  { id: 'talismans', label: 'Talismane' },
  { id: 'dino', label: 'Dino' },
];
let lastTab = 'album';

// Ein Klick-Hörer für viele Kacheln, deren Inhalt neu gebaut wird
function delegate(el, sel, fn) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest(sel);
    if (!b) return;
    initAudio();
    sfx('tap');
    fn(b);
  });
}

screen('collection', (root, params = {}) => {
  withTabs(root, 'collection');
  let head;
  const paintHead = () => {
    const el = banner(root, topbar('Sammlung', { right: shellCount() }));
    if (head) head.replaceWith(el);
    head = el;
  };
  paintHead();
  if (params.tab) lastTab = params.tab;
  root.appendChild(segmented(TABS, lastTab, (id) => show(id)));
  const sc = h('<div class="scroll"></div>');
  root.appendChild(sc);
  const builders = { album: buildAlbum, decks: buildDecks, backs: buildBacks, talismans: buildTalismans, dino: buildDino };
  function show(id) {
    lastTab = id;
    sc.innerHTML = '';
    sc.scrollTop = 0;
    sc.appendChild(builders[id]());
    const on = $('.seg-b.on', root);
    if (on) on.parentNode.scrollTo({ left: on.offsetLeft - on.parentNode.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' });
  }
  // Holen oder benutzen; render baut die Kacheln neu
  async function choose(type, id, render, text) {
    if (P.owns(type, id)) equipItem(type, id);
    else if (!(await buyItem(type, id, text))) return;
    if (type === 'deck') paintHead();
    render();
    refreshShells(root);
    burst($('.on .pic, .on.pic', sc), 10);
  }
  show(lastTab);

  function buildDecks() {
    const pane = h('<div class="pane decks"></div>');
    const render = () => {
      pane.innerHTML = DECK_IDS.map((id) => {
        const d = DECKS[id], own = P.owns('deck', id), on = P.S.deck === id;
        return `<button class="deck ${on ? 'on' : ''} ${own ? '' : 'locked'}" data-id="${id}"><span class="pic">${scene(id, { w: 360, h: 128, horizon: 0.56, zoom: 0.62 })}${deckFan(id, 5)}</span><span class="deck-t"><b>${esc(d.name)}</b>${on ? `<em>${icon('check')}Im Spiel</em>` : own ? '<em class="use">Benutzen</em>' : priceHTML('deck', id)}</span></button>`;
      }).join('');
    };
    render();
    delegate(pane, '.deck', (b) => {
      const id = b.dataset.id;
      const reg = REGIONS.find((r) => r.deck === id);
      if (P.S.deck !== id) choose('deck', id, render, `${DECKS[id].desc} Gibt es auch geschenkt, sobald du die Region ${reg.name} erreichst.`);
    });
    return pane;
  }

  function buildBacks() {
    const pane = h('<div class="pane grid3"></div>');
    const render = () => {
      pane.innerHTML = BACKS.map((b) => {
        const own = P.owns('back', b.id), on = P.S.back === b.id, withDeck = DECKS[b.id] && !own;
        return `<button class="item ${on ? 'on' : ''} ${own ? '' : 'locked'}" data-id="${b.id}"><span class="card pic">${cardBackSVG(b.id)}</span><b>${esc(b.name)}</b>${on ? `<em>${icon('check')}Im Spiel</em>` : own ? '' : withDeck ? '<small>Kommt mit dem Deck</small>' : priceHTML('back', b.id)}</button>`;
      }).join('');
    };
    render();
    delegate(pane, '.item', (b) => {
      const id = b.dataset.id;
      if (P.S.back === id) return;
      if (DECKS[id] && !P.owns('back', id)) return toast('Dieser Rücken gehört zum Deck ' + DECKS[id].name + '.');
      choose('back', id, render, 'So sehen deine Karten von hinten aus.');
    });
    return pane;
  }

  function buildTalismans() {
    const pane = h('<div class="pane"><p class="lead">Ein Talisman hilft dir einmal pro Partie.</p><div class="list"></div></div>');
    const list = $('.list', pane);
    const render = () => {
      list.innerHTML = TALISMANS.map((t) => {
        const own = P.owns('talisman', t.id), on = P.S.talisman === t.id;
        return `<button class="li ${on ? 'on' : ''}" data-id="${t.id}"><span class="tal-ic pic">${icon(t.icon)}</span><span class="grow"><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></span>${on ? `<span class="tick">${icon('check')}</span>` : own ? '' : priceHTML('talisman', t.id)}</button>`;
      }).join('');
    };
    render();
    delegate(pane, '.li', (b) => P.S.talisman !== b.dataset.id && choose('talisman', b.dataset.id, render, TALISMANS.find((t) => t.id === b.dataset.id).desc));
    return pane;
  }

  function buildDino() {
    const A = P.S.avatar;
    const pane = h(`<div class="pane dino"><div class="av-stage"></div><div class="row-x species"></div><div class="swatches">${AVATAR_COLORS.map((c) => `<button class="sw" data-c="${c}" style="--c:${c}" aria-label="Farbe ${c}"></button>`).join('')}</div><div class="grid4 accs"></div></div>`);
    const stage = $('.av-stage', pane);
    const render = (bounce) => {
      stage.innerHTML = `${scene(P.S.deck, { w: 360, h: 190, horizon: 0.72, zoom: 0.72 })}<div class="av-dino">${dinoSVG({ ...A, mood: 'cheer' })}</div>`;
      if (bounce !== false) pop($('.av-dino', stage));
      const sp = $('.species', pane), x = sp.scrollLeft;
      sp.innerHTML = SPECIES.map((s) => `<button class="sp ${s === A.species ? 'on' : ''}" data-s="${s}" aria-label="${esc(SPECIES_NAMES[s])}">${dinoSVG({ species: s, color: A.color, mood: 'happy' })}</button>`).join('');
      sp.scrollLeft = x;
      for (const b of $$('.sw', pane)) b.classList.toggle('on', b.dataset.c.toLowerCase() === String(A.color).toLowerCase());
      $('.accs', pane).innerHTML = ACCESSORIES.map((a) => {
        const own = P.owns('accessory', a), on = a === (A.accessory || 'none');
        return `<button class="item ${on ? 'on' : ''} ${own ? '' : 'locked'}" data-a="${a}"><span class="pic">${dinoSVG({ species: A.species, color: A.color, accessory: a, mood: 'happy' })}</span><b>${a === 'none' ? 'Ohne' : esc(ACCESSORY_NAMES[a])}</b>${own ? '' : priceHTML('accessory', a)}</button>`;
      }).join('');
    };
    render(false);
    const set = (patch) => {
      P.setAvatar(patch);
      render();
    };
    delegate(pane, '.sp', (b) => set({ species: b.dataset.s }));
    delegate(pane, '.sw', (b) => set({ color: b.dataset.c }));
    delegate(pane, '.accs .item', (b) => choose('accessory', b.dataset.a, render));
    return pane;
  }

  function buildAlbum() {
    const total = P.albumCount();
    const pane = h(`<div class="pane album"><div class="lead-row"><p class="lead">Jeder Sieg lässt einen Babydino schlüpfen.</p><b>${total} von ${ALBUM.length}</b></div>${bar(total, ALBUM.length)}</div>`);
    for (const id of DECK_IDS) {
      const items = ALBUM.filter((a) => a.deck === id);
      const own = P.owns('deck', id);
      const found = items.filter((a) => P.S.album[a.id]).length;
      pane.appendChild(
        h(`<section class="alb-sec"><div class="alb-h"><h3>${esc(DECKS[id].name)}</h3><span>${own || found ? found + ' von ' + items.length : `${icon('lock')} mit dem Deck`}</span></div>
        ${
          own || found
            ? `<div class="grid4">${items
                .map((a) => {
                  const n = P.S.album[a.id] || 0;
                  return n
                    ? `<button class="alb has r${a.rarity}" data-id="${a.id}">${dinoSVG({ species: a.species, color: a.color, accessory: a.accessory, skeleton: id === 'museum', mood: 'happy' })}<b>${esc(a.name)}</b></button>`
                    : `<button class="alb none" data-id="${a.id}" aria-label="Noch nicht gefunden">${eggSVG({ color: '#DCD6EA' })}</button>`;
                })
                .join('')}</div>`
            : ''
        }</section>`),
      );
    }
    delegate(pane, '.alb', (b) => {
      const a = ALBUM.find((x) => x.id === b.dataset.id);
      if (b.classList.contains('has')) detail(a);
      else toast('Dieses Ei ist noch zu. Gewinne Partien, dann schlüpft es.');
    });
    return pane;
  }
});

function detail(a) {
  const n = P.S.album[a.id] || 0;
  modal({
    html: `<div class="alb-detail"><div class="alb-big">${scene(a.deck, { w: 340, h: 200, horizon: 0.72, zoom: 0.75 })}<span class="bob">${dinoSVG({ species: a.species, color: a.color, accessory: a.accessory, skeleton: a.deck === 'museum', mood: 'cheer' })}</span></div>
      <h2>${esc(a.name)}</h2><p class="alb-kind">${esc(SPECIES_NAMES[a.species] || a.species)} · ${RARITY[a.rarity]} · ${n === 1 ? 'einmal gefunden' : n + '-mal gefunden'}</p><p>${esc(a.fact)}</p></div>`,
    buttons: [{ label: 'Süß!', cls: 'primary', value: true }],
  });
}
