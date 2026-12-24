// Kaskade – Die Reise: ein Pfad durch sechs Landschaften, die nahtlos aufeinander folgen.
import { h, $, $$, tap, screen, go, esc, toast, starsHTML } from '../ui.js';
import { icon, dinoSVG } from '../art.js';
import * as P from '../progress.js';
import { REGIONS } from '../data.js';
import { scene, world } from '../scene.js';
import { withTabs, starCount, oppDino } from './common.js';

const STEP = 134; // Abstand der Stationen
const HEAD = 232; // Höhe des Regionskopfs bis zum ersten Halt
const MEDALS = ['', 'Bronze', 'Silber', 'Gold'];

function lockText(info) {
  const stars = info.stars ? 'Sammle noch ' + info.stars + (info.stars === 1 ? ' Stern' : ' Sterne') : '';
  const boss = info.boss ? 'besiege ' + info.boss : '';
  const t = [stars, boss].filter(Boolean).join(' und ');
  return t.charAt(0).toUpperCase() + t.slice(1) + '.';
}

screen('map', (root, params = {}) => {
  withTabs(root, 'map');
  const sc = h('<div class="scroll map-scroll"></div>');
  root.appendChild(sc);
  const W = root.clientWidth || 393;
  const sat = parseFloat(getComputedStyle($('#sat') || root).height) || 0;
  const next = P.nextOpponent();
  let target = null;

  REGIONS.forEach((reg, ri) => {
    const opps = P.regionOpps(reg.id);
    const open = P.regionUnlocked(reg.id);
    const got = opps.reduce((n, o) => n + P.starsOf(o.id), 0);
    const top = ri ? 0 : $('#sat') ? sat : 0;
    const n = opps.length;
    const H = open ? HEAD + top + (n - 1) * STEP + 140 : 250;
    const C = world(reg.deck);
    const hor = (open ? 128 : 150) + top;
    const sec = h(`<section class="region ${open ? (C.on ? 'light' : '') : 'locked'}" data-region="${reg.id}" style="height:${H}px;z-index:${10 - ri};--on:${C.on || '#fff'};--deep:${C.deep}">
      ${scene(reg.deck, { w: W, h: H, horizon: hor / H, zoom: Math.max(Math.min(1.1, W / 430), W / 800) })}
      <div class="reg-cap" style="top:${top + (ri ? 34 : 14)}px"><h2>${esc(reg.name)}</h2>${open ? `<span class="reg-n">${got} von ${n * 3} ${icon('star')}</span>` : ''}</div>
      ${open ? '' : `<div class="reg-lock"><span>${icon('lock')}</span><p>${esc(lockText(P.regionLockInfo(reg.id)))}</p></div>`}
    </section>`);
    if (open) {
      // Pfad: weiche Schlangenlinie, erledigter Teil heller
      const pts = opps.map((_, i) => [W / 2 + Math.min(W, 560) * 0.25 * Math.sin(i * 1.95 + (ri % 2 ? Math.PI : 0) + 0.5), HEAD + top - 40 + i * STEP]);
      const line = (list) => list.map(([x, y], i) => (i ? `C${list[i - 1][0]} ${(y + list[i - 1][1]) / 2} ${x} ${(y + list[i - 1][1]) / 2} ${x} ${y}` : `M${x} ${y}`)).join('');
      const last = opps.reduce((k, o, i) => (P.opponentUnlocked(o.id) ? i : k), 0);
      sec.appendChild(h(`<svg class="trail" width="${W}" height="${H}" aria-hidden="true"><path d="${line(pts)}"/><path class="gone" d="${line(pts.slice(0, last + 1))}"/></svg>`));
      opps.forEach((o, i) => {
        const free = P.opponentUnlocked(o.id);
        const stars = P.starsOf(o.id);
        const med = P.medal(o.id);
        const isNext = next && next.id === o.id;
        const [x, y] = pts[i];
        const st = h(`<button class="stop ${free ? 'open' : 'closed'} ${o.boss ? 'boss' : ''} ${isNext ? 'next' : ''} ${stars === 3 ? 'perfect' : ''}" style="left:${x}px;top:${y}px" data-id="${o.id}" aria-label="${esc(free ? o.name : 'Noch zu')}">
          <span class="disc">${free ? oppDino(o, { mood: stars ? 'happy' : 'smug' }) : icon(o.boss ? 'crown' : 'lock')}${o.boss && free ? `<span class="crown">${icon('crown')}</span>` : ''}${med > 1 ? `<span class="medal m${med}" title="${MEDALS[med]}">${icon('medal')}</span>` : ''}</span>
          ${free ? `<b>${esc(o.name)}</b>${isNext ? '' : starsHTML(stars)}` : ''}
        </button>`);
        tap(st, () => (free ? go('prematch', { kind: 'journey', id: o.id }) : toast('Besiege zuerst ' + opps[i - 1].name + '.')));
        sec.appendChild(st);
        if (isNext) {
          const left = x > W / 2;
          sec.appendChild(h(`<div class="map-me" style="left:${x + (left ? -98 : 98)}px;top:${y}px"><span class="bob">${dinoSVG({ ...P.S.avatar, mood: 'cheer', flip: left })}</span></div>`));
          target = st;
        }
      });
    } else tap(sec, () => toast(lockText(P.regionLockInfo(reg.id))));
    sc.appendChild(sec);
  });

  const cnt = starCount();
  cnt.classList.add('map-stars');
  root.appendChild(cnt);

  // Hinscrollen: nächster Gegner, sonst die gewünschte Region mit offenen Sternen
  const secs = params.region ? $(`[data-region="${params.region}"]`, sc) : null;
  const missing = (el) => $$('.stop.open', el).find((s) => !s.classList.contains('perfect'));
  const goal = (secs && !(target && secs.contains(target)) && missing(secs)) || target || missing(sc);
  if (goal) {
    // Passt der Regionskopf noch mit aufs Bild, steht er oben; sonst rückt die Station in die Mitte
    const reg = goal.closest('.region');
    sc.scrollTop = reg.offsetTop + (goal.offsetTop < sc.clientHeight * 0.74 ? -sat * 0.6 : goal.offsetTop - sc.clientHeight * 0.5);
  }
});
