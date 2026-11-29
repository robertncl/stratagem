import { describe, expect, it } from 'vitest';
import { createGame } from '../src/core/setup';
import { Game } from '../src/core/game';
import { neighbors } from '../src/core/hex';
import { TERRAIN } from '../src/core/data/terrain';
import { UNIT_LIST } from '../src/core/data/units';
import { attackSound, cueForLog, CueContext, moveSound, turnCues } from '../src/ui/sfx/cues';
import type { LogEntry } from '../src/core/types';

const pid = (g: Game, nation: string) => g.s.players.find((p) => p.nation === nation)!.id;
const ctxFor = (g: Game, me: number): CueContext => ({ me, isMinor: (p) => g.player(p).isMinor, gunpowder: false });

/** France takes Dijon, Burgundy's only city, in one blow; returns the log it wrote. */
function conquest() {
  const g = createGame({ seed: 7, humanNation: 'france' });
  const fr = pid(g, 'france');
  const bu = pid(g, 'burgundy');
  const dijon = g.capitalOf(bu)!;
  const adj = neighbors(g.map, dijon.tile).find((t) => !TERRAIN[g.map.tiles[t].t].water && g.unitsAt(t).length === 0)!;
  const log: LogEntry[] = [];
  g.onLog((e) => log.push(e));
  g.declareWar(fr, bu);
  for (const u of [...g.unitsAt(dijon.tile)]) g.removeUnit(u);
  g.createUnit('levy', bu, dijon.tile).hp = 10;
  g.attack(g.createUnit('cuirassier', fr, adj), dijon.tile);
  return { g, fr, bu, log };
}

describe('sound effects', () => {
  it('give every unit a sound to move and fight with', () => {
    expect(attackSound('levy')).toBe('sword');
    expect(attackSound('archer')).toBe('arrow');
    expect(attackSound('trebuchet')).toBe('catapult');
    expect(attackSound('musketeer')).toBe('musket');
    expect(attackSound('artillery')).toBe('cannon');
    expect(attackSound('rocketArtillery')).toBe('rockets');
    expect(moveSound('knight')).toBe('gallop');
    expect(moveSound('tank')).toBe('engine');
    expect(moveSound('settler')).toBe('march');
    expect(moveSound('knight', true)).toBe('oars');
    for (const u of UNIT_LIST) {
      expect(attackSound(u.id)).toBeTruthy();
      expect(moveSound(u.id)).toBeTruthy();
    }
  });

  it("hear the game's log from the victor's side", () => {
    const { g, fr, log } = conquest();
    const ids = log.map((e) => cueForLog(e, ctxFor(g, fr))?.id);
    expect(ids).toEqual(expect.arrayContaining(['war', 'kill', 'capture']));
    expect(ids).not.toContain('lost');
    expect(ids).not.toContain('cityLost');
  });

  it("hear the game's log from the loser's side", () => {
    const { g, bu, log } = conquest();
    const ids = log.map((e) => cueForLog(e, ctxFor(g, bu))?.id);
    expect(ids).toEqual(expect.arrayContaining(['war', 'lost', 'cityLost', 'defeat']));
    expect(ids).not.toContain('kill');
  });

  it("stay quiet about other realms' affairs", () => {
    const { g, log } = conquest();
    const england = pid(g, 'england');
    expect(log.map((e) => cueForLog(e, ctxFor(g, england))).filter((c) => c && c.id !== 'religion')).toEqual([]);
  });

  it('play only the most important events of a turn, each once', () => {
    const { g, bu, log } = conquest();
    const cues = turnCues([...log, ...log], ctxFor(g, bu), 3);
    expect(cues).toHaveLength(3);
    expect(new Set(cues).size).toBe(3);
    expect(cues).toContain('cityLost');
    expect(cues).toContain('defeat');
    expect(cues).toContain('war');
  });
});
