// Kaskade – Sammlung: Decks, Kartenrücken und das Babydino-Album.
import { h, $, $$, tap, screen, go, esc, topbar, modal, toast } from '../ui.js';
import { icon, dinoSVG, eggSVG, cardSVG, cardBackSVG, BACKS, DECKS, SPECIES_NAMES } from '../art.js';
import { setTheme, sfx, initAudio } from '../audio.js';
import * as P from '../progress.js';
import { REGIONS, ALBUM } from '../data.js';
import { withTabs, segmented, shellPill, growBars, bar, nf, burst } from './common.js';

const DECK_IDS = ['nest', 'vulkan', 'eiszeit', 'urmeer', 'klippen', 'museum'];
const RARITY = ['', 'Häufig', 'Selten', 'Sehr selten'];
let lastTab = 'decks';

export function deckFan(id, n = 5) {
  const cards = [1, 16 + 4, 32 + 7, 48 + 10, 0];
  const show = cards.slice(0, n);
  return `<div class="fan" aria-hidden="true">${show.map((c, i) => `<div class="card fan-c" style="--i:${i - (show.length - 1) / 2}">${cardSVG(c, id)}</div>`).join('')}</div>`;
}
export const deckRegion = (id) => REGIONS.find((r) => r.deck === id);

screen('collection', (root, params = {}) => {
  withTabs(root, 'collection');
  const tb = topbar('Sammlung');
  const right = h(`<div class="tb-right"></div>`);
  right.appendChild(shellPill());
  tb.appendChild(right);
  root.appendChild(tb);
  const tab = params.tab || lastTab;
  const seg = segmented(
    [
      { id: 'decks', label: 'Decks' },
      { id: 'backs', label: 'Rücken' },
      { id: 'album', label: 'Album' },
    ],
    tab,
    (id) => show(id),
  );
  const segWrap = h(`<div class="seg-wrap"></div>`);
  segWrap.appendChild(seg);
  root.appendChild(segWrap);
  const sc = h(`<div class="scroll col-scroll"></div>`);
  root.appendChild(sc);
  const panes = {};
  const builders = { decks: buildDecks, backs: buildBacks, album: buildAlbum };
  function show(id) {
    lastTab = id;
    if (!panes[id]) {
      panes[id] = builders[id]();
      sc.appendChild(panes[id]);
      growBars(panes[id]);
    }
    for (const k in panes) panes[k].hidden = k !== id;
    sc.scrollTop = 0;
  }
  show(tab);

  // ---------- Decks ----------
  function buildDecks() {
    const pane = h(`<div class="pane decks"></div>`);
    const render = () => {
      pane.innerHTML = '';
      for (const id of DECK_IDS) {
        const d = DECKS[id];
        const own = P.owns('deck', id);
        const on = P.S.deck === id;
        const reg = deckRegion(id);
        const el = h(`<article class="deck-card panel ${own ? '' : 'locked'} ${on ? 'on' : ''}" style="--deck:${d.colors[0].main}">
          <div class="deck-stage" style="background:${d.table.bg}">${deckFan(id)}${own ? '' : `<span class="lock-disc">${icon('lock')}</span>`}</div>
          <div class="deck-body">
            <div class="row"><h3 class="grow">${esc(d.name)}</h3>${on ? `<span class="pill on-pill">${icon('check')} Im Spiel</span>` : ''}</div>
            <p class="muted">${esc(d.desc)}</p>
            <div class="deck-act"></div>
          </div>
        </article>`);
        const act = $('.deck-act', el);
        if (own && !on) {
          act.appendChild(tap(h(`<button class="btn small primary">Auswählen</button>`), (e) => {
            P.equip('deck', id);
            setTheme(id);
            render();
            burst($(`.deck-card.on .deck-stage`, pane), 10);
            toast('Deck „' + d.name + '“ liegt jetzt auf dem Tisch.');
          }));
        } else if (!own) {
          act.appendChild(h(`<span class="lock-why">${icon('map')} Kommt mit ${esc(reg ? reg.name : 'der Reise')}</span>`));
          act.appendChild(tap(h(`<button class="btn small sun">${icon('shell')} ${nf(P.price('deck', id))}</button>`), () => go('shop', { section: 'deck' })));
        }
        pane.appendChild(el);
      }
    };
    render();
    return pane;
  }

  // ---------- Kartenrücken ----------
  function buildBacks() {
    const pane = h(`<div class="pane backs"><p class="pane-intro muted">Tippe einen Rücken an, um ihn zu benutzen. Neue gibt's im Laden.</p><div class="back-grid"></div></div>`);
    const grid = $('.back-grid', pane);
    const render = () => {
      grid.innerHTML = '';
      for (const b of BACKS) {
        const own = P.owns('back', b.id);
        const on = P.S.back === b.id;
        const el = h(`<button class="back-tile ${own ? '' : 'locked'} ${on ? 'on' : ''}" aria-label="${esc(b.name)}">
          <div class="card">${cardBackSVG(b.id)}</div>
          ${on ? `<span class="tick">${icon('check')}</span>` : ''}${own ? '' : `<span class="lock-disc sm">${icon('lock')}</span>`}
          <b>${esc(b.name)}</b>
        </button>`);
        tap(el, () => {
          if (own) {
            if (on) return;
            P.equip('back', b.id);
            render();
            burst($('.back-tile.on .card', grid), 8);
          } else if (DECKS[b.id]) toast('Dieser Rücken kommt mit dem Deck „' + DECKS[b.id].name + '“.');
          else go('shop', { section: 'back' });
        });
        grid.appendChild(el);
      }
    };
    render();
    return pane;
  }

  // ---------- Album ----------
  function buildAlbum() {
    const total = P.albumCount();
    const pane = h(`<div class="pane album">
      <div class="album-head panel">
        <span class="album-ic">${icon('book')}</span>
        <div class="grow"><b>${total} von 72 Babydinos</b>${bar(total, 72, 'fat')}<span class="muted">Jeder Sieg bringt einen Fund. Doppelte geben Muscheln.</span></div>
      </div>
    </div>`);
    for (const id of DECK_IDS) {
      const items = ALBUM.filter((a) => a.deck === id);
      const own = P.owns('deck', id);
      const found = items.filter((a) => P.S.album[a.id]).length;
      const grp = h(`<section class="album-grp ${own ? '' : 'locked'}">
        <div class="grp-h"><h3>${esc(DECKS[id].name)}</h3><span class="grp-n ${found === 12 ? 'full' : ''}">${found}/12</span></div>
        ${bar(found, 12, 'thin')}
        ${own ? '' : `<p class="grp-lock">${icon('lock')} Schalte das Deck „${esc(DECKS[id].name)}“ frei, dann schlüpfen hier neue Dinos.</p>`}
        <div class="album-grid"></div>
      </section>`);
      const g = $('.album-grid', grp);
      let html = '';
      for (const a of items) {
        const n = P.S.album[a.id] || 0;
        if (n)
          html += `<button class="alb has r${a.rarity}" data-id="${a.id}"><span class="alb-d">${dinoSVG({ species: a.species, color: a.color, accessory: a.accessory, skeleton: id === 'museum', mood: 'happy' })}${a.rarity > 1 ? `<span class="alb-r">${'★'.repeat(a.rarity)}</span>` : ''}</span><b>${esc(a.name)}</b>${n > 1 ? `<span class="alb-n">×${n}</span>` : ''}</button>`;
        else html += `<button class="alb none" data-id="${a.id}" aria-label="Noch nicht gefunden"><span class="alb-d">${eggSVG({ color: own ? '#E8DFCB' : '#DDD5C2' })}<i>?</i></span><b>???</b></button>`;
      }
      g.innerHTML = html;
      pane.appendChild(grp);
    }
    // ein Listener für alle Kacheln
    pane.addEventListener('click', (e) => {
      const b = e.target.closest('.alb');
      if (!b) return;
      initAudio();
      sfx('tap');
      const a = ALBUM.find((x) => x.id === b.dataset.id);
      if (b.classList.contains('has')) detail(a);
      else toast(P.owns('deck', a.deck) ? 'Noch nicht geschlüpft. Gewinne Partien, um es zu finden!' : 'Gehört zum Deck „' + DECKS[a.deck].name + '“.');
    });
    return pane;
  }
});

function detail(a) {
  const n = P.S.album[a.id] || 0;
  modal({
    title: '',
    html: `<div class="alb-detail r${a.rarity}">
      <div class="alb-big bob">${dinoSVG({ species: a.species, color: a.color, accessory: a.accessory, skeleton: a.deck === 'museum', mood: 'cheer' })}</div>
      <h2>${esc(a.name)}</h2>
      <div class="alb-meta"><span class="pill">${'★'.repeat(a.rarity)} ${RARITY[a.rarity]}</span><span class="pill">${esc(SPECIES_NAMES[a.species] || a.species)}</span></div>
      <p class="alb-fact">${esc(a.fact)}</p>
      <p class="muted">${n === 1 ? 'Einmal gefunden' : n + '× gefunden'} · Deck ${esc(DECKS[a.deck].name)}</p>
    </div>`,
    buttons: [{ label: 'Süß!', cls: 'primary', value: true }],
  });
}
