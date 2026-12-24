// Kaskade – Startbildschirm: Veras Dino in seiner Landschaft, ein großer Knopf, drei kleine Wege daneben.
import { h, $, tap, screen, go, esc, modal } from '../ui.js';
import { icon, dinoSVG } from '../art.js';
import * as P from '../progress.js';
import { REGIONS, OPPONENTS } from '../data.js';
import { withTabs, landscape, shellCount, starCount, oppDino, TIERS, lastShown, bar } from './common.js';
import { backupSave } from './settings.js';

const DAY = 864e5;
const HINT_KEY = 'kaskade.backupHint';

// Was ist jetzt der sinnvollste nächste Schritt?
function primaryAction() {
  const cur = P.S.current;
  if (cur) {
    const o = cur.match?.opp || cur.opp || null;
    return { label: 'Weiterspielen', sub: o ? 'Deine Partie gegen ' + o.name : 'Deine Partie wartet', dino: o, run: () => go('game', { resume: true }) };
  }
  const next = P.nextOpponent();
  if (next) {
    const reg = REGIONS.find((r) => r.id === next.region);
    return { label: P.totalStars() ? 'Spielen' : 'Los geht’s', sub: (next.boss ? 'Boss ' : '') + next.name + ' · ' + reg.name, dino: next, run: () => go('prematch', { kind: 'journey', id: next.id, from: 'home' }) };
  }
  // keiner frei: Reise blockiert oder fertig
  const toMap = () => go('map', { region: firstIncompleteRegion() });
  const open = OPPONENTS.find((o) => !(P.S.stars[o.id] > 0));
  if (open) {
    const info = P.regionLockInfo(open.region);
    const reg = REGIONS.find((r) => r.id === open.region);
    return { label: 'Sterne holen', sub: info && info.stars ? 'Noch ' + info.stars + (info.stars === 1 ? ' Stern' : ' Sterne') + ' bis ' + reg.name : '', iconName: 'star', run: toMap };
  }
  const total = P.totalStars();
  if (total < 96) return { label: 'Sterne holen', sub: 'Noch ' + (96 - total) + ' bis zur vollen Reise', iconName: 'star', run: toMap };
  return { label: 'Sternenturm', sub: 'Etage ' + P.S.tower.floor + ' wartet', iconName: 'tower', run: () => go('prematch', { kind: 'tower' }) };
}
function firstIncompleteRegion() {
  const o = OPPONENTS.find((x) => P.opponentUnlocked(x.id) && P.starsOf(x.id) < 3);
  return o ? o.region : undefined;
}

// Ab und zu an die Sicherung erinnern: als kleiner Knopf, nicht als Kasten
function backupHint() {
  if (P.stat('games') < 3) return null;
  let dismissed = 0;
  try {
    dismissed = +localStorage.getItem(HINT_KEY) || 0;
  } catch (e) {}
  if (Date.now() - Math.max(P.S.lastBackup || 0, dismissed) < 30 * DAY) return null;
  const el = h(`<button class="round bk" aria-label="Spielstand sichern">${icon('gift')}<i class="dot"></i></button>`);
  tap(el, async () => {
    const v = await modal({
      title: 'Spielstand sichern?',
      html: '<p>Alles, was du erreicht hast, liegt nur auf diesem Handy. Eine Kopie als Datei schadet nie.</p>',
      buttons: [{ label: 'Jetzt sichern', cls: 'primary', value: 'save' }, { label: 'Später', cls: 'ghost', value: 'later' }],
    });
    if (!v) return;
    if (v === 'save' && !(await backupSave())) return;
    try {
      localStorage.setItem(HINT_KEY, String(Date.now()));
    } catch (e) {}
    el.remove();
  });
  return el;
}

export async function pickFree() {
  const v = await modal({
    title: 'Freies Spiel',
    html: '<p>Eine Runde nur zum Spaß. Wie stark soll dein Gegner sein?</p>',
    buttons: [1, 2, 3, 4].map((l) => ({ label: TIERS[l], cls: 'free-b', value: l })),
  });
  if (v) go('prematch', { kind: 'free', id: v });
}

screen('home', (root) => {
  withTabs(root, 'home');
  const S = P.S;
  const need = P.xpNeed(S.level);
  const a = primaryAction();
  const d = P.dailyInfo();
  const tower = P.towerOpen();
  const wrap = h(`<div class="home">
    <header class="top"><span class="grow counts"></span><button class="round" data-settings aria-label="Einstellungen">${icon('gear')}</button></header>
    <h1 class="word">Kaskade</h1>
    <button class="hero-dino" aria-label="Deinen Dino umziehen"><span class="bob">${dinoSVG({ ...S.avatar, mood: 'happy' })}</span></button>
    <div class="me-line"><b>${esc(P.titleFor(S.level))}</b><span>Stufe ${S.level}</span>${bar(S.xp, need, 'xp')}</div>
    <button class="cta"><span class="cta-art">${a.dino ? oppDino(a.dino, { mood: 'happy' }) : icon(a.iconName)}</span><span class="cta-t"><b>${esc(a.label)}</b><small>${esc(a.sub)}</small></span><span class="cta-go">${icon('play')}</span></button>
    <div class="ways">
      <button class="way daily"><span class="way-ic">${icon('calendar')}${d.done ? `<i class="ok">${icon('check')}</i>` : '<i class="dot"></i>'}</span><b>Tagesaufgabe</b><small>${d.done ? (d.streak > 1 ? d.streak + ' Tage in Folge' : 'Geschafft') : esc(d.twist.name)}</small></button>
      <button class="way tower ${tower ? '' : 'locked'}"><span class="way-ic">${icon('tower')}${tower ? '' : `<i class="lk">${icon('lock')}</i>`}</span><b>Sternenturm</b><small>${tower ? 'Etage ' + S.tower.floor : 'Noch zu'}</small></button>
      <button class="way free"><span class="way-ic">${icon('heart')}</span><b>Freies Spiel</b><small>Ohne Sterne</small></button>
    </div>
  </div>`);
  $('.counts', wrap).append(starCount(), shellCount());
  root.appendChild(wrap);
  const bk = backupHint();
  if (bk) $('.top', wrap).insertBefore(bk, $('[data-settings]', wrap));

  // Balken vom zuletzt gesehenen Stand aus füllen
  const pct = Math.min(100, (S.xp / need) * 100);
  const prev = lastShown('xp', { level: S.level, pct });
  const xpBar = $('.xp > i', wrap);
  xpBar.style.width = (prev.level === S.level ? prev.pct : 0) + '%';
  requestAnimationFrame(() => requestAnimationFrame(() => (xpBar.style.width = pct + '%')));

  tap($('[data-settings]', wrap), () => go('settings'));
  tap($('.hero-dino', wrap), () => go('collection', { tab: 'dino' }));
  tap($('.cta', wrap), a.run);
  tap($('.daily', wrap), () => go('prematch', { kind: 'daily' }));
  tap($('.free', wrap), pickFree);
  tap($('.tower', wrap), () => {
    if (tower) return go('prematch', { kind: 'tower' });
    modal({ title: 'Der Sternenturm', html: `<p>Endlos viele Etagen, jede ein bisschen kniffliger. Er öffnet sich, sobald du zwei Regionen geschafft hast. Bisher: ${Math.min(2, P.stat('regionsDone'))} von 2.</p>` });
  });
  const land = landscape(root, S.deck, { feet: () => $('.hero-dino', wrap), lift: 0.16 });
  return land.stop;
});
