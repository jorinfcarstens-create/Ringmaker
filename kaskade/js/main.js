// Kaskade – Start.
import { go } from './ui.js';
import * as P from './progress.js';
import { setSound, setMusic, setTheme, initAudio } from './audio.js';
import './screens.js';
import './game.js';

P.load();
setSound(P.S.settings.sound);
setMusic(P.S.settings.music);
setTheme(P.S.deck);
window.addEventListener('pointerdown', () => initAudio(), { once: true });
// Dauerhaften Speicher erbitten (iOS gewährt ihn Home-Bildschirm-Apps bevorzugt)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('gesturestart', (e) => e.preventDefault());
go('home');
