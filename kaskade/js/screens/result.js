// Kaskade – Ergebnis: alles auf einem Blick. Erst Jubel und Sterne, dann Beute, dann weiter.
import { h, $, $$, tap, screen, go, esc, modal } from '../ui.js';
import { icon, dinoSVG, eggSVG, DECKS } from '../art.js';
import { sfx } from '../audio.js';
import * as P from '../progress.js';
import { landscape, countUp, burst, reduced } from './common.js';
import { goalsOf } from './prematch.js';

const pick = (arr) => (arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : '');
const cards = (n) => n + (n === 1 ? ' Karte' : ' Karten');

screen('result', (root, { match, res, g } = {}) => {
  if (!match || !res) {
    go('home');
    return;
  }
  const won = res.won, opp = match.opp;
  const me = g.players[0], op = g.players[1];
  const mask = res.starMask || 0;
  const quote = pick(won ? opp.quotes?.lose : opp.quotes?.win);
  const close = me.stock.length <= 4;
  const sub = won ? (op.stock.length ? `${opp.name} hatte noch ${cards(op.stock.length)}.` : '') : me.stock.length ? `Dir fehlten ${close ? 'nur ' : ''}noch ${cards(me.stock.length)}.` : '';
  // Stufe und Erfahrung vor der Partie zurückrechnen
  const ups = res.levelUps || [];
  const lvl1 = P.S.level, lvl0 = lvl1 - ups.length;
  let xp0 = P.S.xp - (res.xp || 0);
  for (let l = lvl0; l < lvl1; l++) xp0 += P.xpNeed(l);
  xp0 = Math.max(0, xp0);
  const finds = [...(res.album || []), ...ups.filter((u) => u.album).map((u) => u.album)];
  // Erfolge mit mehreren Stufen auf einmal zusammenfassen
  const achs = [];
  for (const a of res.achievements || []) {
    const x = achs.find((y) => y.ach.id === a.ach.id);
    if (x) x.shells += a.shells;
    else achs.push({ ...a });
  }
  const upShells = ups.reduce((n, u) => n + u.shells, 0);
  const total = (res.shellsTotal || 0) + upShells;
  const news = [
    ...(res.unlocks || []).map((u) => ({ ic: u.type === 'tower' ? 'tower' : u.type === 'deck' ? 'cards' : 'map', k: u.type === 'region' ? 'Neue Region' : u.type === 'deck' ? 'Neues Deck' : 'Neu geöffnet', t: u.type === 'deck' ? DECKS[u.id]?.name || u.id : u.name })),
    ...(ups.at(-1)?.title ? [{ ic: 'crown', k: 'Neuer Titel', t: ups.at(-1).title }] : []),
    ...(res.medalUp > 1 ? [{ ic: 'medal', k: 'Medaille', t: `${['', 'Bronze', 'Silber', 'Gold'][res.medalUp]} gegen ${opp.name}` }] : []),
    ...(achs.length > 2 ? [{ ic: 'trophy', k: achs.length + ' Erfolge', t: achs.map((a) => a.ach.name).join(', ') }] : achs.map((a) => ({ ic: a.ach.icon || 'trophy', k: 'Erfolg', t: a.ach.name }))),
  ];

  root.innerHTML = `<div class="pre res ${won ? 'won' : 'lost'}">
    <div class="res-title"><h1>${won ? 'Gewonnen!' : close ? 'Knapp daneben' : 'Diesmal nicht'}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
    <div class="pre-stage"><div class="pre-dino">${dinoSVG({ ...P.S.avatar, mood: won ? 'cheer' : 'sad' })}</div>
      <div class="res-opp">${quote ? `<p>${esc(quote)}</p>` : ''}${dinoSVG({ species: opp.species, color: opp.color, accessory: opp.accessory, mood: won ? 'wow' : 'cheer', flip: true })}</div></div>
    <section class="sheet">
      <div class="res-scroll">
      ${won ? `<div class="res-stars">${goalsOf(match).map((x, i) => `<div class="rs-star ${mask & x.bit ? 'got' : ''}" data-i="${i}"><span>${icon('starEmpty')}<i>${icon('star')}</i></span><small>${esc(x.t)}</small></div>`).join('')}</div>` : ''}
      <button class="res-loot" aria-label="Muscheln im Einzelnen"><span class="count">${icon('shell')}<span>+<span class="tot">0</span></span></span>
        <span class="res-xp"><b class="lvl">Stufe ${lvl0}</b><span class="bar"><i style="width:${(xp0 / P.xpNeed(lvl0)) * 100}%"></i></span></span></button>
      ${finds.length ? `<div class="finds">${finds.map((a) => `<div class="find ${a.isNew ? 'new' : ''}"><div class="flip"><div class="fr">${eggSVG({ color: '#DCD6EA', cracked: 1 })}</div><div class="bk">${dinoSVG({ species: a.entry.species, color: a.entry.color, accessory: a.entry.accessory, mood: 'happy', skeleton: a.entry.deck === 'museum' })}</div></div><p><b>${esc(a.entry.name)}</b><small>${a.isNew ? 'Neu im Album' : 'Schon im Album'}</small></p></div>`).join('')}</div>` : ''}
      ${news.length ? `<ul class="news">${news.map((n) => `<li><span class="set-ic">${icon(n.ic)}</span><p><small>${esc(n.k)}</small><b>${esc(n.t)}</b></p></li>`).join('')}</ul>` : ''}
      </div>
      <div class="res-btns">${match.kind !== 'daily' ? '<button class="btn rs-again">Nochmal</button>' : ''}<button class="btn primary rs-next">Weiter</button></div>
    </section>
  </div>`;
  const R = (s) => $(s, root);

  tap(R('.rs-next'), () => (match.kind === 'journey' ? go('map', { region: P.oppById(match.id)?.region }) : go('home')));
  if (R('.rs-again')) tap(R('.rs-again'), () => go('prematch', { kind: match.kind, id: match.kind === 'free' ? match.ai.level : match.id }));
  tap(R('.res-loot'), () => {
    const rows = [...(res.shells || []), ...achs.map((a) => ({ label: a.ach.name, n: a.shells })), ...(upShells ? [{ label: 'Neue Stufe', n: upShells }] : [])];
    modal({ title: `${total} Muscheln`, html: `<dl class="facts">${rows.map((r) => `<div><dt>${esc(r.label)}</dt><dd>+${r.n}</dd></div>`).join('')}</dl>` });
  });

  // ---- Ablauf: jeder Schritt läuft genau einmal, ein Tipp holt alle übrigen sofort nach
  let alive = true, instant = reduced();
  const timers = [], steps = [];
  const at = (ms, fn) => steps.push({ ms, fn, done: false });
  const snd = (n, a) => !instant && sfx(n, a);
  const spark = (el, n) => !instant && burst(el, n);
  at(150, () => {
    snd(won ? 'win' : 'lose');
    if (won) confetti(root);
  });
  let t = 700;
  if (won)
    for (const el of $$('.rs-star', root)) {
      if (!el.classList.contains('got')) continue;
      const n = +el.dataset.i + 1;
      at(t, () => {
        el.classList.add('show');
        snd('star', n);
        spark(el, 8);
      });
      t += 340;
    }
  at(t, () => {
    snd('coin');
    instant ? (R('.tot').textContent = total) : countUp(R('.tot'), 0, total, 700);
    const fill = R('.res-xp i');
    const end = (P.S.xp / P.xpNeed(lvl1)) * 100 + '%';
    if (!ups.length) return (fill.style.width = end);
    fill.style.width = '100%';
    const up = () => {
      if (!alive) return;
      R('.lvl').textContent = 'Stufe ' + lvl1;
      R('.res-xp').classList.add('up');
      fill.style.transition = 'none';
      fill.style.width = '0%';
      void fill.offsetWidth;
      fill.style.transition = '';
      fill.style.width = end;
      snd('level');
      spark(R('.lvl'), 10);
    };
    if (instant) up();
    else timers.push(setTimeout(up, 700));
  });
  t += ups.length ? 1100 : 600;
  $$('.find', root).forEach((el, i) => {
    at(t, () => {
      el.classList.add('open');
      snd(finds[i].isNew ? 'unlock' : 'coin');
      if (finds[i].isNew) spark(el.firstElementChild, 12);
    });
    t += 420;
  });
  $$('.news li', root).forEach((el) => {
    at(t, () => el.classList.add('show'));
    t += 160;
  });

  const start = performance.now();
  const run = (s) => {
    if (!alive || s.done) return;
    s.done = true;
    s.fn();
  };
  for (const s of steps) timers.push(setTimeout(() => run(s), s.ms));
  function skip() {
    instant = true;
    steps.forEach(run);
  }
  root.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('button') && performance.now() - start > 150) skip();
  });
  window.__kaskadeResult = { res, skip };
  const land = landscape(root, match.deck || P.S.deck, { feet: () => R('.pre-dino'), lift: 0.16 });
  return () => {
    alive = false;
    timers.forEach(clearTimeout);
    land.stop();
  };
});

// Konfetti regnet einmal über den Himmel
function confetti(root) {
  if (reduced()) return;
  const box = h('<div class="confetti" aria-hidden="true"></div>');
  const cols = ['#FFC02E', '#F0574A', '#4AA8F0', '#9B6DDE', '#2FA56C', '#fff'];
  for (let i = 0; i < 46; i++) {
    const c = document.createElement('i');
    c.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % 6]};animation-delay:${Math.random() * 0.7}s;animation-duration:${1.8 + Math.random() * 1.3}s;--x:${Math.random() * 90 - 45}px;--r:${Math.random() * 900}deg${i % 3 ? '' : ';border-radius:50%;height:9px'}`;
    box.appendChild(c);
  }
  root.appendChild(box);
  setTimeout(() => box.remove(), 4200);
}
