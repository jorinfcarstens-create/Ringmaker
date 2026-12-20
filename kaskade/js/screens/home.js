// Kaskade – Startbildschirm: Veras Dino, Stufe, ein großer „Weiter“-Knopf, Tagesaufgabe, Turm, freies Spiel.
import { h, $, $$, tap, screen, go, esc, toast } from '../ui.js';
import { icon, dinoSVG, logoSVG } from '../art.js';
import * as P from '../progress.js';
import { REGIONS, OPPONENTS, TIPS } from '../data.js';
import { withTabs, shellPill, starPill, oppDino, TIERS, TIER_COLORS, lastShown, countUp, nf, clawsHTML } from './common.js';
import { backupSave } from './settings.js';

const DAY = 864e5;
const HINT_KEY = 'kaskade.backupHint';
let tipIndex = Math.floor(Math.random() * TIPS.length);

function wordmark() {
  const cols = ['#3DBB78', '#FF6F61', '#4AA8F0', '#F7B500', '#9B6DDE', '#FF9A5C', '#3DBB78'];
  return `<span class="wordmark" aria-label="Kaskade">${'Kaskade'.split('').map((c, i) => `<b style="color:${cols[i]};--r:${[-6, 3, -3, 5, -4, 3, -5][i]}deg">${c}</b>`).join('')}</span>`;
}

// Was ist jetzt der sinnvollste nächste Schritt?
function primaryAction() {
  const cur = P.S.current;
  if (cur) {
    const o = cur.match?.opp || cur.opp || null;
    return { label: 'Weiterspielen', sub: o ? 'Deine Partie gegen ' + o.name + ' wartet' : 'Deine Partie wartet auf dich', dino: o, cls: 'resume', run: () => go('game', { resume: true }) };
  }
  const next = P.nextOpponent();
  if (next) {
    const reg = REGIONS.find((r) => r.id === next.region);
    const list = P.regionOpps(next.region);
    const first = P.totalStars() === 0;
    return { label: 'Weiter: ' + next.name, kicker: first ? 'Dein erstes Spiel' : reg.name + ' · Station ' + (list.indexOf(next) + 1) + ' von ' + list.length, sub: next.boss ? 'Bosskampf!' : TIERS[next.level], dino: next, boss: next.boss, run: () => go('prematch', { kind: 'journey', id: next.id }) };
  }
  // keiner frei: Reise blockiert oder fertig
  const open = OPPONENTS.find((o) => !(P.S.stars[o.id] > 0));
  if (open) {
    const info = P.regionLockInfo(open.region);
    const reg = REGIONS.find((r) => r.id === open.region);
    const miss = info && info.stars ? 'Noch ' + info.stars + (info.stars === 1 ? ' Stern' : ' Sterne') + ' bis ' + reg.name : 'Hol dir mehr Sterne';
    return { label: 'Sterne sammeln', kicker: 'Reise', sub: miss, iconName: 'star', run: () => go('map', { region: firstIncompleteRegion() }) };
  }
  const total = P.totalStars();
  if (total < 96) return { label: 'Alle Sterne holen', kicker: 'Reise geschafft!', sub: 'Noch ' + (96 - total) + ' Sterne warten auf dich', iconName: 'star', run: () => go('map', { region: firstIncompleteRegion() }) };
  if (P.towerOpen()) return { label: 'Sternenturm', kicker: 'Alle 96 Sterne!', sub: 'Etage ' + P.S.tower.floor + ' wartet', iconName: 'tower', run: () => go('prematch', { kind: 'tower' }) };
  return { label: 'Zur Reise', sub: '', iconName: 'map', run: () => go('map') };
}
function firstIncompleteRegion() {
  const o = OPPONENTS.find((x) => P.opponentUnlocked(x.id) && P.starsOf(x.id) < 3);
  return o ? o.region : undefined;
}

function backupCard() {
  const games = P.stat('games');
  if (games < 3) return null;
  let dismissed = 0;
  try {
    dismissed = +localStorage.getItem(HINT_KEY) || 0;
  } catch (e) {}
  const last = Math.max(P.S.lastBackup || 0, dismissed);
  if (Date.now() - last < 30 * DAY) return null;
  const el = h(`<div class="backup-card">
    <span class="bk-ic">${icon('gift')}</span>
    <div class="grow"><b>Kleine Sicherung?</b><span>Sichere deinen Fortschritt als Datei.</span></div>
    <button class="btn small sky" data-save>Sichern</button>
    <button class="bk-x" aria-label="Ausblenden">${icon('close')}</button>
  </div>`);
  const hide = () => {
    el.classList.add('gone');
    setTimeout(() => el.remove(), 260);
  };
  tap($('[data-save]', el), async () => {
    const ok = await backupSave();
    if (ok) hide();
  });
  tap($('.bk-x', el), () => {
    try {
      localStorage.setItem(HINT_KEY, String(Date.now()));
    } catch (e) {}
    hide();
  });
  return el;
}

screen('home', (root) => {
  withTabs(root, 'home');
  const S = P.S;
  const need = P.xpNeed(S.level);
  const nextT = P.nextTitle(S.level);
  root.appendChild(
    h(`<div class="topbar home-top">
      <div class="brand"><span class="logo">${logoSVG()}</span>${wordmark()}</div>
      <button class="iconbtn" data-settings aria-label="Einstellungen">${icon('gear')}</button>
    </div>`),
  );
  const sc = h(`<div class="scroll home-scroll"></div>`);
  root.appendChild(sc);
  tap($('[data-settings]', root), () => go('settings'));

  const bk = backupCard();
  if (bk) sc.appendChild(bk);

  // ---- Heldin ----
  const hero = h(`<section class="hero panel">
    <button class="hero-dino" aria-label="Deinen Dino anpassen">
      <span class="hero-disc"></span>
      <span class="bob">${dinoSVG({ ...S.avatar, mood: 'happy' })}</span>
      <span class="edit-badge">${icon('plus')}</span>
    </button>
    <div class="hero-info">
      <div class="hero-name">${esc(S.name || 'Vera')}</div>
      <div class="hero-title">${esc(P.titleFor(S.level))}</div>
      <div class="lvl-row"><span class="lvl-badge" title="Stufe"><small>Stufe</small><b>${S.level}</b></span>
        <div class="grow"><div class="bar xp"><i></i></div><div class="xp-l"><span>${nf(S.xp)} / ${nf(need)} EP</span><span class="muted">bis Stufe ${S.level + 1}</span></div></div></div>
      <div class="hero-pills"></div>
    </div>
  </section>`);
  $('.hero-pills', hero).append(starPill(), shellPill());
  tap($('.hero-dino', hero), () => go('avatar', { from: 'home' }));
  sc.appendChild(hero);
  // EP-Balken vom zuletzt gesehenen Stand aus füllen
  const pct = Math.min(100, (S.xp / need) * 100);
  const prev = lastShown('xp', { level: S.level, pct });
  const xpBar = $('.bar.xp > i', hero);
  xpBar.style.width = (prev.level === S.level ? prev.pct : 0) + '%';
  requestAnimationFrame(() => requestAnimationFrame(() => (xpBar.style.width = pct + '%')));
  const prevLvl = lastShown('level', S.level);
  if (prevLvl !== S.level) countUp($('.lvl-badge b', hero), prevLvl, S.level, 500);

  // ---- großer Knopf ----
  const a = primaryAction();
  const cta = h(`<button class="cta ${a.cls || ''}">
    <span class="cta-art">${a.dino ? oppDino(a.dino, { mood: 'happy', flip: true }) : `<span class="cta-ic">${icon(a.iconName || 'play')}</span>`}${a.boss ? `<span class="cta-crown">${icon('crown')}</span>` : ''}</span>
    <span class="cta-txt">${a.kicker ? `<small>${esc(a.kicker)}</small>` : ''}<b>${esc(a.label)}</b>${a.sub ? `<span>${esc(a.sub)}</span>` : ''}</span>
    <span class="cta-go">${icon('play')}</span>
  </button>`);
  tap(cta, a.run);
  sc.appendChild(cta);

  // ---- Tagesaufgabe + Turm ----
  const d = P.dailyInfo();
  const duo = h(`<div class="duo"></div>`);
  const daily = h(`<button class="tile daily ${d.done ? 'done' : ''}">
    <span class="tile-k">${icon('calendar')} Tagesaufgabe</span>
    <b class="tile-t">${esc(d.twist.name)}</b>
    <span class="tile-dino">${oppDino(d.opp, { mood: d.done ? 'cheer' : 'happy', flip: true })}</span>
    <span class="tile-foot">${d.done ? `<span class="done-chip">${icon('check')} Geschafft</span>` : `<span class="go-chip">Los ${icon('play')}</span>`}${d.streak ? `<span class="flame-chip" title="Tage in Folge">${icon('flame')}${d.streak}</span>` : ''}</span>
  </button>`);
  tap(daily, () => go('prematch', { kind: 'daily' }));
  duo.appendChild(daily);

  let tower;
  if (P.towerOpen()) {
    const t = P.towerInfo();
    tower = h(`<button class="tile tower">
      <span class="tile-k">${icon('tower')} Sternenturm</span>
      <b class="tile-t">Etage ${t.floor}</b>
      <span class="tower-art">${towerArt(t.floor)}</span>
      <span class="tile-foot"><span class="tier-chip" style="--c:${TIER_COLORS[t.level]}">${TIERS[t.level]}</span>${P.stat('towerBest') ? `<span class="muted best">Rekord ${P.stat('towerBest')}</span>` : ''}</span>
    </button>`);
    tap(tower, () => go('prematch', { kind: 'tower' }));
  } else {
    const done = Math.min(2, P.stat('regionsDone'));
    tower = h(`<button class="tile tower locked">
      <span class="tile-k">${icon('lock')} Sternenturm</span>
      <b class="tile-t">Endlos hoch hinaus</b>
      <span class="tower-art">${towerArt(0)}</span>
      <span class="tile-foot lockline"><span>Schließe 2 Regionen ab</span><span class="bar mini"><i style="width:${done * 50}%"></i></span></span>
    </button>`);
    tap(tower, () => toast('Besiege zwei Regions-Bosse, dann öffnet sich der Turm.'));
  }
  duo.appendChild(tower);
  sc.appendChild(duo);

  // ---- freies Spiel ----
  const free = h(`<section class="panel free">
    <div class="sec-h"><h3>Freies Spiel</h3><span class="muted">Ohne Sterne, nur zum Spaß</span></div>
    <div class="free-grid">${[1, 2, 3, 4].map((l) => `<button class="free-b" data-l="${l}" style="--c:${TIER_COLORS[l]}">${clawsHTML(l)}<b>${TIERS[l]}</b></button>`).join('')}</div>
  </section>`);
  for (const b of $$('.free-b', free)) tap(b, () => go('prematch', { kind: 'free', id: +b.dataset.l }));
  sc.appendChild(free);

  // ---- Tipp ----
  const tip = h(`<button class="tip"><span class="tip-ic">${icon('hint')}</span><span class="tip-t"></span></button>`);
  const tipT = $('.tip-t', tip);
  const showTip = () => {
    tipT.classList.remove('in');
    void tipT.offsetWidth;
    tipT.textContent = TIPS[tipIndex % TIPS.length];
    tipT.classList.add('in');
  };
  showTip();
  const nextTip = () => {
    tipIndex++;
    showTip();
  };
  tap(tip, nextTip);
  sc.appendChild(tip);
  const timer = setInterval(nextTip, 12000);
  return () => clearInterval(timer);
});

// Kleiner Turm aus Etagen; die aktuelle leuchtet.
function towerArt(floor) {
  const n = 5;
  let s = '<svg viewBox="0 0 80 84" aria-hidden="true">';
  for (let i = 0; i < n; i++) {
    const y = 72 - i * 14,
      w = 56 - i * 6,
      x = 40 - w / 2;
    const on = floor > 0 && i === 2;
    const below = floor > 0 && i < 2;
    s += `<rect x="${x}" y="${y}" width="${w}" height="12" rx="3" fill="${on ? '#F7B500' : below ? '#9B6DDE' : '#D9CFF0'}" stroke="#2B3A2E" stroke-width="2.5"/>`;
    if (on || below) s += `<rect x="${x + w / 2 - 3}" y="${y + 3}" width="6" height="6" rx="1.5" fill="#fff" opacity=".85"/>`;
  }
  s += `<path d="M40 2l3 6.4 7 .8-5.2 4.8 1.4 7L40 17.6 33.8 21l1.4-7L30 9.2l7-.8Z" fill="${floor > 0 ? '#F7B500' : '#E5DDC8'}" stroke="#2B3A2E" stroke-width="2.2" stroke-linejoin="round"/>`;
  return s + '</svg>';
}
