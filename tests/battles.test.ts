import { describe, expect, it } from 'vitest';
import { TERRAIN } from '../src/core/data/terrain';
import { Game } from '../src/core/game';
import { neighbors } from '../src/core/hex';
import { createGame } from '../src/core/setup';

/** A levy of each side on neighbouring free land tiles, at war. */
function field(human: string | null) {
  const g = createGame({ seed: 7, humanNation: human });
  const fr = g.s.players.find((p) => p.nation === 'france')!.id;
  const bu = g.s.players.find((p) => p.nation === 'burgundy')!.id;
  const free = (t: number) => !TERRAIN[g.map.tiles[t].t].water && !g.unitsAt(t).length && !g.cityAt(t);
  const at = g.map.tiles.findIndex((_, t) => free(t) && neighbors(g.map, t).some(free));
  const to = neighbors(g.map, at).find(free)!;
  g.declareWar(fr, bu);
  return { g, fr, bu, mine: g.createUnit('levy', fr, at), theirs: g.createUnit('levy', bu, to) };
}

describe("the player's fights", () => {
  it('are kept for the interface, with what they cost each side', () => {
    const { g, fr, bu, mine, theirs } = field('france');
    const [from, tile] = [mine.tile, theirs.tile];
    const res = g.attack(mine, tile)!;
    expect(g.battles).toEqual([
      {
        tile,
        from,
        attacker: fr,
        defender: bu,
        dmgToDefender: res.dmgToDefender,
        dmgToAttacker: res.dmgToAttacker,
        defenderDied: res.defenderDied,
        attackerDied: res.attackerDied,
      },
    ]);
  });

  it('include those an enemy began', () => {
    const { g, bu, mine, theirs } = field('france');
    g.attack(theirs, mine.tile);
    expect(g.battles).toHaveLength(1);
    expect(g.battles[0].attacker).toBe(bu);
  });

  it('leave out the wars of others, and are not saved', () => {
    const other = field(null);
    other.g.attack(other.mine, other.theirs.tile);
    expect(other.g.battles).toHaveLength(0);

    const { g, mine, theirs } = field('france');
    g.attack(mine, theirs.tile);
    expect(Game.deserialize(g.serialize()).battles).toHaveLength(0);
  });
});
