// The arrow keys move the view for as long as they are held, and + and − zoom it:
// smoothly and by the clock, not in jumps whenever the keyboard repeats the key.

/** Pixels to move the map by, and the factor to zoom it by. */
export interface Move {
  dx: number;
  dy: number;
  zoom: number;
}

/** How long a tap takes to do its move; a key held down goes on at that speed. */
const PAN_MS = 45;
const ZOOM_MS = 110;
/** A frame that took longer counts as this, so that the view doesn't leap after a pause. */
const LONGEST_FRAME_MS = 100;

export class Steering {
  /** keys that are down, or were tapped and have some of the tap's time left */
  private keys = new Map<string, { tap: Move; ms: number; held: boolean; left: number }>();
  private at = 0;
  /** parts of a pixel still to be moved */
  private rest = { x: 0, y: 0 };

  /** A key went down, or repeats. `code` tells it apart, `tap` is what a short press does. */
  press(code: string, tap: Move, now: number) {
    const key = this.keys.get(code);
    if (key?.held) return;
    if (!this.keys.size) this.at = now;
    const ms = tap.zoom === 1 ? PAN_MS : ZOOM_MS;
    // without a code there is no telling when it is let go
    this.keys.set(code, { tap, ms, held: !!code, left: (key?.left ?? 0) + ms });
  }

  release(code: string) {
    const key = this.keys.get(code);
    if (key) key.held = false;
  }

  /** Let go of everything. */
  stop() {
    this.keys.clear();
  }

  /** What to move the view by at `now`, or null when no key is moving it. */
  step(now: number): Move | null {
    if (!this.keys.size) return null;
    const ms = Math.min(LONGEST_FRAME_MS, Math.max(0, now - this.at));
    this.at = Math.max(this.at, now);
    let zoom = 1;
    for (const [code, key] of this.keys) {
      const taps = (key.held ? ms : Math.min(ms, key.left)) / key.ms;
      this.rest.x += key.tap.dx * taps;
      this.rest.y += key.tap.dy * taps;
      zoom *= key.tap.zoom ** taps;
      key.left = Math.max(0, key.left - ms);
      if (!key.held && !key.left) this.keys.delete(code);
    }
    // whole pixels: the terrain is drawn on those, and what stands on it would tremble
    const dx = Math.round(this.rest.x);
    const dy = Math.round(this.rest.y);
    this.rest.x -= dx;
    this.rest.y -= dy;
    return { dx, dy, zoom };
  }
}
