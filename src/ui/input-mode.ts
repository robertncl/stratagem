// Touch or mouse: which the player is using, so the interface can say "tap"
// rather than "right-click" and hide keyboard hints a phone has no keys for.

let touch: boolean | null = null;
const listeners: (() => void)[] = [];

/** Whether the player plays by touch: the last pointer used, or before any, whether the main pointer is coarse. */
export function touchUI(): boolean {
  if (touch !== null) return touch;
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Wording for the two ways to play: `act('Right-click', 'Tap')`. */
export function act(mouse: string, finger: string): string {
  return touchUI() ? finger : mouse;
}

/** Call when the interface's wording depends on the input mode. */
export function onInputModeChange(fn: () => void) {
  listeners.push(fn);
}

/** Follow the pointer the player uses (a laptop with a touch screen can switch back and forth). */
export function installInputMode() {
  document.body.classList.toggle('touch', touchUI());
  window.addEventListener(
    'pointerdown',
    (e) => {
      // a pen hovers and has a barrel button, so it plays like a mouse
      const now = e.pointerType === 'touch';
      if (now === touchUI() && touch !== null) return;
      const changed = now !== touchUI();
      touch = now;
      document.body.classList.toggle('touch', now);
      if (changed) for (const fn of listeners) fn();
    },
    { capture: true },
  );
}
