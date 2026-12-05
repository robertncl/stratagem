import { describe, expect, it } from 'vitest';
import { Bot } from '../src/core/bot/bot';
import { invariantProblems } from '../src/core/bot/invariants';
import { describeReport, playThrough } from '../src/core/bot/playthrough';
import { createGame } from '../src/core/setup';

// `npm run bot` plays whole games in both eras (a few minutes); `npm test` a short one.
const FULL = import.meta.env.MODE === 'bot';

describe('bot player', () => {
  it('plays the human realm through the turns, saving and reloading, without breaking a rule', () => {
    const r = playThrough({ seed: 3, nation: 'france', turns: 90, reloadEvery: 15 });
    expect(r.problems).toEqual([]);
    expect(r.turns).toBe(91);
    expect(r.reloads).toBe(6);
    expect(r.alive).toBe(true);
    // it used the commands a person would
    expect(r.bot.citiesFounded).toBeGreaterThanOrEqual(4);
    expect(r.bot.goals).toBeGreaterThan(0);
    expect(r.cities).toBeGreaterThanOrEqual(5);
    expect(r.techs).toBeGreaterThan(8);
  }, 60_000);

  it('plays the same game twice from the same seed', () => {
    const play = () => {
      const g = createGame({ seed: 8, humanNation: 'england' });
      const bot = new Bot(g);
      for (let t = 0; t < 30; t++) {
        bot.playTurn();
        g.endTurn();
      }
      return g.serialize();
    };
    expect(play()).toBe(play());
  });

  it('finds broken rules', () => {
    const g = createGame({ seed: 3, humanNation: 'france' });
    expect(invariantProblems(g)).toEqual([]);
    g.unitsOf(g.humanId)[0].hp = 0;
    g.capitalOf(g.humanId)!.pop = 0;
    const problems = invariantProblems(g);
    expect(problems.some((p) => p.includes('hp 0'))).toBe(true);
    expect(problems.some((p) => p.includes('population 0'))).toBe(true);
  });

  it.runIf(FULL)(
    'plays whole games in both eras',
    () => {
      const games = [
        { seed: 3, nation: 'france' },
        { seed: 11, nation: 'england' },
        { seed: 21, nation: 'castile', difficulty: 'hard' as const },
        { seed: 5, nation: 'rome', era: 'classical' as const },
        { seed: 9, nation: 'carthage', era: 'classical' as const, difficulty: 'easy' as const },
      ];
      for (const opts of games) {
        const r = playThrough({ ...opts, reloadEvery: 25 });
        console.log(describeReport(r));
        for (const p of r.problems) console.log('  ', p);
        expect(r.problems).toEqual([]);
        // the game runs to its end: a victory, or the last year
        expect(r.winner !== null || r.year >= 2050).toBe(true);
      }
    },
    1_200_000,
  );
});
