import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import { createGame } from '../src/core/setup';
import { runAI, acceptsPeace, techValue } from '../src/core/ai/ai';
import { forgetResourceTiles } from '../src/core/rules/resources';
import { invariantProblems } from '../src/core/bot/invariants';
import { BUILDINGS, BUILDING_LIST } from '../src/core/data/buildings';
import { TERRAIN } from '../src/core/data/terrain';
import { canBuild } from '../src/core/rules/cities';
import { previewCombat } from '../src/core/rules/combat';
import { distance } from '../src/core/hex';

function checkInvariants(g: ReturnType<typeof createGame>) {
  expect(invariantProblems(g)).toEqual([]);
}

describe('AI simulation', () => {
  it('plays a long all-AI game without breaking invariants', () => {
    const g = createGame({ seed: 42, humanNation: null });
    g.ai = runAI;
    const startCities = g.s.cities.length;
    const t0 = performance.now();
    const timeline: string[] = [];
    for (let t = 0; t < 200 && !g.s.winner; t++) {
      g.endTurn();
      if (t % 10 === 0) checkInvariants(g);
      if (t % 25 === 0) {
        timeline.push(
          `T${g.s.turn}: ` +
            g.majors()
              .map((p) => `${p.nation} c${g.citiesOf(p.id).length} u${g.unitsOf(p.id).length} t${p.techs.length} g${p.gold}`)
              .join(' | '),
        );
      }
    }
    const ms = performance.now() - t0;
    checkInvariants(g);
    const wars = g.s.log.filter((e) => e.kind === 'war').length;
    const captures = g.s.log.filter((e) => e.kind === 'city' && e.text.includes('captures')).length;
    const battles = g.s.log.filter((e) => e.kind === 'combat').length;
    const scratch = process.env.STRATAGEM_SIM_OUT;
    if (scratch) {
      fs.writeFileSync(
        scratch,
        [...timeline, `turns=${g.s.turn} ms=${Math.round(ms)} cities=${g.s.cities.length} wars=${wars} captures=${captures} winner=${JSON.stringify(g.s.winner)}`,
          ...g.s.log.filter((e) => e.kind === 'war' || e.kind === 'wonder' || e.text.includes('captures')).map((e) => `${e.turn}: ${e.text}`)].join('\n'),
      );
    }
    expect(g.s.cities.length).toBeGreaterThan(startCities + 15);
    expect(Math.max(...g.majors().map((p) => p.techs.length))).toBeGreaterThan(12);
    expect(wars).toBeGreaterThan(0);
    // wars are fought (whether a city falls in this one game is down to the luck of the map)
    expect(battles).toBeGreaterThan(0);
    expect(ms / g.s.turn).toBeLessThan(400);
  }, 120_000);

  it('evaluates peace offers', () => {
    const g = createGame({ seed: 3, humanNation: 'england' });
    const fr = g.s.players.find((p) => p.nation === 'france')!.id;
    g.declareWar(g.humanId, fr);
    expect(acceptsPeace(g, fr, g.humanId)).toBe(false); // too soon
    g.s.turn += 40;
    expect(acceptsPeace(g, fr, g.humanId)).toBe(true);
  });
});

describe('AI economy', () => {
  // a great power at peace, late enough that it no longer settles
  const settled = () => {
    const g = createGame({ seed: 3, humanNation: 'england' });
    const fr = g.s.players.find((p) => p.nation === 'france')!;
    g.s.turn = 200;
    for (const u of g.unitsOf(fr.id)) if (u.type === 'settler') g.removeUnit(u);
    return { g, fr, paris: g.capitalOf(fr.id)! };
  };

  it('builds what pays back fastest, and a wonder rather than nothing once everything is built', () => {
    const { g, fr, paris } = settled();
    for (const t of ['pottery', 'bronzeWorking', 'masonry', 'currency', 'writing']) g.grantTech(fr.id, t);
    paris.build = null;
    for (let i = 0; i < 3; i++) g.createUnit('spearman', fr.id, paris.tile);
    // read through a function: TypeScript would take the build to be null still
    const build = () => g.city(paris.id)!.build;
    runAI(g, fr.id);
    expect(build()?.kind).toBe('building');
    // with every building in place, the city takes on a wonder, not Wealth
    paris.buildings.push(...BUILDING_LIST.filter((b) => !b.wonder && !b.project).map((b) => b.id));
    paris.build = null;
    runAI(g, fr.id);
    const item = build();
    expect(item?.kind === 'building' && BUILDINGS[item.id].wonder).toBe(true);
  });

  it('retires obsolete units at peace once the army is at strength', () => {
    const { g, fr, paris } = settled();
    g.grantTech(fr.id, 'bronzeWorking');
    expect(canBuild(g, paris, { kind: 'unit', id: 'spearman' })).toBe(true);
    // a crowd of levies, which the spearman has replaced
    const field = g.map.tiles.findIndex((t, i) => t.owner === fr.id && !g.cityAt(i) && !TERRAIN[t.t].water && t.t !== 'mountains');
    for (let i = 0; i < 30; i++) g.createUnit('levy', fr.id, field);
    const before = g.unitsOf(fr.id).filter((u) => u.type === 'levy').length;
    runAI(g, fr.id);
    const after = g.unitsOf(fr.id).filter((u) => u.type === 'levy').length;
    expect(after).toBeLessThan(before - 10);
    // but every city keeps its garrison
    for (const c of g.citiesOf(fr.id)) expect(g.unitsAt(c.tile).some((u) => u.owner === fr.id)).toBe(true);
  });
});

describe('AI warfare', () => {
  const atWar = () => {
    const g = createGame({ seed: 3, humanNation: 'england' });
    const fr = g.s.players.find((p) => p.nation === 'france')!;
    // late enough that France has stopped settling, so its cities turn to war
    g.s.turn = 170;
    for (const u of g.unitsOf(fr.id)) if (u.type === 'settler') g.removeUnit(u);
    g.declareWar(fr.id, g.humanId);
    return { g, fr, london: g.capitalOf(g.humanId)! };
  };

  it('brings siege engines against a walled city', () => {
    const { g, fr, london } = atWar();
    london.buildings.push('walls');
    g.grantTech(fr.id, 'mathematics');
    fr.aiTarget = london.id;
    // every time, not by the luck of a roll
    const paris = g.capitalOf(fr.id)!;
    for (let i = 0; i < 10; i++) {
      paris.build = null;
      runAI(g, fr.id);
      expect(g.city(paris.id)!.build).toEqual({ kind: 'unit', id: 'catapult' });
    }
  });

  it('storms a weakened garrison even when the odds of one blow are poor', () => {
    const { g, fr, london } = atWar();
    london.buildings.push('walls');
    // one battered defender behind the walls, three swordsmen at the gates
    for (const u of g.unitsOf(g.humanId)) g.removeUnit(u);
    const guard = g.createUnit('pikeman', g.humanId, london.tile);
    guard.fortified = true;
    guard.hp = 28;
    const gates = g.map.tiles.map((_, i) => i).filter((i) => distance(g.map, i, london.tile) === 1 && !TERRAIN[g.map.tiles[i].t].water && !g.unitsAt(i).length);
    const army = gates.slice(0, 3).map((t) => g.createUnit('swordsman', fr.id, t));
    expect(army).toHaveLength(3);
    // the old rule wanted better odds than this: more than three-quarters of the harm it takes
    const pr = previewCombat(g, army[0], guard, false);
    expect(pr.toDefender).toBeLessThan(pr.toAttacker * 0.75);
    expect(pr.toDefender).toBeGreaterThanOrEqual(guard.hp * 0.5);
    fr.aiTarget = london.id;
    runAI(g, fr.id);
    expect(g.unit(guard.id)?.hp ?? 0).toBeLessThan(28);
  });
});

describe('AI research', () => {
  it('values a tech by what it gives this realm', () => {
    const g = createGame({ seed: 3, humanNation: 'england' });
    const fr = g.s.players.find((p) => p.nation === 'france')!;
    // the Horseman is worth having with horses in the realm, and nothing without
    expect(techValue(g, fr.id, 'horsebackRiding')).toBeGreaterThan(0.5);
    for (const t of g.map.tiles) if (t.owner === fr.id && t.res === 'horses') t.res = null;
    forgetResourceTiles(g.map);
    const without = techValue(g, fr.id, 'horsebackRiding');
    expect(without).toBeLessThan(1);
    // military techs weigh more at war
    const peace = techValue(g, fr.id, 'bronzeWorking');
    g.declareWar(fr.id, g.humanId);
    expect(techValue(g, fr.id, 'bronzeWorking')).toBeGreaterThan(peace);
    // the Granary pays in every city: a realm of more cities values Pottery more
    const one = techValue(g, fr.id, 'pottery');
    const site = g.map.tiles.findIndex((t, i) => t.owner === -1 && !TERRAIN[t.t].water && distance(g.map, i, g.capitalOf(fr.id)!.tile) === 5);
    g.createCity(fr.id, site, 3);
    expect(techValue(g, fr.id, 'pottery')).toBeGreaterThan(one);
  });
});
