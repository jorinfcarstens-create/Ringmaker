// Kaskade – Einstellungen, Spielregeln, Spielstand sichern/laden/löschen.
import { h, $, $$, tap, screen, go, esc, topbar, modal, toast } from '../ui.js';
import { icon, cardSVG, cardBackSVG, dinoSVG } from '../art.js';
import { setSound, setMusic, setTheme, sfx, initAudio } from '../audio.js';
import * as P from '../progress.js';
import { TUTORIAL } from '../data.js';
import { cardOf } from '../engine.js';
import { scene } from '../scene.js';
import { banner } from './common.js';

// ---------- Spielstand sichern ----------
export async function backupSave() {
  const text = P.exportSave();
  const name = 'kaskade-spielstand-' + P.today() + '.json';
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Kaskade-Spielstand' });
        toast('Gesichert! Bewahre die Datei gut auf.');
        return true;
      } catch (e) {
        if (e && e.name === 'AbortError') return false;
      }
    }
  } catch (e) {}
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Spielstand als Datei gespeichert.');
    return true;
  } catch (e) {}
  try {
    await navigator.clipboard.writeText(text);
    toast('Spielstand in die Zwischenablage kopiert. Füge ihn in eine Notiz ein.');
    return true;
  } catch (e) {}
  modal({ title: 'Hm, das klappt hier nicht', html: '<p>Dein Gerät erlaubt gerade weder Teilen noch Herunterladen. Versuch es bitte später nochmal.</p>' });
  return false;
}

function applySettings() {
  setSound(P.S.settings.sound);
  setMusic(P.S.settings.music);
  setTheme(P.S.deck);
}

// ---------- So wird gespielt ----------
const art = {
  goal: () => `<div class="tu-stack">${[0, 1, 2].map((i) => `<div class="card" style="--i:${i}">${cardBackSVG(P.S.back)}</div>`).join('')}<div class="card top">${cardSVG(cardOf(7), P.S.deck)}</div></div>`,
  cascades: () => `<div class="tu-casc">${[1, 2, 3, 4].map((v, i) => `<div class="card" style="--i:${i}">${cardSVG(cardOf(v), P.S.deck)}</div>`).join('')}<span class="tu-next">5?</span></div>`,
  treasure: () => `<div class="tu-stack">${[0, 1, 2].map((i) => `<div class="card" style="--i:${i}">${cardBackSVG(P.S.back)}</div>`).join('')}<div class="card top glow">${cardSVG(cardOf(1), P.S.deck)}</div></div>`,
  hand: () => `<div class="tu-fan">${[cardOf(1), cardOf(5), cardOf(9), 0, cardOf(3)].map((c, i) => `<div class="card" style="--i:${i - 2}">${cardSVG(c, P.S.deck)}</div>`).join('')}</div>`,
  discards: () => `<div class="tu-disc">${[cardOf(9), cardOf(6), 0, 2].map((c, i) => (i < 2 ? `<div class="card">${cardSVG(c, P.S.deck)}</div>` : `<div class="card slot"></div>`)).join('')}</div>`,
  comet: () => `<div class="tu-one"><div class="card big glow">${cardSVG(0, P.S.deck)}</div></div>`,
  chain: () => `<div class="tu-casc">${[3, 4, 5, 6].map((v, i) => `<div class="card" style="--i:${i}">${cardSVG(cardOf(v), P.S.deck)}</div>`).join('')}<span class="tu-badge">×4</span></div>`,
  farblauf: () => `<div class="tu-casc">${[6, 7, 8].map((v, i) => `<div class="card" style="--i:${i}">${cardSVG(cardOf(v), P.S.deck)}</div>`).join('')}<span class="tu-badge sun">+1</span></div>`,
  talisman: () => `<div class="tu-one"><span class="tal-ic big">${icon('eye')}</span></div>`,
};
export function showRules(startAt = 0) {
  let i = startAt;
  const back = h(`<div class="modal-back"><div class="modal tu">
    <button class="round tu-x" aria-label="Schließen">${icon('close')}</button>
    <div class="tu-art"></div>
    <div class="tu-txt"><h2></h2><p></p></div>
    <div class="tu-dots">${TUTORIAL.map(() => '<i></i>').join('')}</div>
    <div class="tu-nav"><button class="btn tu-prev" aria-label="Zurück">${icon('back')}</button><button class="btn primary grow tu-next-b">Weiter</button></div>
  </div></div>`);
  const m = $('.modal', back);
  const render = (dir = 0) => {
    const s = TUTORIAL[i];
    $('.tu-art', m).innerHTML = scene(P.S.deck, { w: 340, h: 190, horizon: 0.4, zoom: 0.62 }) + (art[s.focus] || art.goal)();
    $('.tu-txt h2', m).textContent = s.title;
    $('.tu-txt p', m).textContent = s.text;
    $$('.tu-dots i', m).forEach((d, k) => d.classList.toggle('on', k === i));
    $('.tu-prev', m).classList.toggle('disabled', i === 0);
    $('.tu-next-b', m).textContent = i === TUTORIAL.length - 1 ? 'Alles klar!' : 'Weiter';
    if (dir) {
      const body = $('.tu-art', m);
      body.classList.remove('in-l', 'in-r');
      void body.offsetWidth;
      body.classList.add(dir > 0 ? 'in-r' : 'in-l');
    }
  };
  const close = () => back.remove();
  const step = (d) => {
    if (i + d < 0) return;
    if (i + d >= TUTORIAL.length) return close();
    i += d;
    render(d);
  };
  tap($('.tu-x', m), close);
  tap($('.tu-prev', m), () => step(-1));
  tap($('.tu-next-b', m), () => step(1));
  back.addEventListener('click', (e) => e.target === back && close());
  // Wischen
  let sx = null,
    sy = 0;
  m.addEventListener('pointerdown', (e) => {
    sx = e.clientX;
    sy = e.clientY;
  });
  m.addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx,
      dy = e.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      initAudio();
      sfx('tap');
      step(dx < 0 ? 1 : -1);
    }
  });
  render();
  $('#overlay').appendChild(back);
}

const sw = (on) => `<span class="switch ${on ? 'on' : ''}" aria-hidden="true"><i></i></span>`;
const toggle = (k, on, name, small, ic) => `<button class="li" data-k="${k}" role="switch" aria-checked="${!!on}"><span class="set-ic">${icon(ic)}</span><span class="grow"><b>${name}</b><small>${small}</small></span>${sw(on)}</button>`;
const link = (attr, name, small, ic, cls = '') => `<button class="li ${cls}" ${attr}><span class="set-ic">${icon(ic)}</span><span class="grow"><b>${name}</b><small>${small}</small></span></button>`;

screen('settings', (root) => {
  banner(root, topbar('Einstellungen', { back: () => go('home') }));
  const sc = h('<div class="scroll"></div>');
  root.appendChild(sc);
  const pane = h('<div class="pane"></div>');
  sc.appendChild(pane);
  const s = P.S.settings;

  const play = h(`<section><div class="list">
    ${toggle('sound', s.sound, 'Klänge', 'Karten, Ketten, Jubel', s.sound ? 'sound' : 'soundOff')}
    ${toggle('music', s.music, 'Musik', 'Leise Spieluhr im Hintergrund', 'music')}
    ${toggle('hints', s.hints, 'Zughilfe', 'Karten, die passen, leuchten', 'hint')}
    ${toggle('quick', s.quick, 'Mit einem Tipp spielen', 'Passt eine Karte nur an eine Stelle, fliegt sie sofort dorthin', 'footprint')}
    <div class="li"><span class="set-ic">${icon('play')}</span><span class="grow"><b>Tempo</b></span><span class="speed">${[[1, 'Ruhig'], [1.5, 'Flott'], [2, 'Schnell']].map(([v, t]) => `<button class="${+s.speed === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</span></div>
  </div></section>`);
  for (const b of $$('[data-k]', play))
    tap(b, () => {
      const k = b.dataset.k;
      const v = !P.S.settings[k];
      P.setSetting(k, v);
      if (k === 'sound') {
        setSound(v);
        $('.set-ic', b).innerHTML = icon(v ? 'sound' : 'soundOff');
        if (v) sfx('coin');
      }
      if (k === 'music') setMusic(v);
      $('.switch', b).classList.toggle('on', v);
      b.setAttribute('aria-checked', String(v));
    });
  for (const b of $$('.speed button', play))
    tap(b, () => {
      P.setSetting('speed', +b.dataset.v);
      for (const x of $$('.speed button', play)) x.classList.toggle('on', x === b);
    });
  pane.appendChild(play);

  const help = h(`<section><h3 class="sub">Hilfe</h3><div class="list">
    ${link('data-rules', 'So wird gespielt', 'Alle Regeln in Bildern', 'book')}
    ${link('data-tut', 'Einführung wiederholen', 'Beim nächsten Spiel erklärt dir Nuckel alles', 'undo')}
  </div></section>`);
  tap($('[data-rules]', help), () => showRules());
  tap($('[data-tut]', help), () => {
    P.S.tutorialDone = false;
    P.save();
    toast('Gemacht! Beim nächsten Spiel gibt’s die Einführung.');
  });
  pane.appendChild(help);

  const last = P.S.lastBackup ? new Date(P.S.lastBackup).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  const data = h(`<section><h3 class="sub">Spielstand</h3><div class="list">
    ${link('data-export', 'Sichern', `<span class="bk-when">${last ? 'Zuletzt am ' + last : 'Noch nie gesichert'}</span>`, 'gift')}
    ${link('data-import', 'Laden', 'Aus einer gesicherten Datei', 'home')}
    ${link('data-copy', 'Als Text kopieren', 'Für den Umzug auf ein anderes Gerät', 'cards')}
    ${link('data-paste', 'Aus Text laden', 'Kopierten Spielstand einfügen', 'swap')}
    ${link('data-reset', 'Fortschritt löschen', 'Alles auf Anfang', 'close', 'danger')}
  </div><input type="file" accept=".json,application/json,text/plain" hidden></section>`);
  tap($('[data-export]', data), async () => {
    if (await backupSave()) $('.bk-when', data).textContent = 'Zuletzt heute';
  });
  const input = $('input[type=file]', data);
  tap($('[data-import]', data), () => {
    input.value = '';
    input.click();
  });
  const tryImport = async (text) => {
    let o = null;
    try {
      o = JSON.parse(text.trim());
      if (!o || o.app !== 'kaskade' || !o.save) throw new Error();
    } catch (e) {
      modal({ title: 'Das passt nicht ganz', html: '<p>Das ist kein Kaskade-Spielstand. Nimm bitte genau das, was du beim Sichern bekommen hast.</p>' });
      return;
    }
    const sv = o.save;
    const stars = Object.values(sv.stars || {}).reduce((n, m) => n + (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1), 0);
    const when = o.when ? new Date(o.when).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : 'unbekannt';
    const ok = await modal({
      title: 'Spielstand laden?',
      html: `<div class="imp-sum"><span>${dinoSVG({ ...(sv.avatar || {}), mood: 'happy' })}</span><div><b>Stufe ${sv.level || 1} · ${stars} Sterne</b><small>gesichert am ${esc(when)}</small></div></div><p>Dein jetziger Fortschritt wird dabei ersetzt.</p>`,
      buttons: [
        { label: 'Ja, laden', cls: 'primary', value: true },
        { label: 'Abbrechen', cls: 'ghost', value: false },
      ],
    });
    if (!ok) return;
    try {
      P.importSave(text.trim());
      applySettings();
      sfx('unlock');
      toast('Willkommen zurück! Dein Spielstand ist da.');
      go('home');
    } catch (e) {
      modal({ title: 'Hoppla', html: `<p>${esc(e.message || 'Der Spielstand ließ sich nicht laden.')}</p>` });
    }
  };
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    let text = '';
    try {
      text = await f.text();
    } catch (e) {}
    tryImport(text);
  });
  // Umzug als Text: funktioniert überall, auch wo Dateien nicht gehen
  tap($('[data-copy]', data), async () => {
    const text = P.exportSave();
    $('.bk-when', data).textContent = 'Zuletzt heute';
    try {
      await navigator.clipboard.writeText(text);
      toast('Kopiert! Füge den Text im neuen Spiel unter „Aus Text laden“ ein.', 3600);
    } catch (e) {
      const m = modal({ title: 'Spielstand als Text', html: `<p>Halte den Text gedrückt, wähle „Alles auswählen“ und dann „Kopieren“.</p><textarea readonly></textarea>`, buttons: [{ label: 'Fertig', cls: 'primary', value: true }] });
      const ta = document.querySelector('#overlay .modal textarea');
      if (ta) {
        ta.value = text;
        ta.addEventListener('focus', () => ta.select());
      }
      await m;
    }
  });
  tap($('[data-paste]', data), async () => {
    const m = modal({
      title: 'Aus Text laden',
      html: `<p>Füge hier den kopierten Spielstand ein.</p><textarea placeholder="Hier einfügen"></textarea>`,
      buttons: [
        { label: 'Laden', cls: 'primary', value: true },
        { label: 'Abbrechen', cls: 'ghost', value: false },
      ],
      dismiss: false,
    });
    const ta = document.querySelector('#overlay .modal textarea');
    if ((await m) && ta && ta.value.trim()) tryImport(ta.value);
  });
  tap($('[data-reset]', data), async () => {
    const a = await modal({
      title: 'Alles löschen?',
      html: '<p>Sterne, Muscheln, Album und Erfolge sind dann weg. Vielleicht vorher sichern?</p>',
      buttons: [
        { label: 'Erst sichern', cls: 'primary', value: 'save' },
        { label: 'Weiter zum Löschen', cls: 'danger', value: 'go' },
        { label: 'Abbrechen', cls: 'ghost', value: false },
      ],
    });
    if (a === 'save') return backupSave();
    if (a !== 'go') return;
    const b = await modal({
      title: 'Ganz sicher?',
      html: '<p>Das kann man nicht rückgängig machen. Deine Dinos fangen dann wieder im Ei an.</p>',
      buttons: [
        { label: 'Ja, alles löschen', cls: 'danger', value: true },
        { label: 'Nein, behalten', cls: 'primary', value: false },
      ],
    });
    if (!b) return;
    P.resetAll();
    applySettings();
    toast('Alles frisch. Viel Spaß beim neuen Anfang!');
    go('home');
  });
  pane.appendChild(data);

  pane.appendChild(h(`<p class="about">Gemacht für Vera, mit ganz viel Liebe.<br>Keine Werbung, alles bleibt auf diesem Handy.</p>`));
});
