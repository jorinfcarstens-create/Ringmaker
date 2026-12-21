// Kaskade – Vor der Partie: Gegner, Regeln, Sternziele, Talisman, „Los geht's“.
import { h, $, $$, tap, screen, go, esc, topbar } from '../ui.js';
import { icon, DECKS } from '../art.js';
import * as P from '../progress.js';
import { TALISMANS, OPPONENTS, REGIONS } from '../data.js';
import { DEFAULTS } from '../engine.js';
import { oppDino, clawsHTML, TIERS, TIER_COLORS } from './common.js';

// Freundliche Regel-Schnipsel – nur was vom Standard abweicht (Schatzstapel immer, er bestimmt die Länge).
export function ruleChips(rules) {
  const r = { ...DEFAULTS, ...rules };
  const out = [];
  if (r.stocks) out.push({ ic: 'gift', t: `Dein Schatz: ${r.stocks[0]} Karten`, s: `Gegner: ${r.stocks[1]}`, hot: true });
  else out.push({ ic: 'gift', t: `${r.stock} Schatzkarten`, s: r.stock <= 10 ? 'kurze Partie' : r.stock >= 18 ? 'lange Partie' : '' });
  if (r.cascades !== DEFAULTS.cascades) out.push({ ic: 'tower', t: `${r.cascades} Kaskaden`, s: r.cascades < DEFAULTS.cascades ? 'eng' : 'viel Platz' });
  if (r.comets !== DEFAULTS.comets) out.push({ ic: 'comet', t: r.comets === 0 ? 'Keine Kometen' : r.comets < DEFAULTS.comets ? `Nur ${r.comets} Kometen` : `${r.comets} Kometen`, s: r.comets > DEFAULTS.comets ? 'Joker-Regen' : '' });
  if (r.discards !== DEFAULTS.discards) out.push({ ic: 'cards', t: `${r.discards} Ablagen`, s: '' });
  if (r.hand !== DEFAULTS.hand) out.push({ ic: 'cards', t: `${r.hand} Handkarten`, s: '' });
  if (r.farblauf !== DEFAULTS.farblauf) out.push({ ic: 'star', t: r.farblauf === 0 ? 'Keine Läufe' : `Lauf bei jeder ${r.farblauf}. Karte`, s: '' });
  return out;
}

const GOALS = (m) => [
  { bit: 1, t: 'Gewinne die Partie' },
  { bit: 2, t: `Schaffe eine Kette ab ${m.goals.chain} Karten` },
  { bit: 4, t: `Gewinne mit ${m.goals.lead}+ Karten Vorsprung` },
];

screen('prematch', (root, params = {}) => {
  const kind = params.kind || 'free';
  const match = P.matchConfig(kind, params.id);
  const o = match.opp;
  const full = OPPONENTS.find((x) => x.id === o.id);
  const region = full ? full.region : 'lichtung';
  const backTo = () => (params.from ? go(params.from) : kind === 'journey' ? go('map', { region }) : go('home'));
  const titles = { journey: match.title, daily: 'Tagesaufgabe', tower: 'Sternenturm', free: 'Freies Spiel' };
  root.appendChild(topbar(titles[kind] || match.title, { back: backTo }));

  const sc = h(`<div class="scroll pre-scroll"></div>`);
  root.appendChild(sc);

  // ---- Bühne ----
  let kicker = '';
  if (kind === 'daily') kicker = `${icon('calendar')} ${esc(match.title.replace('Tagesaufgabe: ', ''))}`;
  else if (kind === 'tower') kicker = `${icon('tower')} Etage ${match.id}`;
  else if (kind === 'journey' && o.boss) kicker = `${icon('crown')} Boss der Region`;
  else if (kind === 'journey') {
    const list = P.regionOpps(region);
    kicker = `Station ${list.findIndex((x) => x.id === o.id) + 1} von ${list.length}`;
  } else kicker = `${icon('play')} Ohne Sterne, nur zum Spaß`;
  const stage = h(`<section class="stage ${o.boss ? 'boss' : ''}">
    <div class="stage-art" style="background:${(DECKS[REGIONS.find((r) => r.id === region)?.deck] || DECKS.nest).table.bg}"><i class="stage-ground"></i><i class="stage-spark s1"></i><i class="stage-spark s2"></i><i class="stage-spark s3"></i></div>
    <div class="stage-kicker">${kicker}</div>
    <div class="bubble">${esc(o.intro || '')}</div>
    <div class="stage-dino bob">${oppDino(o, { mood: 'happy', flip: true })}</div>
  </section>`);
  sc.appendChild(stage);

  const lvl = match.ai.level;
  const head = h(`<section class="opp-head">
    <h2>${esc(o.name)}</h2>
    <p class="muted">${esc(o.style || '')}</p>
    <div class="strength" style="--c:${TIER_COLORS[lvl]}">${clawsHTML(lvl)}<span class="tier-chip" style="--c:${TIER_COLORS[lvl]}">${TIERS[lvl]}</span></div>
  </section>`);
  sc.appendChild(head);

  // ---- Regeln ----
  const chips = ruleChips(match.rules);
  const rules = h(`<section class="pre-sec">
    <h3>Regeln</h3>
    <div class="chips">${chips.map((c) => `<span class="chip ${c.hot ? 'hot' : ''}">${icon(c.ic)}<span><b>${esc(c.t)}</b>${c.s ? `<small>${esc(c.s)}</small>` : ''}</span></span>`).join('')}</div>
    ${match.note ? `<p class="note">${icon('info')}<span>${esc(match.note.trim())}</span></p>` : ''}
  </section>`);
  sc.appendChild(rules);

  // ---- Sternziele ----
  const mask = kind === 'journey' ? P.starMask(o.id) : 0;
  const dailyDone = kind === 'daily' && P.dailyInfo().done;
  const goalsSub = { journey: mask === 7 ? 'Alle Sterne geholt!' : 'Jeder Stern zählt einzeln', daily: dailyDone ? 'Heute schon geschafft – spiel gern nochmal' : 'Sterne für deine Tagesliste', tower: 'Gewinne, um eine Etage höher zu steigen', free: 'Nur für die Ehre' }[kind];
  const goals = h(`<section class="pre-sec">
    <div class="sec-h"><h3>Sterne</h3><span class="muted">${esc(goalsSub)}</span></div>
    <ul class="goals">${GOALS(match)
      .map((g) => {
        const got = mask & g.bit;
        return `<li class="${got ? 'got' : ''}"><span class="g-star">${icon(got ? 'star' : 'starEmpty')}</span><span class="grow">${esc(g.t)}</span>${got ? `<span class="g-ok">${icon('check')}</span>` : ''}</li>`;
      })
      .join('')}</ul>
  </section>`);
  sc.appendChild(goals);

  // ---- Talisman ----
  const owned = TALISMANS.filter((t) => P.owns('talisman', t.id));
  if (!owned.some((t) => t.id === match.talisman)) match.talisman = owned[0]?.id || 'blick';
  const tal = h(`<section class="pre-sec">
    <div class="sec-h"><h3>Talisman</h3><span class="muted">Einmal pro Partie</span></div>
    <div class="tal-row">${owned.map((t) => `<button class="tal ${t.id === match.talisman ? 'on' : ''}" data-id="${t.id}" aria-label="${esc(t.name)}"><span class="tal-ic">${icon(t.icon)}</span><b>${esc(t.name)}</b></button>`).join('')}${owned.length < TALISMANS.length ? `<button class="tal more" aria-label="Mehr Talismane im Laden"><span class="tal-ic">${icon('plus')}</span><b>Laden</b></button>` : ''}</div>
    <p class="tal-desc"></p>
  </section>`);
  const desc = $('.tal-desc', tal);
  const showDesc = () => (desc.textContent = TALISMANS.find((t) => t.id === match.talisman)?.desc || '');
  showDesc();
  for (const b of $$('.tal[data-id]', tal))
    tap(b, () => {
      if (P.equip('talisman', b.dataset.id)) match.talisman = b.dataset.id;
      for (const x of $$('.tal[data-id]', tal)) x.classList.toggle('on', x === b);
      showDesc();
    });
  const more = $('.tal.more', tal);
  if (more) tap(more, () => go('shop', { section: 'talisman' }));
  sc.appendChild(tal);

  // ---- Los ----
  const foot = h(`<div class="pre-foot"><button class="btn primary big block go-btn">${icon('play')} Los geht's</button></div>`);
  tap(foot.firstElementChild, () => go('game', { match }), 'pick');
  root.appendChild(foot);
});
