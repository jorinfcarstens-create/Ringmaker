// Kaskade – Vor der Partie: Gegner in seiner Landschaft, darunter alles Wichtige auf einem Blatt.
import { h, $, $$, tap, screen, go, esc, topbar } from '../ui.js';
import { icon } from '../art.js';
import * as P from '../progress.js';
import { TALISMANS, OPPONENTS, REGIONS } from '../data.js';
import { landscape, oppDino, strengthHTML } from './common.js';

export const goalsOf = (m) => [
  { bit: 1, t: 'Gewinnen' },
  { bit: 2, t: `Kette ab ${m.goals.chain}` },
  { bit: 4, t: `${m.goals.lead} Karten Vorsprung` },
];

screen('prematch', (root, params = {}) => {
  const kind = params.kind || 'free';
  const match = P.matchConfig(kind, params.id);
  const o = match.opp;
  const region = OPPONENTS.find((x) => x.id === o.id)?.region || 'lichtung';
  const reg = REGIONS.find((r) => r.id === region);
  const back = () => (params.from ? go(params.from) : kind === 'journey' ? go('map', { region }) : go('home'));
  const title = { journey: reg.name, daily: 'Tagesaufgabe', tower: 'Etage ' + match.id, free: 'Freies Spiel' }[kind];
  const mask = kind === 'journey' ? P.starMask(o.id) : 0;
  const stock = match.rules.stocks ? match.rules.stocks[0] : match.rules.stock || 20;
  const note = (match.note || '').trim();

  const owned = TALISMANS.filter((t) => P.owns('talisman', t.id));
  if (!owned.some((t) => t.id === match.talisman)) match.talisman = owned[0]?.id || 'blick';

  root.appendChild(topbar(title, { back }));
  const wrap = h(`<div class="pre">
    <div class="pre-stage"><div class="pre-dino bob">${oppDino(o, { mood: 'happy' })}</div></div>
    <section class="sheet"><div class="sheet-in">
      <div class="pre-head"><h2>${o.boss ? icon('crown') : ''}${esc(o.name)}</h2>${strengthHTML(match.ai.level)}</div>
      <p class="pre-intro">„${esc(o.intro || '')}“</p>
      <p class="pre-rule ${note ? 'hot' : ''}">${icon(note ? 'info' : 'cards')}<span>${note ? esc(note) + ' ' : ''}${stock} Schatzkarten.</span></p>
      <ul class="goals">${goalsOf(match).map((g) => `<li class="${mask & g.bit ? 'got' : ''}">${icon(mask & g.bit ? 'star' : 'starEmpty')}<span>${esc(g.t)}</span></li>`).join('')}</ul>
      ${
        owned.length > 1
          ? `<div class="tals"><div class="tal-row">${owned.map((t) => `<button class="tal" data-id="${t.id}" aria-label="${esc(t.name)}"><span class="tal-ic">${icon(t.icon)}</span></button>`).join('')}</div><p class="tal-desc"></p></div>`
          : ''
      }</div>
      <button class="btn primary big block go-btn">Los geht’s</button>
    </section>
  </div>`);
  root.appendChild(wrap);
  const showTal = () => {
    const t = TALISMANS.find((x) => x.id === match.talisman);
    const p = $('.tal-desc', wrap);
    if (p) p.innerHTML = `<b>${esc(t.name)}</b> ${esc(t.desc)}`;
    for (const x of $$('.tal', wrap)) x.classList.toggle('on', x.dataset.id === match.talisman);
  };
  showTal();
  for (const b of $$('.tal', wrap))
    tap(b, () => {
      if (P.equip('talisman', b.dataset.id)) match.talisman = b.dataset.id;
      showTal();
    });
  tap($('.go-btn', wrap), () => go('game', { match }), 'pick');
  return landscape(root, reg.deck, { feet: () => $('.pre-dino', wrap), lift: 0.16 }).stop;
});
