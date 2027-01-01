import { describe, expect, it } from 'vitest';
import { solidCircle } from '../src/ui/render/medallion';

/** RGBA pixels from a drawing: # is the model, . its shadow. */
function pixels(rows: string[]): [Uint8ClampedArray, number, number] {
  const w = rows[0].length;
  const data = new Uint8ClampedArray(w * rows.length * 4);
  rows.forEach((row, y) => [...row].forEach((c, x) => (data[(y * w + x) * 4 + 3] = c === '#' ? 255 : c === '.' ? 107 : 0)));
  return [data, w, rows.length];
}

describe("a unit's portrait", () => {
  it('is centred on the model, not on its shadow', () => {
    const c = solidCircle(...pixels(['        ', '  ##    ', '  ##... ', '        ']))!;
    expect(c).toMatchObject({ x: 3, y: 2 });
    expect(c.r).toBeCloseTo(Math.SQRT2);
  });

  it('holds every part of the model', () => {
    const rows = ['#       ', ' #      ', '  ####  ', '  #### #', '        '];
    const c = solidCircle(...pixels(rows))!;
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch !== '#') return;
        for (const [px, py] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) expect(Math.hypot(px - c.x, py - c.y)).toBeLessThanOrEqual(c.r + 1e-9);
      }),
    );
  });

  it('is nothing for a blank sprite', () => {
    expect(solidCircle(...pixels(['    ', ' .. ']))).toBeNull();
  });
});
