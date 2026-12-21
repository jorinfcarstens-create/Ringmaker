// Kaskade – Die Reise: ein gewundener Pfad durch sechs Regionen.
import { h, $, $$, tap, screen, go, esc, toast, topbar, starsHTML } from '../ui.js';
import { icon, dinoSVG, eggSVG, regionArt } from '../art.js';
import * as P from '../progress.js';
import { REGIONS } from '../data.js';
import { withTabs, starPill, oppDino, MEDALS, TIERS } from './common.js';

const STEP = 128; // Abstand der Stationen
const MEDAL_COL = ['', '#D08B4E', '#B9C6CF', '#F7B500'];
const EGG_COLS = { lichtung: '#BFE7C8', vulkan: '#FFC9A8', eiszeit: '#D6EEFF', urmeer: '#BFEFEA', klippen: '#FFE3B0', museum: '#EADFC6' };

function lockText(info) {
  const parts = [];
  if (info.stars) parts.push('Noch ' + info.stars + (info.stars === 1 ? ' Stern' : ' Sterne'));
  if (info.boss) parts.push('Besiege zuerst ' + info.boss);
  return parts.join(' · ');
}

screen('map', (root, params = {}) => {
  withTabs(root, 'map');
  const right = h(`<div class="tb-right"></div>`);
  right.appendChild(starPill());
  const tb = topbar('Reise');
  tb.appendChild(right);
  root.appendChild(tb);
  const sc = h(`<div class="scroll map-scroll"></div>`);
  root.appendChild(sc);

  const W = Math.max(280, (sc.clientWidth || 358) - 32);
  const next = P.nextOpponent();
  let firstLockedShown = false;
  let target = null;

  REGIONS.forEach((reg, ri) => {
    const opps = P.regionOpps(reg.id);
    const open = P.regionUnlocked(reg.id);
    const got = opps.reduce((n, o) => n + P.starsOf(o.id), 0);
    const max = opps.length * 3;
    const info = open ? null : P.regionLockInfo(reg.id);
    const teaser = !open && !firstLockedShown;
    if (!open) firstLockedShown = true;
    const complete = got === max;

    const sec = h(`<section class="region ${open ? '' : 'locked'} ${teaser ? 'teaser' : ''}" data-region="${reg.id}">
      <div class="reg-banner">
        <div class="reg-art">${regionArt(reg.id)}</div>
        <div class="reg-num">${ri + 1}</div>
        <div class="reg-cap">
          <h2>${esc(reg.name)}</h2>
          <span class="pill reg-stars ${complete ? 'full' : ''}">${icon('star')}<span>${got}/${max}</span></span>
        </div>
        ${open ? '' : `<div class="reg-lock"><span class="lock-disc">${icon('lock')}</span></div>`}
      </div>
      <p class="reg-blurb">${esc(reg.blurb)}</p>
      ${info ? `<div class="reg-why">${icon('lock')}<span>${esc(lockText(info))}</span></div>` : ''}
    </section>`);

    // Pfad mit Stationen
    const n = opps.length;
    const xs = opps.map((_, i) => 0.5 + 0.27 * Math.sin((i * Math.PI) / 2 + (ri % 2 ? Math.PI : 0)));
    const H = 70 + (n - 1) * STEP + 120;
    const pts = xs.map((x, i) => [x * W, 66 + i * STEP]);
    let d = `M${W / 2} 0`;
    let px = W / 2,
      py = 0;
    for (const [x, y] of pts) {
      const m = (y - py) / 2;
      d += ` C${px} ${py + m} ${x} ${y - m} ${x} ${y}`;
      px = x;
      py = y;
    }
    d += ` C${px} ${py + 60} ${W / 2} ${H - 60} ${W / 2} ${H}`;
    // erledigter Abschnitt bis zur letzten besiegten Station
    const path = h(`<div class="path" style="height:${H}px">
      <svg class="trail" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
        <path d="${d}" class="trail-bg"/><path d="${d}" class="trail-dash"/>
      </svg>
    </div>`);
    opps.forEach((o, i) => {
      const unlocked = P.opponentUnlocked(o.id);
      const stars = P.starsOf(o.id);
      const med = P.medal(o.id);
      const isNext = next && next.id === o.id;
      const [x, y] = pts[i];
      const cls = ['stop', o.boss ? 'boss' : '', unlocked ? 'open' : 'closed', isNext ? 'next' : '', stars === 3 ? 'perfect' : ''].join(' ');
      const face = unlocked
        ? oppDino(o, { mood: stars ? 'happy' : 'think', flip: x > W / 2 })
        : `<span class="egg">${eggSVG({ color: EGG_COLS[reg.id], cracked: open ? 1 : 0 })}</span>`;
      const st = h(`<button class="${cls}" style="left:${x}px;top:${y}px" data-id="${o.id}" aria-label="${esc(unlocked ? o.name : 'Gesperrt')}">
        <span class="disc">${face}${o.boss ? `<span class="crown">${icon('crown')}</span>` : ''}${med ? `<span class="medal m${med}" style="--m:${MEDAL_COL[med]}" title="${MEDALS[med]}">${icon('medal')}</span>` : ''}${!unlocked && open ? `<span class="mini-lock">${icon('lock')}</span>` : ''}</span>
        <span class="stop-l">${unlocked ? `<b>${esc(o.name)}</b>${starsHTML(stars)}` : `<b class="q">${o.boss ? 'Boss' : '???'}</b>`}</span>
      </button>`);
      tap(st, () => {
        if (unlocked) go('prematch', { kind: 'journey', id: o.id });
        else if (!open) toast(lockText(info) || 'Diese Region ist noch verschlossen.');
        else toast('Besiege zuerst ' + opps[i - 1].name + '.');
      });
      path.appendChild(st);
      if (isNext) {
        const side = x > W / 2 ? -1 : 1;
        const me = h(`<div class="me ${side < 0 ? 'left' : 'right'}" style="left:${x + side * (o.boss ? 92 : 84)}px;top:${y + 16}px"><span class="bob">${dinoSVG({ ...P.S.avatar, mood: 'cheer', flip: side < 0 })}</span><span class="me-flag">Du bist hier</span></div>`);
        path.appendChild(me);
        target = st;
      }
    });
    if (complete) path.appendChild(h(`<div class="reg-done" style="top:${H - 34}px">${icon('check')} Alle Sterne!</div>`));
    sec.appendChild(path);
    sc.appendChild(sec);
  });

  // Ausblick ans Ende der Reise
  const end = h(`<div class="map-end panel">${icon('tower')}<div><b>${P.towerOpen() ? 'Der Sternenturm' : 'Ganz oben wartet der Sternenturm'}</b><span>${P.towerOpen() ? 'Etage ' + P.S.tower.floor + ' · endlos viele Gegner' : 'Öffnet sich, wenn du zwei Regionen geschafft hast.'}</span></div></div>`);
  if (P.towerOpen()) tap(end, () => go('prematch', { kind: 'tower' }));
  sc.appendChild(end);

  // Hinscrollen: gewünschte Region > nächster Gegner > erste unvollständige Station
  let goal = params.region ? $(`[data-region="${params.region}"]`, sc) : null;
  if (params.region && goal) {
    const firstMissing = $$('.stop.open', goal).find((s) => !s.classList.contains('perfect'));
    if (firstMissing && !target) goal = firstMissing;
    else if (target && target.closest('.region') === goal) goal = target;
  }
  if (!goal) goal = target || $$('.stop.open', sc).find((s) => !s.classList.contains('perfect')) || null;
  if (goal) {
    const top = goal.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    const isRegion = goal.classList.contains('region');
    sc.scrollTop = Math.max(0, isRegion ? top - 8 : top - sc.clientHeight * 0.45);
  }
});
