// Kaskade audio: all sounds synthesized with Web Audio. No assets, no DOM access at import time.
let ctx = null, master = null, sfxBus = null, musicBus = null, reverbIn = null;
let soundOn = true, musicOn = false, theme = 'nest';
let musicTimer = null, musicStep = 0, hooked = false;
const lastPlayed = {};

const THEMES = {
  nest:    { root: 60, scale: [0,2,4,7,9],   partial: 4.0, decay: 1.0, bright: 1.0, oct: 0,  wave: 'sine',     lp: 6000, wet: 0.25 },
  vulkan:  { root: 55, scale: [0,3,5,7,10],  partial: 2.0, decay: 1.2, bright: 0.6, oct: -1, wave: 'triangle', lp: 2200, wet: 0.2 },
  eiszeit: { root: 67, scale: [0,2,4,7,9],   partial: 5.4, decay: 1.8, bright: 1.4, oct: 0,  wave: 'sine',     lp: 9000, wet: 0.45 },
  urmeer:  { root: 57, scale: [0,2,5,7,9],   partial: 3.0, decay: 0.9, bright: 0.7, oct: 0,  wave: 'sine',     lp: 1800, wet: 0.4, bubbly: true },
  klippen: { root: 64, scale: [0,2,4,7,9],   partial: 3.0, decay: 1.1, bright: 1.1, oct: 0,  wave: 'triangle', lp: 7000, wet: 0.5 },
  museum:  { root: 72, scale: [0,4,7,9,12],  partial: 6.0, decay: 0.7, bright: 1.2, oct: 0,  wave: 'sine',     lp: 8000, wet: 0.2 },
};
const T = () => THEMES[theme] || THEMES.nest;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// pentatonic note by index (can exceed scale length -> higher octaves)
function note(i, th = T(), base = 0) {
  const n = th.scale.length, o = Math.floor(i / n), d = ((i % n) + n) % n;
  return mtof(th.root + base + th.oct * 12 + th.scale[d] + o * 12);
}

function makeImpulse(c, secs, decay) {
  const len = Math.floor(c.sampleRate * secs), buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function ensure() {
  if (ctx) return ctx;
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 20; comp.ratio.value = 6;
    comp.attack.value = 0.003; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    const conv = ctx.createConvolver(); conv.buffer = makeImpulse(ctx, 1.6, 3);
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    reverbIn = ctx.createGain(); reverbIn.connect(conv); conv.connect(wet); wet.connect(master);
    if (!hooked && typeof document !== 'undefined') {
      hooked = true;
      document.addEventListener('visibilitychange', () => {
        if (!ctx) return;
        try {
          if (document.hidden) ctx.suspend(); else if (soundOn || musicOn) ctx.resume();
        } catch (e) {}
      });
    }
  } catch (e) { ctx = null; }
  return ctx;
}

// Core voice: soft mallet tone with a decaying overtone.
function voice(bus, freq, t, o = {}) {
  const th = T();
  const dur = (o.dur || 0.5) * th.decay, vol = (o.vol == null ? 0.25 : o.vol);
  const g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = Math.min(o.lp || th.lp, 12000);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(lp); lp.connect(bus);
  const stop = t + dur + 0.05;
  const o1 = ctx.createOscillator(); o1.type = o.wave || th.wave; o1.frequency.setValueAtTime(freq, t);
  if (o.slide) o1.frequency.exponentialRampToValueAtTime(Math.max(20, freq * o.slide), t + dur * 0.8);
  o1.connect(g); o1.start(t); o1.stop(stop);
  if (o.overtone !== false) {
    const o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o2.type = 'sine'; o2.frequency.setValueAtTime(freq * (o.partial || th.partial), t);
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(0.35 * th.bright, t + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.25);
    o2.connect(g2); g2.connect(g); o2.start(t); o2.stop(t + dur * 0.3);
  }
  if (o.verb) { const s = ctx.createGain(); s.gain.value = o.verb * T().wet * 2; lp.connect(s); s.connect(reverbIn); }
}

function noiseBurst(t, dur, vol, f0, f1, type = 'bandpass', q = 1) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(sfxBus); src.start(t); src.stop(t + dur + 0.02);
}

const B = () => sfxBus;
const SOUNDS = {
  tap(t) { voice(B(), note(5), t, { dur: 0.12, vol: 0.14 }); },
  pick(t) { voice(B(), note(2), t, { dur: 0.15, vol: 0.14, slide: 1.12 }); },
  place(t, arg) {
    const n = Math.max(1, Math.min(20, Math.round(+arg || 1)));
    voice(B(), note(Math.min(n - 1, 14) + 1), t, { dur: 0.45, vol: 0.22, verb: 0.5 });
  },
  treasure(t) {
    [0, 2, 4, 6].forEach((k, i) => voice(B(), note(k + 5), t + i * 0.055, { dur: 0.6, vol: 0.15, verb: 1, wave: 'sine' }));
    voice(B(), note(12), t + 0.24, { dur: 0.9, vol: 0.1, verb: 1.5, partial: 2.76 });
  },
  discard(t) { voice(B(), 110, t, { dur: 0.16, vol: 0.28, slide: 0.6, overtone: false, lp: 600 }); noiseBurst(t, 0.06, 0.05, 600, 200, 'lowpass'); },
  draw(t) { noiseBurst(t, 0.09, 0.07, 2500, 5000, 'bandpass', 1.5); voice(B(), note(7), t + 0.05, { dur: 0.1, vol: 0.06 }); },
  comet(t) {
    noiseBurst(t, 0.7, 0.09, 400, 4500, 'bandpass', 2);
    voice(B(), note(5), t, { dur: 0.7, vol: 0.08, slide: 3, wave: 'sine', overtone: false, verb: 1 });
    [10, 12, 14].forEach((k, i) => voice(B(), note(k), t + 0.35 + i * 0.07, { dur: 0.5, vol: 0.09, verb: 1.5 }));
  },
  farblauf(t) { [0, 2, 4].forEach((k, i) => voice(B(), note(k + 5), t + i * 0.09, { dur: 0.35, vol: 0.2, verb: 0.6 })); },
  cascade(t) {
    [0, 1, 2, 3, 4, 5, 7].forEach((k, i) => voice(B(), note(k + 5), t + i * 0.07, { dur: 0.6, vol: 0.17, verb: 1 }));
    [12, 13, 14, 15].forEach((k, i) => voice(B(), note(k), t + 0.45 + i * 0.05, { dur: 0.8, vol: 0.07, verb: 2, partial: 2.76 }));
  },
  turn(t) { voice(B(), note(7), t, { dur: 0.5, vol: 0.12, verb: 1, partial: 2.76 }); voice(B(), note(10), t + 0.12, { dur: 0.6, vol: 0.1, verb: 1 }); },
  oppPlace(t) { voice(B(), note(2), t, { dur: 0.3, vol: 0.1, lp: 1800 }); },
  error(t) { voice(B(), note(3), t, { dur: 0.2, vol: 0.14, overtone: false, wave: 'triangle' }); voice(B(), note(1), t + 0.11, { dur: 0.28, vol: 0.14, overtone: false, wave: 'triangle' }); },
  star(t, arg) {
    const n = Math.max(1, Math.min(3, Math.round(+arg || 1)));
    voice(B(), note(5 + n * 2), t, { dur: 0.8, vol: 0.2, verb: 1.2 });
    voice(B(), note(12 + n * 2), t + 0.06, { dur: 0.7, vol: 0.08, verb: 1.5, partial: 2.76 });
  },
  win(t) {
    [[5,0],[7,0.14],[9,0.28],[12,0.42]].forEach(([k, d]) => voice(B(), note(k), t + d, { dur: 0.5, vol: 0.2, verb: 1 }));
    [5, 7, 9].forEach(k => voice(B(), note(k + 5), t + 0.6, { dur: 1.0, vol: 0.1, verb: 1.5 }));
    voice(B(), note(14), t + 0.7, { dur: 0.9, vol: 0.12, verb: 1.5 });
  },
  lose(t) { [[7,0],[5,0.2],[4,0.42],[2,0.64]].forEach(([k, d], i) => voice(B(), note(k), t + d, { dur: 0.4 + i * 0.05, vol: 0.15, lp: 2500, verb: 0.6 })); },
  unlock(t) { [3, 5, 8, 10].forEach((k, i) => voice(B(), note(k + 2), t + i * 0.08, { dur: 0.7, vol: 0.15, verb: 1.2, partial: 2.76 })); },
  coin(t) { voice(B(), mtof(88), t, { dur: 0.18, vol: 0.1, wave: 'triangle', verb: 0.5 }); voice(B(), mtof(93), t + 0.06, { dur: 0.3, vol: 0.09, wave: 'triangle', verb: 0.5 }); },
  level(t) { [0, 2, 4, 5, 7].forEach((k, i) => voice(B(), note(k + 5), t + i * 0.09, { dur: 0.6, vol: 0.17, verb: 1 })); voice(B(), note(15), t + 0.5, { dur: 1.0, vol: 0.1, verb: 2 }); },
  roar(t) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(), o = ctx.createOscillator();
    o.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 3;
    o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.1);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(lp); lp.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.38);
  },
};

export function initAudio() {
  try {
    const c = ensure();
    if (!c) return;
    if (c.state !== 'running') { const p = c.resume(); if (p && p.catch) p.catch(() => {}); }
    if (musicOn) startMusic();
  } catch (e) {}
}

export function setSound(on) { soundOn = !!on; }

export function setTheme(deckId) { if (THEMES[deckId]) theme = deckId; }

export function sfx(name, arg) {
  try {
    if (!soundOn || !ctx || !SOUNDS[name] || ctx.state === 'closed') return;
    const now = performance.now();
    if (lastPlayed[name] != null && now - lastPlayed[name] < 30) return;
    lastPlayed[name] = now;
    SOUNDS[name](ctx.currentTime + 0.005, arg);
  } catch (e) {}
}

// ---- generative music ----
function musicNote() {
  if (!ctx || !musicOn) return;
  const th = T(), t = ctx.currentTime + 0.05;
  musicStep++;
  const phrase = Math.random() < 0.4 ? 2 + Math.floor(Math.random() * 2) : 1;
  let idx = Math.floor(Math.random() * 8) + 2;
  for (let i = 0; i < phrase; i++) {
    idx = Math.max(0, Math.min(11, idx + Math.floor(Math.random() * 5) - 2));
    const f = note(idx, th, -12 + (th.bubbly ? 0 : 0));
    voice(musicBus, f, t + i * (0.45 + Math.random() * 0.25), { dur: 2.2, vol: 0.2, verb: 2.5, attack: 0.012 });
    if (th.bubbly && Math.random() < 0.5) voice(musicBus, f * 2, t + 0.2 + i * 0.5, { dur: 0.3, vol: 0.05, slide: 1.5, overtone: false, verb: 1 });
  }
  musicTimer = setTimeout(musicNote, 2200 + Math.random() * 3800);
}

function startMusic() {
  if (!ctx || musicTimer) return;
  const t = ctx.currentTime;
  musicBus.gain.cancelScheduledValues(t);
  musicBus.gain.setValueAtTime(musicBus.gain.value, t);
  musicBus.gain.linearRampToValueAtTime(0.28, t + 2);
  musicTimer = setTimeout(musicNote, 400);
}

export function setMusic(on) {
  try {
    musicOn = !!on;
    if (musicOn) { if (ctx) startMusic(); }
    else {
      if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
      if (ctx && musicBus) {
        const t = ctx.currentTime;
        musicBus.gain.cancelScheduledValues(t);
        musicBus.gain.setValueAtTime(musicBus.gain.value, t);
        musicBus.gain.linearRampToValueAtTime(0, t + 0.4);
      }
    }
  } catch (e) {}
}
