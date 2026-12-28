import { afterEach, describe, expect, it, vi } from 'vitest';
import { runAI } from '../src/core/ai/ai';
import { Game } from '../src/core/game';
import { createGame } from '../src/core/setup';
import { info, load, save } from '../src/ui/storage';

const XSS = '<img src=x onerror=alert(1)>';

function played(era: 'medieval' | 'classical', turns: number): string {
  const g = createGame({ seed: 5, humanNation: null, era });
  g.ai = runAI;
  for (let t = 0; t < turns; t++) g.endTurn();
  return g.serialize();
}
const fresh = createGame({ seed: 5, humanNation: 'france' }).serialize();

describe('save checks', () => {
  for (const era of ['medieval', 'classical'] as const) {
    it(`accepts a played ${era} game unchanged`, () => {
      const json = played(era, 60);
      expect(Game.deserialize(json).serialize()).toBe(json);
    });
  }

  // each of these once reached the interface's HTML, or a lookup, as it was
  const damage: [string, (s: any) => void][] = [
    ['player colour', (s) => (s.players[0].color = `red">${XSS}`)],
    ['log kind', (s) => (s.log[0].kind = `x">${XSS}`)],
    ['log tile', (s) => (s.log[0].tile = XSS)],
    ['city.pop', (s) => (s.cities[0].pop = XSS)],
    ['unit.hp', (s) => (s.units[0].hp = XSS)],
    ['state.turn', (s) => (s.turn = XSS)],
    ['unit type', (s) => (s.units[0].type = 'constructor')],
    ['unit tile', (s) => (s.units[0].tile = 1e9)],
    ['building', (s) => s.cities[0].buildings.push('no such thing')],
    ['map size', (s) => s.map.tiles.pop()],
    ['units', (s) => delete s.units],
  ];
  for (const [what, harm] of damage) {
    it(`refuses a save with a bad ${what}`, () => {
      const s = JSON.parse(fresh);
      harm(s);
      expect(() => Game.deserialize(JSON.stringify(s))).toThrow(`Damaged save: ${what}`);
    });
  }
});

describe('save slots', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stored = (value: string) => vi.stubGlobal('localStorage', { getItem: () => value });

  it('treats a damaged label as an empty slot', () => {
    const ok = { key: 'slot1', nation: 'France', turn: 3, year: 1404, savedAt: 1 };
    stored(JSON.stringify(ok));
    expect(info('slot1')).toEqual(ok);
    for (const bad of [{ ...ok, turn: XSS }, { ...ok, year: null }, {}, 7]) {
      stored(JSON.stringify(bad));
      expect(info('slot1')).toBeNull();
    }
  });

  it('copes with a browser that blocks storage', () => {
    const refuse = () => {
      throw new Error('SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(info('slot1')).toBeNull();
    expect(load('slot1')).toBeNull();
    // the menu and the autosave tell the player
    expect(save(createGame({ seed: 5, humanNation: 'france' }), 'slot1')).toBe(false);
  });
});
