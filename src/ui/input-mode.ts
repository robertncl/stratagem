// Touch or mouse: which the player is using, so the interface can say "tap"
// rather than "right-click" and hide keyboard hints a phone has no keys for.
// Also whether they go from button to button with Tab.

let touch: boolean | null = null;
let tab = false;
const listeners: (() => void)[] = [];

/** Whether the player plays by touch: the last pointer used, or before any, whether the main pointer is coarse. */
export function touchUI(): boolean {
  if (touch !== null) return touch;
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

/**
 * Whether the player got to the focused button with Tab. A click leaves the focus on a
 * button too, but then Enter and Space should go on being the game's hotkeys.
 */
export function usingTab(): boolean {
  return tab;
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
  window.addEventListener('keydown', (e) => e.key === 'Tab' && (tab = true), { capture: true });
  window.addEventListener(
    'pointerdown',
    (e) => {
      tab = false;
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
