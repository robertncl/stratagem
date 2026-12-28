// What every game needs and takes a moment to make: the terrain textures, the 3D
// model code and its shaders. Done piece by piece while the player is still in the
// menu, so that the map comes up at once. A game that starts sooner makes the rest.

import { prepareTexture } from './render/textures';

export function prepareForGame() {
  const idle = (fn: () => void) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(fn);
    else setTimeout(fn, 50); // Safari
  };
  const models = () =>
    import('./render/three/models')
      .then((m) => idle(() => void m.warmUp().catch(() => {})))
      // the renderer imports them again, and copes without
      .catch(() => {});
  const step = () => {
    if (prepareTexture()) idle(step);
    else void models();
  };
  idle(step);
}
