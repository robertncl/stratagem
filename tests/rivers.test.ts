import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/setup';
import { hexCenter } from '../src/core/hex';
import { hash2 } from '../src/core/rng';
import { riverShape } from '../src/ui/render/rivers';

const SIZE = 30;
const g = createGame({ seed: 3, humanNation: 'france' });
const center = (t: number) => hexCenter(t % g.map.width, Math.floor(t / g.map.width), SIZE);
const bend = (i: number) => hash2(i, 1, 3) - 0.5;
const rivers = g.map.rivers.map((r) => r.path.map(center));

describe('the course of a river', () => {
  it('has no corners', () => {
    for (const centers of rivers) {
      const { line } = riverShape(centers, null, bend, SIZE);
      for (let k = 1; k < line.length - 1; k++) {
        const a = Math.atan2(line[k][1] - line[k - 1][1], line[k][0] - line[k - 1][0]);
        const b = Math.atan2(line[k + 1][1] - line[k][1], line[k + 1][0] - line[k][0]);
        const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
        expect(turn).toBeLessThan(Math.PI / 4);
      }
    }
  });

  it('stays on its tiles, from the first to the last', () => {
    for (const centers of rivers) {
      const { line } = riverShape(centers, null, bend, SIZE);
      expect(line[0]).toEqual(centers[0]);
      expect(line[line.length - 1]).toEqual(centers[centers.length - 1]);
      for (const [x, y] of line) expect(Math.min(...centers.map(([cx, cy]) => Math.hypot(x - cx, y - cy)))).toBeLessThanOrEqual(SIZE);
    }
  });

  it('widens all the way to the shore, and runs on into the sea', () => {
    const sea: [number, number] = [300, 0];
    const { line, width, mouth } = riverShape([[0, 0], [52, 0], [104, 0], [156, 0], [208, 0], [248, 0]], sea, () => 0, SIZE);
    for (let k = 1; k < width.length; k++) expect(width[k]).toBeGreaterThan(width[k - 1]);
    // halfway to the middle of the sea tile is the shore
    expect(line[line.length - 1]).toEqual([274, 0]);
    expect(mouth[0]).toEqual([274, 0]);
    expect(mouth[mouth.length - 1][0]).toBeGreaterThan(280);
    expect(mouth[mouth.length - 1][0]).toBeLessThan(300);
  });
});
