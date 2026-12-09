import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/setup';
import { Game } from '../src/core/game';
import { enterKind, findPath, moveCost, stepCost } from '../src/core/rules/movement';
import { UNITS } from '../src/core/data/units';
import { computeCityYields, availableBuilds, chooseWorkedTiles, focusWeights, tileYield } from '../src/core/rules/cities';
import { neighbors, distance } from '../src/core/hex';
import { lonLatToTile, nearestLandTile } from '../src/core/map/mapgen';
import { TERRAIN } from '../src/core/data/terrain';

const newGame = () => createGame({ seed: 7, humanNation: 'france' });
const pid = (g: Game, nation: string) => g.s.players.find((p) => p.nation === nation)!.id;

describe('setup', () => {
  it('creates majors with capitals at their historical seats, plus minors', () => {
    const g = newGame();
    const majors = g.s.players.filter((p) => !p.isMinor);
    expect(majors).toHaveLength(8);
    for (const p of majors) {
      const cap = g.capitalOf(p.id)!;
      expect(cap).toBeTruthy();
      expect(g.unitsOf(p.id).length).toBeGreaterThanOrEqual(4);
    }
    expect(g.capitalOf(pid(g, 'france'))!.name).toBe('Paris');
    expect(g.capitalOf(pid(g, 'england'))!.name).toBe('London');
    expect(g.s.players.filter((p) => p.isMinor && p.alive).length).toBeGreaterThan(20);
    expect(g.humanId).toBe(pid(g, 'france'));
    expect(g.player(g.humanId).explored!.some((x) => x === 1)).toBe(true);
  });
});

describe('independent states', () => {
  it('all spawn, even where history put two cities closer than the grid allows', () => {
    for (const seed of [1, 2, 7]) {
      const g = createGame({ seed, humanNation: 'france' });
      const minors = g.s.players.filter((p) => p.isMinor);
      expect(minors.filter((p) => !p.alive).map((p) => p.name)).toEqual([]);
      const genoa = g.capitalOf(pid(g, 'genoa'))!;
      const milan = g.capitalOf(pid(g, 'milan'))!;
      expect(distance(g.map, genoa.tile, milan.tile)).toBeGreaterThanOrEqual(3);
      expect(g.map.tiles[genoa.tile].owner).toBe(genoa.owner);
      expect(g.map.tiles[genoa.tile].t).not.toBe('mountains');
    }
  });
});

describe('movement', () => {
  it('paths over land, and over sea only with Sailing', () => {
    const g = newGame();
    const fr = pid(g, 'france');
    const en = pid(g, 'england');
    const levy = g.unitsOf(fr).find((u) => u.type === 'levy')!;
    const lyon = nearestLandTile(g.map, 4.84, 45.76);
    expect(findPath(g, levy, lyon)).not.toBeNull();
    const london = g.capitalOf(en)!.tile;
    const nearLondon = neighbors(g.map, london).find((t) => !TERRAIN[g.map.tiles[t].t].water && g.unitsAt(t).length === 0)!;
    expect(findPath(g, levy, nearLondon)).toBeNull();
    g.player(fr).techs.push('sailing');
    expect(findPath(g, levy, nearLondon)).not.toBeNull();
  });

  it("prices each step in the pathfinder exactly as moveCost() does", () => {
    for (const era of ['medieval', 'classical'] as const) {
      const g = createGame({ seed: 11, humanNation: null, era });
      const units = [g.s.units.find((u) => u.type === 'scout')!, g.s.units.find((u) => u.type !== 'scout' && u.type !== 'settler')!];
      for (const u of units) {
        const fast = stepCost(g, u);
        const wrong: string[] = [];
        for (let t = 0; t < g.map.tiles.length; t++)
          for (const n of neighbors(g.map, t)) if (fast(t, n) !== moveCost(g, u, t, n)) wrong.push(`${u.type} ${t}→${n}`);
        expect(wrong, era).toEqual([]);
      }
    }
  });

  it('finds the quickest path: the same arrival as an exhaustive search', () => {
    const g = createGame({ seed: 11, humanNation: null });
    for (const p of g.majors()) p.techs.push('sailing');
    const M = 99;
    const arrive = (u: (typeof g.s.units)[number], path: { tile: number }[]) => {
      const cost = stepCost(g, u);
      const max = UNITS[u.type].moves;
      let turn = u.moves > 0 ? 0 : 1;
      let left = u.moves > 0 ? u.moves : max;
      let from = u.tile;
      for (const { tile } of path) {
        if (left <= 0) (turn++, (left = max));
        const c = cost(from, tile);
        left = c >= M ? 0 : Math.max(0, left - c);
        from = tile;
      }
      return turn * 100 - left;
    };
    // Dijkstra over every (tile, turn, moves left) state the pathfinder could reach
    const exhaustive = (u: (typeof g.s.units)[number], target: number) => {
      const cost = stepCost(g, u);
      const max = UNITS[u.type].moves;
      const best = new Map<number, number>([[u.tile, u.moves > 0 ? -u.moves : 100 - max]]);
      const open = [u.tile];
      while (open.length) {
        let i = 0;
        for (let j = 1; j < open.length; j++) if (best.get(open[j])! < best.get(open[i])!) i = j;
        const t = open.splice(i, 1)[0];
        const key = best.get(t)!;
        if (t === target) return key;
        for (const n of neighbors(g.map, t)) {
          const kind = enterKind(g, u, n);
          if (kind === null || (kind !== 'move' && n !== target)) continue;
          let turn = Math.ceil(key / 100) + 0;
          let left = turn * 100 - key;
          if (left <= 0) (turn++, (left = max));
          const c = cost(t, n);
          left = c >= M ? 0 : Math.max(0, left - c);
          const k = turn * 100 - left;
          if ((best.get(n) ?? Infinity) <= k) continue;
          if (!best.has(n)) open.push(n);
          best.set(n, k);
        }
      }
      return null;
    };
    const units = g.s.units.filter((u) => !g.player(u.owner).isMinor);
    let checked = 0;
    for (const u of units) {
      // one unit in three has moved already this turn
      if (u.id % 3 === 0) u.moves = u.id % 2;
      for (let target = u.tile % 7; target < g.map.tiles.length; target += 7) {
        if (distance(g.map, u.tile, target) > 10) continue;
        const path = findPath(g, u, target, { maxNodes: 1e9 });
        const want = exhaustive(u, target);
        expect(path === null, `${u.type} → ${target}`).toBe(want === null);
        if (path && want !== null) expect(arrive(u, path), `${u.type} → ${target}`).toBe(want);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('moves units and spends movement', () => {
    const g = newGame();
    const fr = pid(g, 'france');
    const scout = g.unitsOf(fr).find((u) => u.type === 'scout')!;
    const target = nearestLandTile(g.map, 1.91, 47.9); // Orléans
    g.moveUnit(scout, target);
    expect(scout.moves).toBe(0);
    expect(distance(g.map, scout.tile, g.capitalOf(fr)!.tile)).toBeGreaterThan(0);
  });
});

describe('cities', () => {
  it('founds a city named after a nearby real town', () => {
    const g = newGame();
    const fr = pid(g, 'france');
    const settler = g.unitsOf(fr).find((u) => u.type === 'settler')!;
    const site = nearestLandTile(g.map, 1.1, 49.44); // Rouen
    g.s.units.find((u) => u.id === settler.id)!.tile; // keep reference
    // teleport for the test
    g.removeUnit(settler);
    const s2 = g.createUnit('settler', fr, site);
    expect(g.canFoundCity(s2)).toBeNull();
    const city = g.foundCity(s2)!;
    expect(city.name).toBe('Rouen');
    expect(g.map.tiles[city.tile].owner).toBe(fr);
    const y = computeCityYields(g, city);
    expect(y.food).toBeGreaterThan(0);
    expect(availableBuilds(g, city).some((b) => b.kind === 'unit' && b.id === 'settler')).toBe(true);
  });

  it('grows, produces and researches over turns', () => {
    const g = newGame();
    const fr = pid(g, 'france');
    const paris = g.capitalOf(fr)!;
    g.setBuild(paris, { kind: 'building', id: 'walls' });
    g.setResearch(fr, 'pottery');
    for (let t = 0; t < 25; t++) g.endTurn();
    expect(paris.pop).toBeGreaterThan(2);
    expect(paris.buildings).toContain('walls');
    expect(g.hasTech(fr, 'pottery')).toBe(true);
    expect(g.s.turn).toBe(26);
  });

  it('refuses settling next to another city or in foreign land', () => {
    const g = newGame();
    const fr = pid(g, 'france');
    const s = g.unitsOf(fr).find((u) => u.type === 'settler')!;
    expect(g.canFoundCity(s)).toMatch(/Too close/);
  });
});

describe('tile working', () => {
  it('a city focus shifts what the city produces', () => {
    const g = newGame();
    const paris = g.capitalOf(pid(g, 'france'))!;
    paris.pop = 5;
    paris.borderRadius = 2;
    g.claimTiles(paris);
    const by = (f: 'balanced' | 'food' | 'production' | 'gold') => {
      g.setFocus(paris, f);
      return computeCityYields(g, paris);
    };
    const balanced = by('balanced');
    expect(paris.focus).toBeUndefined();
    expect(by('food').food).toBeGreaterThanOrEqual(balanced.food);
    expect(by('production').prod).toBeGreaterThanOrEqual(balanced.prod);
    expect(by('gold').gold).toBeGreaterThanOrEqual(balanced.gold);
    const f = by('food');
    const p = by('production');
    expect(f.food).toBeGreaterThan(p.food);
    expect(p.prod).toBeGreaterThan(f.prod);
    expect(balanced.tiles.length).toBeGreaterThanOrEqual(balanced.worked.length);
  });

  it('trades tiles for food instead of starving when it can', () => {
    const y = (food: number, prod: number, gold: number) => ({ food, prod, gold });
    const candidates = [
      { t: 1, y: y(0, 1, 4) }, // silver mountain
      { t: 2, y: y(0, 3, 0) }, // iron mountain
      { t: 3, y: y(1, 2, 0) },
      { t: 4, y: y(2, 0, 1) },
      { t: 5, y: y(3, 0, 0) },
    ];
    const weights = focusWeights('production', 3);
    // unconstrained: the three most productive tiles, with 1 food between them
    const greedy = chooseWorkedTiles(candidates, 3, weights, 0, -Infinity);
    expect(greedy.map((c) => c.t).sort()).toEqual([1, 2, 3]);
    // needing 4 food from tiles: give up the weakest producers for food
    const fed = chooseWorkedTiles(candidates, 3, weights, 0, 4);
    expect(fed.reduce((s, c) => s + c.y.food, 0)).toBeGreaterThanOrEqual(4);
    expect(fed.map((c) => c.t)).toContain(2);
    // impossible to feed: keep the best it can do rather than loop
    const starving = chooseWorkedTiles(candidates, 3, weights, 0, 99);
    expect(starving.reduce((s, c) => s + c.y.food, 0)).toBe(6);
  });

  it('harbors add food to worked water tiles', () => {
    const g = newGame();
    const city = g.s.cities.find((c) => neighbors(g.map, c.tile).some((n) => g.map.tiles[n].t === 'coast'))!;
    const sea = neighbors(g.map, city.tile).find((n) => g.map.tiles[n].t === 'coast')!;
    const before = tileYield(g, sea, city).food;
    city.buildings.push('harbor');
    expect(tileYield(g, sea, city).food).toBe(before + 1);
  });
});

describe('war', () => {
  function frontline() {
    const g = newGame();
    const fr = pid(g, 'france');
    const bu = pid(g, 'burgundy');
    const dijon = g.capitalOf(bu)!;
    const adj = neighbors(g.map, dijon.tile).find((t) => !TERRAIN[g.map.tiles[t].t].water && g.unitsAt(t).length === 0)!;
    return { g, fr, bu, dijon, adj };
  }

  it('requires war to attack, and enforces peace treaties', () => {
    const { g, fr, bu, dijon, adj } = frontline();
    const knight = g.createUnit('knight', fr, adj);
    expect(g.canAttack(knight, dijon.tile)).toBe(false);
    expect(g.declareWar(fr, bu)).toBe(true);
    expect(g.canAttack(knight, dijon.tile)).toBe(true);
    g.makePeace(fr, bu);
    expect(g.canDeclareWar(fr, bu)).toBe(false);
    g.s.turn += 10;
    expect(g.canDeclareWar(fr, bu)).toBe(true);
  });

  it('resolves combat and captures an emptied city', () => {
    const { g, fr, bu, dijon, adj } = frontline();
    g.declareWar(fr, bu);
    for (const u of [...g.unitsAt(dijon.tile)]) g.removeUnit(u);
    const def = g.createUnit('levy', bu, dijon.tile);
    def.hp = 10;
    const att = g.createUnit('cuirassier', fr, adj);
    const res = g.attack(att, dijon.tile)!;
    expect(res.defenderDied).toBe(true);
    expect(dijon.owner).toBe(fr);
    expect(att.tile).toBe(dijon.tile);
    expect(g.player(bu).alive).toBe(false); // Burgundy only had one city
  });

  it('ranged units hit without retaliation', () => {
    const { g, fr, bu, dijon, adj } = frontline();
    g.declareWar(fr, bu);
    const archer = g.createUnit('archer', fr, adj);
    const before = g.unitsAt(dijon.tile).map((u) => u.hp).reduce((a, b) => a + b, 0);
    const res = g.attack(archer, dijon.tile)!;
    expect(res.ranged).toBe(true);
    expect(archer.hp).toBe(100);
    const after = g.unitsAt(dijon.tile).map((u) => u.hp).reduce((a, b) => a + b, 0);
    expect(after).toBeLessThan(before);
  });
});

describe('persistence', () => {
  it('round-trips through JSON', () => {
    const g = newGame();
    for (let t = 0; t < 3; t++) g.endTurn();
    const json = g.serialize();
    const g2 = Game.deserialize(json);
    expect(g2.serialize()).toBe(json);
    expect(g2.capitalOf(pid(g2, 'france'))!.name).toBe('Paris');
    expect(g2.unitsAt(g2.capitalOf(pid(g2, 'france'))!.tile).length).toBeGreaterThan(0);
  });

  it('maps Paris to the right tile', () => {
    const g = newGame();
    expect(distance(g.map, g.capitalOf(pid(g, 'france'))!.tile, lonLatToTile(g.map, 2.35, 48.86))).toBeLessThanOrEqual(1);
  });
});
