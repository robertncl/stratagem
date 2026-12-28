import { describe, expect, it } from 'vitest';
import { Steering } from '../src/ui/steering';

const LEFT = { dx: 80, dy: 0, zoom: 1 };
const DOWN = { dx: 0, dy: -80, zoom: 1 };
const CLOSER = { dx: 0, dy: 0, zoom: 1.2 };

/** Draw frames at `fps` from `from` until `to` (ms), and add up the moves. */
function run(s: Steering, from: number, to: number, fps = 60) {
  const sum = { dx: 0, dy: 0, zoom: 1, moving: false };
  for (let i = 1; i <= Math.round(((to - from) / 1000) * fps); i++) {
    const m = s.step(from + (i * 1000) / fps);
    sum.moving = !!m;
    if (!m) break;
    sum.dx += m.dx;
    sum.dy += m.dy;
    sum.zoom *= m.zoom;
    expect(Number.isInteger(m.dx) && Number.isInteger(m.dy)).toBe(true);
  }
  return sum;
}

describe('camera keys', () => {
  it('moves the map by the same amount for every tap, however short', () => {
    for (const fps of [24, 60, 144]) {
      const s = new Steering();
      s.press('ArrowLeft', LEFT, 0);
      s.release('ArrowLeft');
      expect(run(s, 0, 1000, fps)).toEqual({ dx: 80, dy: 0, zoom: 1, moving: false });
    }
  });

  it('goes on at the same speed on every screen while a key is held, and stops when it is let go', () => {
    const far = [30, 60, 144].map((fps) => {
      const s = new Steering();
      s.press('ArrowLeft', LEFT, 0);
      const held = run(s, 0, 1000, fps).dx;
      s.release('ArrowLeft');
      expect(run(s, 1000, 2000, fps).dx).toBe(0);
      return held;
    });
    expect(Math.max(...far) - Math.min(...far)).toBeLessThan(3);
    expect(far[1]).toBeGreaterThan(1200);
  });

  it('is not sped up by the keyboard repeating the key', () => {
    const once = new Steering();
    const repeated = new Steering();
    once.press('ArrowDown', DOWN, 0);
    for (let t = 0; t < 500; t += 30) repeated.press('ArrowDown', DOWN, t);
    expect(run(repeated, 0, 500).dy).toBe(run(once, 0, 500).dy);
  });

  it('counts quick taps one by one', () => {
    const s = new Steering();
    for (let i = 0; i < 3; i++) {
      s.press('ArrowLeft', LEFT, 0);
      s.release('ArrowLeft');
    }
    expect(run(s, 0, 1000).dx).toBe(240);
  });

  it('moves both ways at once, and zooms', () => {
    const s = new Steering();
    s.press('ArrowLeft', LEFT, 0);
    s.press('ArrowDown', DOWN, 0);
    s.press('Equal', CLOSER, 0);
    for (const k of ['ArrowLeft', 'ArrowDown', 'Equal']) s.release(k);
    const sum = run(s, 0, 1000);
    expect([sum.dx, sum.dy]).toEqual([80, -80]);
    expect(sum.zoom).toBeCloseTo(1.2);
  });

  it('stops when the window loses the keyboard, and does not leap after a pause', () => {
    const s = new Steering();
    s.press('ArrowLeft', LEFT, 0);
    expect(s.step(60_000)!.dx).toBeLessThan(200);
    s.stop();
    expect(s.step(60_100)).toBeNull();
  });

  it('takes a key that cannot be told apart as a tap', () => {
    const s = new Steering();
    s.press('', LEFT, 0);
    expect(run(s, 0, 1000)).toEqual({ dx: 80, dy: 0, zoom: 1, moving: false });
  });
});
