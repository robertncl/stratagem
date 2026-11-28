import { describe, expect, it } from 'vitest';
import { ALL_MAJORS, MAJOR_NATIONS } from '../src/core/data/nations';
import { createGame } from '../src/core/setup';
import { leaderPortrait } from '../src/ui/render/portraits';

describe('leaders', () => {
  it('every great power of either era has a leader with a portrait', () => {
    for (const n of ALL_MAJORS) {
      expect(n.leader.name).toBeTruthy();
      expect(n.leader.title).toBeTruthy();
      if (MAJOR_NATIONS.includes(n)) expect(n.leader.years).toMatch(/\d{4}–\d{4}/);
      else expect(n.leader.years).toMatch(/\d/);
      const svg = leaderPortrait(n.id, 60);
      expect(svg).toContain('<svg');
      expect(svg).toContain(`Portrait of ${n.leader.name}`);
    }
  });

  it('players are led by their nation’s leader', () => {
    const g = createGame({ seed: 7, humanNation: 'castile' });
    expect(g.player(g.humanId).ruler).toBe('Isabella I');
  });

  it('gives each portrait its own gradient ids', () => {
    const ids = (svg: string) => [...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    const a = ids(leaderPortrait('england'));
    const b = ids(leaderPortrait('england'));
    expect(a.length).toBeGreaterThan(0);
    expect(a.filter((x) => b.includes(x))).toEqual([]);
  });
});
