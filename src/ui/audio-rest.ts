// Rests the page's audio while there is nothing to hear: when the page is hidden
// (another tab, another app, a locked phone), and when music and effects are both off.
// The orchestra is synthesized as it plays, which keeps a processor busy.

import { music } from './music/player';
import { sfx } from './sfx/synth';

/** Time for the music to fade out when it is switched off. */
const FADE_MS = 3000;

let timer = 0;

/** Call when the audio settings change. */
export function updateAudioRest() {
  window.clearTimeout(timer);
  if (document.visibilityState === 'hidden') sfx.rest(true);
  else if (music.enabled || sfx.enabled) sfx.rest(false);
  else timer = window.setTimeout(() => sfx.rest(true), FADE_MS);
}

export function installAudioRest() {
  document.addEventListener('visibilitychange', updateAudioRest);
  updateAudioRest();
}
