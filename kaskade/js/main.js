// Kaskade – Start.
import { go } from './ui.js';
import * as P from './progress.js';
import { setSound, setMusic, setTheme, initAudio } from './audio.js';
import './screens.js';
import './game.js';

P.load();
await P.restoreMirror();
setSound(P.S.settings.sound);
setMusic(P.S.settings.music);
setTheme(P.S.deck);
window.addEventListener('pointerdown', () => initAudio(), { once: true });
// Dauerhaften Speicher erbitten (iOS gewährt ihn Home-Bildschirm-Apps bevorzugt)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
// Beim Verlassen sofort sichern (iOS beendet Web-Apps ohne Vorwarnung)
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && P.save());
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('gesturestart', (e) => e.preventDefault());
go('home');
