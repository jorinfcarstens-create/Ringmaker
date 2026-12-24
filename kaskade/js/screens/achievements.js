// Kaskade – Erfolge (was fast geschafft ist, steht oben) und Statistik mit Titeln.
import { h, screen, esc, topbar } from '../ui.js';
import { icon } from '../art.js';
import * as P from '../progress.js';
import { ACHIEVEMENTS, TITLES, ALBUM } from '../data.js';
import { withTabs, banner, segmented, bar, nf } from './common.js';

let lastTab = 'ach';

function row(a) {
  const s = P.achState(a);
  const ratio = s.done ? 1 : Math.min(1, s.value / s.goal);
  return {
    ratio,
    done: s.done,
    html: `<article class="ach ${s.done ? 'done' : ''}"><span class="ach-ic t${s.done ? 4 : Math.min(3, s.tier)}">${icon(a.icon)}</span><div class="grow"><b>${esc(a.name)}</b><p>${esc(a.desc.replace('{n}', nf(s.goal)))}</p>${s.done ? '' : `<div class="ach-prog">${bar(Math.min(s.value, s.goal), s.goal)}<span>${nf(Math.min(s.value, s.goal))}/${nf(s.goal)}</span></div>`}</div>${s.done ? `<span class="tick">${icon('check')}</span>` : `<span class="price">${icon('shell')}${nf(a.shells[s.tier])}</span>`}</article>`,
  };
}

screen('achievements', (root, params = {}) => {
  withTabs(root, 'achievements');
  const rows = ACHIEVEMENTS.map(row);
  const all = ACHIEVEMENTS.reduce((n, a) => n + a.goals.length, 0);
  const got = ACHIEVEMENTS.reduce((n, a) => n + Math.min(a.goals.length, P.S.ach[a.id] || 0), 0);
  banner(root, topbar('Erfolge', { right: h(`<span class="count">${icon('trophy')}<span>${got} von ${all}</span></span>`) }));
  if (params.tab) lastTab = params.tab;
  root.appendChild(segmented([{ id: 'ach', label: 'Erfolge' }, { id: 'stats', label: 'Statistik' }], lastTab, (id) => show(id)));
  const sc = h('<div class="scroll"></div>');
  root.appendChild(sc);
  function show(id) {
    lastTab = id;
    sc.innerHTML = '';
    sc.scrollTop = 0;
    sc.appendChild(id === 'ach' ? buildAch() : buildStats());
  }
  show(lastTab);

  function buildAch() {
    const open = rows.filter((r) => !r.done).sort((a, b) => b.ratio - a.ratio);
    const done = rows.filter((r) => r.done);
    return h(`<div class="pane"><div class="list">${open.map((r) => r.html).join('')}</div>${done.length ? `<h3 class="sub">Gemeistert</h3><div class="list">${done.map((r) => r.html).join('')}</div>` : ''}</div>`);
  }
});

function buildStats() {
  const st = (k) => P.stat(k);
  const games = st('games'), wins = st('wins');
  const lvl = P.S.level;
  const cur = TITLES.filter((t) => t.level <= lvl).at(-1);
  const next = P.nextTitle(lvl);
  const rowsOf = [
    ['Partien', nf(games)],
    ['Siege', nf(wins) + (games ? ` (${Math.round((wins / games) * 100)} %)` : '')],
    ['Siegesserie', nf(P.S.streak) + (st('winStreakBest') ? `, Rekord ${nf(st('winStreakBest'))}` : '')],
    ['Längste Kette', st('maxChain') ? nf(st('maxChain')) + ' Karten' : 'Noch keine'],
    ['Gespielte Karten', nf(st('cardsPlayed'))],
    ['Fertige Kaskaden', nf(st('cascades'))],
    ['Tage in Folge', nf(P.dailyStreak()) + (st('dailyStreakBest') ? `, Rekord ${nf(st('dailyStreakBest'))}` : '')],
    ['Höchste Turmetage', st('towerBest') ? nf(st('towerBest')) : 'Noch keine'],
    ['Sterne', P.totalStars() + ' von 96'],
    ['Babydinos', P.albumCount() + ' von ' + ALBUM.length],
  ];
  return h(`<div class="pane">
    <div class="title-card"><small>Stufe ${lvl}</small><h2>${esc(cur.title)}</h2>${next ? `${bar(lvl - cur.level, next.level - cur.level)}<p>Mit Stufe ${next.level} wirst du ${esc(next.title)}.</p>` : '<p>Höher geht es nicht. Du trägst den letzten Titel.</p>'}</div>
    <dl class="facts">${rowsOf.map(([l, v]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>
  </div>`);
}
