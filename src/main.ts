import './ui/styles.css';
import { majorsOf } from './core/data/nations';
import { createGame } from './core/setup';
import { App } from './ui/app';
import { installAudioRest } from './ui/audio-rest';
import { DEFAULT_REALM, installDialogFallbacks } from './ui/dialogs';
import { installIcons } from './ui/hud/icons';
import { installInputMode } from './ui/input-mode';
import { music } from './ui/music/player';
import { prepareForGame } from './ui/prepare';
import { sfx } from './ui/sfx/synth';
import { TUTORIAL } from './ui/tutorial';

installIcons();
installInputMode();
// audio may only start after a gesture: the first click or key unlocks the effects and the music
for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => sfx.unlock(), { capture: true });
installDialogFallbacks();
installAudioRest();

const app = new App();
app.onNewGame = (nation, difficulty, seed, revealMap, era) => {
  const game = createGame({ humanNation: nation, difficulty, seed, revealMap, era });
  app.start(game);
};
app.onTutorial = () => {
  const game = createGame({ humanNation: TUTORIAL.nation, difficulty: TUTORIAL.difficulty, seed: TUTORIAL.seed, revealMap: true });
  app.start(game, { tutorial: true });
};
// ?autoplay=50&nation=france&seed=3: a bot plays the human's realm, for testing in a browser.
// Anyone can send such a link, so the bot's turns are not autosaved and an unknown realm falls back to the default
const params = new URLSearchParams(location.search);
const autoplay = Number(params.get('autoplay'));
if (autoplay > 0) {
  const era = params.get('era') === 'classical' ? 'classical' : 'medieval';
  const nation = majorsOf(era).find((n) => n.id === params.get('nation'))?.id ?? DEFAULT_REALM[era];
  app.onNewGame(nation, 'normal', Number(params.get('seed')) || undefined, false, era);
  app.autoplay(autoplay).then((r) => {
    console.info(`autoplay: ${r.turns} turns, ${r.problems.length} problems`);
    for (const p of r.problems) console.error(p);
    Object.assign(window, { stratagemAutoplay: r });
  });
} else {
  app.menu();
  prepareForGame();
}
// a turn's autosave waits for an idle moment; don't lose it if the page goes away first
window.addEventListener('pagehide', () => app.flushAutosave());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && app.flushAutosave());
music.setScene({ kind: 'menu' });

// the built site keeps itself on the device, to play offline and install as an app
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('service worker:', e));
    // saves live in localStorage: once installed, ask the browser not to clear it when space runs low
    // (not before: some browsers ask the player for permission)
    if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) void navigator.storage?.persist?.();
  });
}

// handy for debugging from the console
Object.assign(window, { stratagem: app, stratagemMusic: music });
