import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/setup';
import { prereqsIn, TECHS, TECH_LIST } from '../src/core/data/techs';
import { inEra, StartEra } from '../src/core/era';
import { UNIT_LIST } from '../src/core/data/units';
import { BUILDING_LIST } from '../src/core/data/buildings';

describe('tech tree', () => {
  it.each(['medieval', 'classical'] as StartEra[])('is well formed in a %s game: prerequisites exist there, come from the same or an earlier era, and nothing is a dead end', (era) => {
    const here = TECH_LIST.filter((t) => inEra(t, era));
    const ids = new Set(here.map((t) => t.id));
    for (const t of here) {
      for (const r of prereqsIn(t, era)) {
        expect(ids.has(r), `${t.id} needs ${r}`).toBe(true);
        expect(TECHS[r].era).toBeLessThanOrEqual(t.era);
      }
    }
    const last = Math.max(...here.map((t) => t.era));
    for (const t of here) {
      if (t.era === last) continue;
      const leads = here.some((x) => prereqsIn(x, era).includes(t.id));
      expect(leads, `${t.id} leads nowhere`).toBe(true);
    }
  });

  it('every tech unlocks something or says what it does', () => {
    for (const t of TECH_LIST) {
      const unlocks = UNIT_LIST.some((u) => u.tech === t.id) || BUILDING_LIST.some((b) => b.tech === t.id) || !!t.note;
      expect(unlocks, `${t.id} unlocks nothing`).toBe(true);
    }
  });
});

describe('research goals', () => {
  it('lists the path to a goal with prerequisites first', () => {
    const g = createGame({ seed: 7, humanNation: 'france' });
    const me = g.humanId;
    const path = g.techPath(me, 'education');
    expect(path[path.length - 1]).toBe('education');
    expect(path).not.toContain('masonry'); // France starts with it
    for (const [i, t] of path.entries()) for (const r of TECHS[t].prereqs) if (!g.hasTech(me, r)) expect(path.indexOf(r)).toBeLessThan(i);
  });

  it('works toward the goal step by step and clears it on arrival', () => {
    const g = createGame({ seed: 7, humanNation: 'france' });
    const me = g.humanId;
    const p = g.player(me);
    g.setResearchGoal(me, 'theology');
    expect(['pottery']).toContain(p.research);
    g.grantTech(me, 'pottery');
    expect(p.research).toBe('writing');
    g.grantTech(me, 'writing');
    expect(p.research).toBe('theology');
    g.grantTech(me, 'theology');
    expect(p.researchGoal).toBeNull();
    expect(p.research).toBeNull();
  });

  it('keeps current research if it is already on the way', () => {
    const g = createGame({ seed: 7, humanNation: 'france' });
    const me = g.humanId;
    g.setResearch(me, 'pottery');
    g.setResearchGoal(me, 'banking');
    expect(g.player(me).research).toBe('pottery');
  });
});
