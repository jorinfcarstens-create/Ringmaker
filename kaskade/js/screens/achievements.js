// Kaskade – Erfolge (gestuft) und Statistik mit Titel-Leiter.
import { h, $, $$, tap, screen, go, esc, topbar } from '../ui.js';
import { icon } from '../art.js';
import * as P from '../progress.js';
import { ACHIEVEMENTS, TITLES, ALBUM } from '../data.js';
import { withTabs, segmented, growBars, bar, nf } from './common.js';

const TIER_COL = ['#E8DFCB', '#D08B4E', '#B9C6CF', '#F7B500', '#9B6DDE'];
let lastTab = 'ach';

function achRow(a) {
  const s = P.achState(a);
  const ratio = s.done ? 1 : Math.min(1, s.value / s.goal);
  const pips = Array.from({ length: s.tiers }, (_, i) => `<i class="${i < s.tier ? 'on' : ''}" style="--c:${TIER_COL[Math.min(4, i + 1)]}"></i>`).join('');
  const reward = s.done ? '' : a.shells[s.tier];
  const desc = a.desc.replace('{n}', nf(s.goal));
  return {
    ratio,
    done: s.done,
    html: `<article class="ach ${s.done ? 'done' : ''} ${ratio >= 0.75 && !s.done ? 'close' : ''}">
      <span class="ach-ic" style="--c:${TIER_COL[Math.min(4, s.tier)]}">${icon(a.icon)}${s.tier ? `<span class="ach-t">${s.tier}</span>` : ''}</span>
      <div class="grow">
        <div class="ach-top"><b>${esc(a.name)}</b><span class="pips">${pips}</span></div>
        <p>${esc(desc)}</p>
        ${s.done ? `<span class="ach-done">${icon('check')} Gemeistert – alle ${s.tiers} Stufen</span>` : `<div class="ach-prog">${bar(Math.min(s.value, s.goal), s.goal)}<span class="ach-v">${nf(Math.min(s.value, s.goal))}/${nf(s.goal)}</span><span class="ach-rw">+${nf(reward)}${icon('shell')}</span></div>`}
      </div>
    </article>`,
  };
}

screen('achievements', (root, params = {}) => {
  withTabs(root, 'achievements');
  root.appendChild(topbar('Erfolge'));
  const segWrap = h(`<div class="seg-wrap"></div>`);
  segWrap.appendChild(
    segmented(
      [
        { id: 'ach', label: 'Erfolge' },
        { id: 'stats', label: 'Statistik' },
      ],
      params.tab || lastTab,
      (id) => show(id),
    ),
  );
  root.appendChild(segWrap);
  const sc = h(`<div class="scroll ach-scroll"></div>`);
  root.appendChild(sc);
  const panes = {};
  const builders = { ach: buildAch, stats: buildStats };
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
  show(params.tab || lastTab);
});

function buildAch() {
  const rows = ACHIEVEMENTS.map(achRow);
  const tiersAll = ACHIEVEMENTS.reduce((n, a) => n + a.goals.length, 0);
  const tiersGot = ACHIEVEMENTS.reduce((n, a) => n + Math.min(a.goals.length, P.S.ach[a.id] || 0), 0);
  const mastered = rows.filter((r) => r.done).length;
  const open = rows.filter((r) => !r.done).sort((a, b) => b.ratio - a.ratio);
  const done = rows.filter((r) => r.done);
  const pane = h(`<div class="pane">
    <div class="ach-sum panel">
      <span class="sum-ic">${icon('trophy')}</span>
      <div class="grow"><b>${tiersGot} von ${tiersAll} Stufen</b>${bar(tiersGot, tiersAll, 'fat sun')}<span class="muted">${mastered ? mastered + ' Erfolge gemeistert' : 'Jede Stufe bringt Muscheln'}</span></div>
    </div>
    ${open.length ? `<h3 class="list-h">Als Nächstes</h3><div class="ach-list">${open.map((r) => r.html).join('')}</div>` : ''}
    ${done.length ? `<h3 class="list-h gold">${icon('crown')} Gemeistert</h3><div class="ach-list">${done.map((r) => r.html).join('')}</div>` : ''}
  </div>`);
  return pane;
}

function buildStats() {
  const st = (k) => P.stat(k);
  const games = st('games'),
    wins = st('wins');
  const rate = games ? Math.round((wins / games) * 100) : 0;
  const tiles = [
    ['cards', 'Partien', nf(games), '#4AA8F0'],
    ['trophy', 'Siege', nf(wins), '#3DBB78'],
    ['chart', 'Siegquote', games ? rate + ' %' : '–', '#9B6DDE'],
    ['flame', 'Beste Siegesserie', nf(st('winStreakBest')), '#FF6F61'],
    ['chart', 'Längste Kette', nf(st('maxChain')), '#F7B500'],
    ['cards', 'Karten gespielt', nf(st('cardsPlayed')), '#2FB7B0'],
    ['tower', 'Kaskaden', nf(st('cascades')), '#5B7FE0'],
    ['star', 'Farbläufe', nf(st('farblauf')), '#FF9A5C'],
    ['calendar', 'Tagesserie', nf(P.dailyStreak()) + (st('dailyStreakBest') > P.dailyStreak() ? ` <small>(Rekord ${nf(st('dailyStreakBest'))})</small>` : ''), '#FF6F61'],
    ['tower', 'Turm-Rekord', st('towerBest') ? 'Etage ' + nf(st('towerBest')) : '–', '#9B6DDE'],
    ['book', 'Album', P.albumCount() + '/' + ALBUM.length, '#3DBB78'],
    ['star', 'Sterne', P.totalStars() + '/96', '#F7B500'],
  ];
  const lvl = P.S.level;
  const cur = TITLES.filter((t) => t.level <= lvl).at(-1);
  const nextT = P.nextTitle(lvl);
  const pane = h(`<div class="pane">
    <div class="stat-grid">${tiles.map(([ic, l, v, c]) => `<div class="stat" style="--c:${c}"><span class="stat-ic">${icon(ic)}</span><b>${v}</b><span>${l}</span></div>`).join('')}</div>
    <h3 class="list-h">Deine Titel</h3>
    <div class="ladder panel">
      <div class="lad-now"><span class="lvl-badge"><small>Stufe</small><b>${lvl}</b></span><div class="grow"><b>${esc(cur.title)}</b><span class="muted">${nextT ? `Nächster Titel: ${esc(nextT.title)} ab Stufe ${nextT.level}` : 'Du trägst den höchsten Titel!'}</span>${nextT ? bar(lvl - cur.level, nextT.level - cur.level, 'thin') : ''}</div></div>
      <ol class="lad-list">${ladder(lvl).map((t) => `<li class="${t.level <= lvl ? (t === cur ? 'cur' : 'got') : t === nextT ? 'next' : ''}"><span class="lad-l">${t.level}</span><span class="grow">${esc(t.title)}</span>${t.level <= lvl ? icon('check') : t === nextT ? `<small>als Nächstes</small>` : icon('lock')}</li>`).join('')}</ol>
      ${TITLES.filter((t) => t.level > lvl).length > 4 ? `<p class="lad-more muted">… und noch ${TITLES.filter((t) => t.level > lvl).length - 4} weitere Titel bis Stufe ${TITLES.at(-1).level}</p>` : ''}
    </div>
  </div>`);
  return pane;
}

// Alle erreichten Titel (die ältesten zusammengefasst) und die nächsten vier.
function ladder(lvl) {
  const got = TITLES.filter((t) => t.level <= lvl);
  const ahead = TITLES.filter((t) => t.level > lvl).slice(0, 4);
  return [...got.slice(-6), ...ahead];
}
