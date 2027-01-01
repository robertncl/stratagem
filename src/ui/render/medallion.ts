// Frames a unit's sprite for the round portrait in the unit panel. On the map every
// sprite has the same frame, with room above for a pike and the ground near the
// bottom, so as a portrait most units were small, low and cut off by the rim.

/** Alpha from which a pixel belongs to the model or its outline: the shadow on the ground is fainter. */
const SOLID = 150;
/** How far the model reaches towards the rim. */
const FILL = 0.9;

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** The circle about the middle of the solid pixels that holds them all; null if there are none. `data` is RGBA. */
export function solidCircle(data: ArrayLike<number>, w: number, h: number): Circle | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  // the ends of each row's solid part are all that matters for the circle
  const ends: [number, number, number][] = [];
  for (let y = 0; y < h; y++) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < SOLID) continue;
      if (first < 0) first = x;
      last = x;
    }
    if (first < 0) continue;
    ends.push([y, first, last]);
    x0 = Math.min(x0, first);
    x1 = Math.max(x1, last);
    y0 = Math.min(y0, y);
    y1 = y;
  }
  if (!ends.length) return null;
  const x = (x0 + x1 + 1) / 2;
  const y = (y0 + y1 + 1) / 2;
  let r = 0;
  for (const [row, a, b] of ends) r = Math.max(r, Math.hypot(Math.max(x - a, b + 1 - x), Math.max(y - row, row + 1 - y)));
  return { x, y, r };
}

/** The sprite as a square picture, the model filling the circle inside it; null if the sprite is blank. */
export function medallion(sprite: HTMLCanvasElement): HTMLCanvasElement | null {
  const { width: w, height: h } = sprite;
  const copy = document.createElement('canvas');
  copy.width = w;
  copy.height = h;
  const ctx = copy.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(sprite, 0, 0);
  const c = solidCircle(ctx.getImageData(0, 0, w, h).data, w, h);
  if (!c) return null;
  const size = Math.ceil((c.r * 2) / FILL);
  const out = document.createElement('canvas');
  out.width = out.height = size;
  out.getContext('2d', { willReadFrequently: true })!.drawImage(copy, size / 2 - c.x, size / 2 - c.y);
  return out;
}
