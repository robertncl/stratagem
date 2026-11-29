import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/setup';
import { Game } from '../src/core/game';
import { runAI } from '../src/core/ai/ai';
import { BUILDINGS } from '../src/core/data/buildings';
import { DISASTER_GRACE_TURNS, VOLCANOES } from '../src/core/data/disasters';
import { TERRAIN } from '../src/core/data/terrain';
import { distance, tilesInRadius } from '../src/core/hex';
import { tileYield } from '../src/core/rules/cities';
import { decayHazards, disasterChance, erupt, isSeismic, rollDisasters, storm, strikeCity, volcanoTile } from '../src/core/rules/disasters';
import type { City, Difficulty } from '../src/core/types';

const game = (difficulty: Difficulty = 'normal') => createGame({ seed: 7, humanNation: 'france', difficulty });
const cityNamed = (g: Game, name: string) => g.s.cities.find((c) => c.name === name)!;
const riverCity = (g: Game) => g.s.cities.find((c) => disasterChance(g, 'flood', c) > 0)!;
const seismicCity = (g: Game) => g.s.cities.find((c) => isSeismic(g, c.tile))!;

describe('natural disasters', () => {
  it('come more often on harder difficulties, and less often behind the right buildings', () => {
    const chances = (['easy', 'normal', 'hard'] as const).map((d) => {
      const g = game(d);
      const c = cityNamed(g, 'Paris');
      c.pop = 8;
      return disasterChance(g, 'plague', c);
    });
    expect(chances[0]).toBeLessThan(chances[1]);
    expect(chances[1]).toBeLessThan(chances[2]);

    const g = game();
    const paris = cityNamed(g, 'Paris');
    paris.pop = 8;
    const bare = disasterChance(g, 'plague', paris);
    paris.buildings.push('aqueduct');
    expect(disasterChance(g, 'plague', paris)).toBeCloseTo(bare / 2);
    paris.pop = 12;
    expect(disasterChance(g, 'plague', paris)).toBeGreaterThan(bare / 2); // bigger cities sicken more
    paris.pop = 2;
    expect(disasterChance(g, 'famine', paris)).toBe(0);
  });

  it('strike only where they can: floods by rivers, earthquakes in the south, eruptions at the volcanoes', () => {
    const g = game();
    expect(isSeismic(g, cityNamed(g, 'Paris').tile)).toBe(false);
    expect(isSeismic(g, cityNamed(g, 'London').tile)).toBe(false);
    expect(isSeismic(g, cityNamed(g, 'Venice').tile)).toBe(true);
    expect(isSeismic(g, cityNamed(g, 'Lisbon').tile)).toBe(true);
    for (const c of g.s.cities) {
      if (disasterChance(g, 'flood', c) > 0) expect([c.tile, ...tilesInRadius(g.map, c.tile, 1)].some((t) => g.map.tiles[t].river)).toBe(true);
      if (!isSeismic(g, c.tile)) expect(disasterChance(g, 'earthquake', c)).toBe(0);
    }
    for (const v of VOLCANOES) expect(volcanoTile(g, v)).toBeGreaterThanOrEqual(0);
  });

  it('wait out the first turns, then strike every realm', () => {
    const g = createGame({ seed: 3, humanNation: null, difficulty: 'hard' });
    g.ai = runAI;
    for (let i = 1; i < DISASTER_GRACE_TURNS; i++) g.endTurn();
    expect(g.disasters).toEqual([]);
    for (let i = 0; i < 80; i++) g.endTurn();
    expect(g.disasters.length).toBeGreaterThan(10);
    expect(new Set(g.disasters.map((d) => d.id)).size).toBeGreaterThanOrEqual(4);
    for (const c of g.s.cities) expect(c.pop).toBeGreaterThanOrEqual(1);
  });

  it('happen several times more often on Hard than on Easy', () => {
    const count = (difficulty: Difficulty) => {
      const g = createGame({ seed: 11, humanNation: 'france', difficulty });
      g.s.turn = DISASTER_GRACE_TURNS;
      for (let i = 0; i < 400; i++) rollDisasters(g);
      return g.disasters.length;
    };
    expect(count('hard')).toBeGreaterThan(count('easy') * 2);
  });

  it('strike harder on harder difficulties', () => {
    const plague = (d: Difficulty) => {
      const g = game(d);
      const c = cityNamed(g, 'Paris');
      c.pop = 10;
      strikeCity(g, 'plague', c);
      return 10 - c.pop;
    };
    expect(plague('easy')).toBeLessThan(plague('normal'));
    expect(plague('normal')).toBeLessThan(plague('hard'));

    const flood = (d: Difficulty) => {
      const g = game(d);
      strikeCity(g, 'flood', riverCity(g));
      return Math.max(...g.map.tiles.map((t) => t.hazard?.turns ?? 0));
    };
    expect(flood('easy')).toBeLessThan(flood('hard'));
  });

  it('famine empties the stores, and plague weakens but never kills', () => {
    const g = game();
    const paris = cityNamed(g, 'Paris');
    paris.pop = 5;
    paris.food = 30;
    strikeCity(g, 'famine', paris);
    expect(paris.pop).toBe(4);
    expect(paris.food).toBe(0);
    const u = g.createUnit('levy', paris.owner, paris.tile);
    u.hp = 5;
    paris.pop = 1;
    strikeCity(g, 'plague', paris);
    expect(paris.pop).toBe(1);
    expect(g.unit(u.id)).toBeTruthy();
    expect(u.hp).toBeGreaterThanOrEqual(1);
  });

  it('floods drown river land for a while, then drain', () => {
    const g = game();
    const c = riverCity(g);
    strikeCity(g, 'flood', c);
    const flooded = g.map.tiles.map((t, i) => (t.hazard?.kind === 'flood' ? i : -1)).filter((i) => i >= 0);
    expect(flooded.length).toBeGreaterThan(0);
    for (const t of flooded) {
      expect(g.map.tiles[t].river).toBe(true);
      expect(distance(g.map, t, c.tile)).toBeLessThanOrEqual(2);
      expect(tileYield(g, t).food).toBe(0);
    }
    for (let i = 0; i < 4; i++) decayHazards(g);
    expect(g.map.tiles.some((t) => t.hazard)).toBe(false);
  });

  it('earthquakes bring down walls and buildings, never wonders', () => {
    const g = game('hard');
    const c = seismicCity(g);
    const wonder = Object.values(BUILDINGS).find((b) => b.wonder)!.id;
    c.buildings = ['walls', 'granary', 'library', 'market', wonder];
    strikeCity(g, 'earthquake', c);
    expect(c.buildings).not.toContain('walls');
    expect(c.buildings).toContain(wonder);
    expect(c.buildings.length).toBeLessThanOrEqual(3);
  });

  it('eruptions bury units near the volcano and leave ash', () => {
    const g = game();
    const v = VOLCANOES[0];
    const center = volcanoTile(g, v);
    const near = tilesInRadius(g.map, center, 1).find((t) => !TERRAIN[g.map.tiles[t].t].water && !g.cityAt(t) && !g.unitsAt(t).length)!;
    const u = g.createUnit('knight', g.humanId, near);
    erupt(g, v);
    expect(g.unit(u.id)).toBeUndefined();
    expect(g.map.tiles[near].hazard?.kind).toBe('ash');
    expect(tileYield(g, near)).toEqual({ food: 0, prod: 0, gold: 0 });
    expect(g.disasters.at(-1)!.players).toContain(g.humanId);
  });

  it('storms batter units at sea, and sink weak ones', () => {
    const g = game();
    const sea = g.map.tiles.findIndex((t) => t.t === 'coast');
    const strong = g.createUnit('levy', g.humanId, sea);
    storm(g, strong);
    expect(g.unit(strong.id)).toBeTruthy();
    expect(strong.hp).toBeLessThan(100);
    const weak = g.createUnit('levy', g.humanId, sea);
    weak.hp = 5;
    storm(g, weak);
    expect(g.unit(weak.id)).toBeUndefined();
  });

  it('keep saves working: hazards survive a save and load', () => {
    const g = game();
    strikeCity(g, 'flood', riverCity(g));
    const loaded = Game.deserialize(g.serialize());
    expect(loaded.map.tiles.filter((t) => t.hazard).length).toBe(g.map.tiles.filter((t) => t.hazard).length);
  });
});

// keep the helper types honest
export type { City };
