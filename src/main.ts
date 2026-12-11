import './ui/styles.css';
import { createGame } from './core/setup';
import { App } from './ui/app';
import { installDialogFallbacks } from './ui/dialogs';
import { installIcons } from './ui/hud/icons';
import { installInputMode } from './ui/input-mode';
import { music } from './ui/music/player';
import { sfx } from './ui/sfx/synth';
import { TUTORIAL } from './ui/tutorial';

installIcons();
installInputMode();
// audio may only start after a gesture: the first click or key unlocks the effects and the music
for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => sfx.unlock(), { capture: true });
installDialogFallbacks();

const app = new App();
app.onNewGame = (nation, difficulty, seed, revealMap, era) => {
  const game = createGame({ humanNation: nation, difficulty, seed, revealMap, era });
  app.start(game);
};
app.onTutorial = () => {
  const game = createGame({ humanNation: TUTORIAL.nation, difficulty: TUTORIAL.difficulty, seed: TUTORIAL.seed, revealMap: true });
  app.start(game, { tutorial: true });
};
// ?autoplay=50&nation=france&seed=3: a bot plays the human's realm, for testing in a browser
const params = new URLSearchParams(location.search);
const autoplay = Number(params.get('autoplay'));
if (autoplay > 0) {
  app.onNewGame(params.get('nation') ?? 'france', 'normal', Number(params.get('seed')) || undefined, false, params.get('era') === 'classical' ? 'classical' : 'medieval');
  app.autoplay(autoplay).then((r) => {
    console.info(`autoplay: ${r.turns} turns, ${r.problems.length} problems`);
    for (const p of r.problems) console.error(p);
    Object.assign(window, { stratagemAutoplay: r });
  });
} else app.menu();
// a turn's autosave waits for an idle moment; don't lose it if the page goes away first
window.addEventListener('pagehide', () => app.flushAutosave());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && app.flushAutosave());
music.setScene({ kind: 'menu' });

// handy for debugging from the console
Object.assign(window, { stratagem: app, stratagemMusic: music });
