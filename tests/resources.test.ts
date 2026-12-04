import { describe, expect, it } from 'vitest';
import { majorsOf } from '../src/core/data/nations';
import { RESOURCES, TERRAIN } from '../src/core/data/terrain';
import { UNIT_LIST } from '../src/core/data/units';
import { distance } from '../src/core/hex';
import { canBuild, computeCityYields } from '../src/core/rules/cities';
import { forgetResourceTiles, hasResource, LUXURY_CULTURE, LUXURY_GOLD_PCT, luxuryKinds, missingResource, realmResources, STRATEGIC_REACH } from '../src/core/rules/resources';
import { createGame } from '../src/core/setup';
import { giveResource } from './helpers';

/** Take a resource out of a realm's borders, everywhere. */
function strip(g: ReturnType<typeof createGame>, pid: number, res: string) {
  g.map.tiles.forEach((t) => {
    if (t.owner === pid && t.res === res) t.res = null;
  });
  forgetResourceTiles(g.map);
}

describe('strategic resources', () => {
  it('sorts every resource into bonus, strategic and luxury', () => {
    const kinds = Object.values(RESOURCES).map((r) => r.kind);
    expect(new Set(kinds)).toEqual(new Set(['bonus', 'strategic', 'luxury']));
    expect(RESOURCES.iron.kind).toBe('strategic');
    expect(RESOURCES.horses.kind).toBe('strategic');
    // only strategic resources are ever needed
    for (const u of UNIT_LIST) if (u.needs) expect(RESOURCES[u.needs].kind, u.id).toBe('strategic');
  });

  it('puts iron and horses within reach of every great power', () => {
    for (const era of ['medieval', 'classical'] as const)
      for (const seed of [1, 2, 3, 42]) {
        const g = createGame({ seed, humanNation: null, era });
        for (const n of majorsOf(era)) {
          const p = g.s.players.find((x) => x.nation === n.id)!;
          const cap = g.capitalOf(p.id)!;
          for (const res of ['iron', 'horses'] as const) {
            const near = g.map.tiles.some((t, i) => t.res === res && distance(g.map, i, cap.tile) <= STRATEGIC_REACH && (t.owner === -1 || t.owner === p.id));
            expect(near, `${era} ${seed} ${n.id} ${res}`).toBe(true);
          }
        }
      }
  });

  it('trains mounted units only with horses, and iron arms only with iron', () => {
    const g = createGame({ seed: 3, humanNation: 'france' });
    const me = g.humanId;
    const cap = g.capitalOf(me)!;
    for (const t of ['horsebackRiding', 'ironWorking']) g.grantTech(me, t);
    strip(g, me, 'horses');
    strip(g, me, 'iron');
    expect(canBuild(g, cap, { kind: 'unit', id: 'horseman' })).toBe(false);
    expect(canBuild(g, cap, { kind: 'unit', id: 'swordsman' })).toBe(false);
    expect(missingResource(g, me, UNIT_LIST.find((u) => u.id === 'horseman')!)).toBe('horses');
    giveResource(g, me, 'horses');
    expect(canBuild(g, cap, { kind: 'unit', id: 'horseman' })).toBe(true);
    expect(canBuild(g, cap, { kind: 'unit', id: 'swordsman' })).toBe(false);
    const ironTile = giveResource(g, me, 'iron');
    expect(canBuild(g, cap, { kind: 'unit', id: 'swordsman' })).toBe(true);
    expect(realmResources(g, me).get('iron')).toBe(1);
    // the land changes hands: the source goes with it
    g.map.tiles[ironTile].owner = -1;
    expect(hasResource(g, me, 'iron')).toBe(false);
    expect(canBuild(g, cap, { kind: 'unit', id: 'swordsman' })).toBe(false);
  });

  it('keeps the older unit on offer when its replacement needs what the realm lacks', () => {
    const g = createGame({ seed: 3, humanNation: 'france' });
    const me = g.humanId;
    const cap = g.capitalOf(me)!;
    for (const t of ['mathematics', 'engineering', 'metallurgy']) g.player(me).techs.push(t);
    strip(g, me, 'iron');
    expect(canBuild(g, cap, { kind: 'unit', id: 'cannon' })).toBe(false);
    expect(canBuild(g, cap, { kind: 'unit', id: 'trebuchet' })).toBe(true);
    giveResource(g, me, 'iron');
    expect(canBuild(g, cap, { kind: 'unit', id: 'cannon' })).toBe(true);
    expect(canBuild(g, cap, { kind: 'unit', id: 'trebuchet' })).toBe(false);
  });

  it('lets independent states arm themselves without', () => {
    const g = createGame({ seed: 3, humanNation: 'france' });
    const minor = g.s.players.find((p) => p.isMinor && p.alive)!;
    const city = g.capitalOf(minor.id)!;
    minor.techs.push('ironWorking');
    strip(g, minor.id, 'iron');
    expect(canBuild(g, city, { kind: 'unit', id: 'swordsman' })).toBe(true);
  });
});

describe('luxuries', () => {
  it('enrich every city by how many kinds the realm holds, not how many tiles', () => {
    // England: no culture trait to round the numbers
    const g = createGame({ seed: 3, humanNation: 'england' });
    const me = g.humanId;
    const luxuries = ['wine', 'furs', 'silver', 'salt', 'olives'];
    for (const r of luxuries) strip(g, me, r);
    expect(luxuryKinds(g, me)).toEqual([]);
    const cap = g.capitalOf(me)!;
    const before = computeCityYields(g, cap);
    // on land of ours beyond the capital's reach, so only the realm-wide bonus shows
    const spare = g.map.tiles.map((_, i) => i).filter((i) => !TERRAIN[g.map.tiles[i].t].water && g.map.tiles[i].owner === -1 && distance(g.map, i, cap.tile) === 4);
    const put = (i: number, r: 'wine' | 'silver' | 'furs' | 'salt' | 'olives') => {
      g.map.tiles[spare[i]].owner = me;
      g.map.tiles[spare[i]].res = r;
      forgetResourceTiles(g.map);
    };
    put(0, 'wine');
    put(1, 'wine');
    expect(luxuryKinds(g, me)).toEqual(['wine']);
    const one = computeCityYields(g, cap);
    put(2, 'silver');
    const two = computeCityYields(g, cap);
    expect(one.culture).toBe(before.culture + LUXURY_CULTURE);
    expect(two.culture).toBe(before.culture + 2 * LUXURY_CULTURE);
    expect(two.gold).toBeGreaterThanOrEqual(one.gold);
    put(3, 'furs');
    put(4, 'salt');
    put(5, 'olives');
    const five = computeCityYields(g, cap);
    expect(five.culture).toBe(before.culture + 5 * LUXURY_CULTURE);
    // England's +15% gold, and +5% for each kind
    expect(five.gold / before.gold).toBeCloseTo((1.15 + 5 * LUXURY_GOLD_PCT) / 1.15, 0);
    expect(five.gold).toBeGreaterThan(before.gold);
    expect(realmResources(g, me).get('wine')).toBe(2);
  });

  it('give culture to the capital only', () => {
    const g = createGame({ seed: 3, humanNation: 'england' });
    const me = g.humanId;
    const cap = g.capitalOf(me)!;
    const site = g.map.tiles.findIndex((t, i) => t.owner === -1 && !TERRAIN[t.t].water && distance(g.map, i, cap.tile) >= 4 && distance(g.map, i, cap.tile) <= 6);
    const town = g.createCity(me, site, 2);
    for (const r of ['wine', 'furs', 'silver', 'salt', 'olives']) strip(g, me, r);
    const plain = computeCityYields(g, town);
    giveResource(g, me, 'furs');
    giveResource(g, me, 'salt');
    expect(computeCityYields(g, town).culture).toBe(plain.culture);
  });
});
