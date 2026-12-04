import { describe, expect, it } from 'vitest';
import { runAI } from '../src/core/ai/ai';
import { CLASSICAL_MINORS, CLASSICAL_NATIONS } from '../src/core/data/nations';
import { RELIGIONS } from '../src/core/data/religions';
import { formatYear, START_ERAS } from '../src/core/era';
import { Game } from '../src/core/game';
import { lonLatToTile } from '../src/core/map/mapgen';
import { canBuild } from '../src/core/rules/cities';
import { holyCityOf } from '../src/core/rules/religion';
import { createGame } from '../src/core/setup';
import { giveResource } from './helpers';

const classical = (seed = 3) => createGame({ seed, humanNation: 'rome', era: 'classical' });
const nationOf = (g: Game, id: string) => g.s.players.find((p) => p.nation === id)!;

describe('classical start', () => {
  it('starts in 500 BC with the powers and peoples of antiquity', () => {
    const g = classical();
    expect(g.startEra).toBe('classical');
    expect(formatYear(g.year())).toBe('500 BC');
    expect(g.majors().map((p) => p.nation)).toEqual(CLASSICAL_NATIONS.map((n) => n.id));
    expect(g.s.players.filter((p) => p.isMinor)).toHaveLength(CLASSICAL_MINORS.length);
    expect(g.player(g.humanId).ruler).toBe('Julius Caesar');
    expect(g.capitalOf(g.humanId)!.name).toBe('Roma');
    // Carthage's colonists: an extra Settler
    expect(g.unitsOf(nationOf(g, 'carthage').id).filter((u) => u.type === 'settler')).toHaveLength(2);
  });

  it('keeps a calendar that slows down and ends in 2050, like a medieval game', () => {
    const g = classical();
    expect(g.s.maxTurns).toBe(START_ERAS.classical.maxTurns);
    expect(g.year(2)).toBe(-480);
    expect(formatYear(g.year(26))).toBe('1 AD');
    expect(g.year(g.s.maxTurns + 1)).toBe(2050);
    let last = g.year(1);
    for (let t = 2; t <= g.s.maxTurns + 1; t++) {
      expect(g.year(t)).toBeGreaterThan(last);
      last = g.year(t);
    }
    // medieval games are unchanged
    const m = createGame({ seed: 3, humanNation: 'france' });
    expect(m.year()).toBe(1400);
    expect(m.year(m.s.maxTurns + 1)).toBe(2050);
  });

  it('follows the old faiths, with holy cities among the independent peoples', () => {
    const g = classical();
    for (const id of ['hellenic', 'punic', 'druidic', 'germanic'] as const) {
      const holy = holyCityOf(g, id)!;
      expect(holy.religion).toBe(id);
      expect(g.player(holy.owner).nation).toBe(RELIGIONS[id].holyCityOf);
    }
    expect(g.s.religions?.catholic).toBeUndefined();
    expect(g.s.religions?.islam).toBeUndefined();
    expect(nationOf(g, 'rome').religion).toBe('hellenic');
    expect(nationOf(g, 'carthage').religion).toBe('punic');
    expect(nationOf(g, 'iceni').religion).toBe('druidic');
    expect(nationOf(g, 'marcomanni').religion).toBe('germanic');
  });

  it('has techs, units and buildings that a medieval game does not', () => {
    const g = classical();
    const me = g.humanId;
    expect(g.availableTechs(me)).toContain('mysticism');
    expect(g.prereqsOf('theology')).toContain('monotheism');
    g.grantTech(me, 'mysticism');
    const cap = g.capitalOf(me)!;
    expect(canBuild(g, cap, { kind: 'building', id: 'shrine' })).toBe(true);
    expect(canBuild(g, cap, { kind: 'building', id: 'stonehenge' })).toBe(true);
    for (const t of ['ironWorking', 'discipline']) g.grantTech(me, t);
    giveResource(g, me, 'iron');
    expect(canBuild(g, cap, { kind: 'unit', id: 'legion' })).toBe(true);
    expect(canBuild(g, cap, { kind: 'unit', id: 'swordsman' })).toBe(false); // the Legion replaces it

    const m = createGame({ seed: 3, humanNation: 'france' });
    const p = m.player(m.humanId);
    expect(m.availableTechs(m.humanId)).not.toContain('mysticism');
    expect(m.prereqsOf('theology')).not.toContain('monotheism');
    p.techs.push('mysticism', 'ironWorking', 'discipline');
    giveResource(m, m.humanId, 'iron');
    const paris = m.capitalOf(m.humanId)!;
    expect(canBuild(m, paris, { kind: 'building', id: 'shrine' })).toBe(false);
    expect(canBuild(m, paris, { kind: 'unit', id: 'legion' })).toBe(false);
    expect(canBuild(m, paris, { kind: 'unit', id: 'swordsman' })).toBe(true);
  });

  it('founds Catholicism with Monotheism, and realms of the old gods convert when they learn it', () => {
    const g = classical();
    const rome = nationOf(g, 'rome');
    const gauls = nationOf(g, 'arverni');
    g.grantTech(rome.id, 'monotheism');
    expect(holyCityOf(g, 'catholic')).toBe(g.capitalOf(rome.id));
    expect(rome.religion).toBe('catholic');
    // Rome's capital is now a holy city, so Islam waits for another realm
    g.grantTech(rome.id, 'theology');
    expect(g.s.religions?.islam).toBeUndefined();
    g.grantTech(gauls.id, 'theology');
    expect(holyCityOf(g, 'islam')).toBe(g.capitalOf(gauls.id));
    // Carthage, still Punic, takes up Catholicism when it learns Monotheism
    const carthage = nationOf(g, 'carthage');
    g.grantTech(carthage.id, 'monotheism');
    expect(carthage.religion).toBe('catholic');
    expect(g.capitalOf(carthage.id)!.religion).toBe('catholic');
  });

  it('names new cities with their ancient names', () => {
    const g = classical();
    expect(g.cityNameFor(g.humanId, lonLatToTile(g.map, 2.35, 48.86))).toBe('Lutetia');
    const lyon = lonLatToTile(g.map, 4.84, 45.76);
    expect(g.cityNameFor(g.humanId, lyon)).toBe('Lugdunum');
    const m = createGame({ seed: 3, humanNation: 'france' });
    expect(m.cityNameFor(m.humanId, lyon)).toBe('Lyon');
  });

  it('saves and loads as a classical game', () => {
    const g = classical();
    g.endTurn();
    const back = Game.deserialize(g.serialize());
    expect(back.startEra).toBe('classical');
    expect(back.year()).toBe(g.year());
    expect(back.s.maxTurns).toBe(g.s.maxTurns);
    // saves from before classical games are medieval
    const raw = JSON.parse(createGame({ seed: 3, humanNation: 'france' }).serialize());
    expect(raw.startEra).toBeUndefined();
    expect(Game.deserialize(JSON.stringify(raw)).startEra).toBe('medieval');
  });

  it('plays a long all-AI game into the Middle Ages', () => {
    const g = createGame({ seed: 5, humanNation: null, era: 'classical' });
    g.ai = runAI;
    for (let t = 0; t < 150 && !g.s.winner; t++) g.endTurn();
    expect(g.year()).toBeGreaterThan(1400);
    expect(g.s.religions?.catholic).toBeDefined();
    expect(g.s.cities.length).toBeGreaterThan(60);
    expect(g.s.cities.some((c) => c.buildings.some((b) => ['stonehenge', 'pontDuGard', 'colosseum', 'pantheon', 'hadriansWall', 'towerOfHercules'].includes(b)))).toBe(true);
    for (const u of g.s.units) expect(g.player(u.owner).alive).toBe(true);
  });
});
