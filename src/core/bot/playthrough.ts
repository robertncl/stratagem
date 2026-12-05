// Play a whole game with the bot in the human's seat and the AI everywhere
// else, checking the rules after every turn and saving and reloading along
// the way, as a person's browser would.

import { runAI } from '../ai/ai';
import type { StartEra } from '../era';
import { Game } from '../game';
import { createGame } from '../setup';
import type { Difficulty } from '../types';
import { Bot, BotStats } from './bot';
import { invariantProblems } from './invariants';

export interface PlaythroughOptions {
  seed: number;
  nation: string;
  era?: StartEra;
  difficulty?: Difficulty;
  /** stop after this many turns (default: the end of the game) */
  turns?: number;
  /** save, reload and play on from the copy this often (0: never) */
  reloadEvery?: number;
  /** called after each turn, e.g. to print progress */
  onTurn?: (g: Game, bot: Bot) => void;
}

export interface PlaythroughReport {
  seed: number;
  nation: string;
  era: StartEra;
  turns: number;
  year: number;
  winner: Game['s']['winner'];
  alive: boolean;
  cities: number;
  /** cities the bot's realm took, and units it destroyed and lost */
  captured: number;
  killed: number;
  lost: number;
  techs: number;
  score: number;
  /** the bot's place among the great powers by score, 1 = first */
  rank: number;
  /** wars and battles the bot's realm took part in */
  wars: number;
  battles: number;
  reloads: number;
  ms: number;
  bot: BotStats;
  /** rules broken, with the turn: empty when all is well */
  problems: string[];
}

export function playThrough(opts: PlaythroughOptions): PlaythroughReport {
  let g = createGame({ seed: opts.seed, humanNation: opts.nation, era: opts.era, difficulty: opts.difficulty });
  g.ai = runAI;
  const bot = new Bot(g);
  const pid = bot.pid;
  const last = opts.turns ? Math.min(g.s.maxTurns, g.s.turn + opts.turns) : g.s.maxTurns + 1;
  const problems: string[] = [];
  let reloads = 0;
  // the log keeps only recent entries, so count events as they happen
  let wars = 0;
  let battles = 0;
  const listen = (game: Game) =>
    game.onLog((e) => {
      if (!e.players.includes(pid)) return;
      if (e.kind === 'war') wars++;
      if (e.kind === 'combat') battles++;
    });
  listen(g);
  const t0 = performance.now();
  const check = (when: string) => {
    for (const p of invariantProblems(g)) if (problems.length < 50) problems.push(`turn ${g.s.turn} ${when}: ${p}`);
  };
  check('at the start');
  while (!g.s.winner && g.s.turn < last) {
    bot.playTurn();
    check('after the bot moved');
    g.endTurn();
    check('after the turn');
    if (opts.reloadEvery && g.s.turn % opts.reloadEvery === 0) {
      const saved = g.serialize();
      const back = Game.deserialize(saved);
      if (back.serialize() !== saved) problems.push(`turn ${g.s.turn}: a reloaded game does not save the same`);
      back.ai = runAI;
      g = back;
      listen(g);
      bot.rebind(g);
      reloads++;
    }
    opts.onTurn?.(g, bot);
  }
  const majors = g.majors();
  const score = g.score(pid);
  return {
    seed: opts.seed,
    nation: opts.nation,
    era: g.startEra,
    turns: g.s.turn,
    year: g.year(),
    winner: g.s.winner,
    alive: g.player(pid).alive,
    cities: g.citiesOf(pid).length,
    captured: g.player(pid).stats.citiesCaptured,
    killed: g.player(pid).stats.unitsKilled,
    lost: g.player(pid).stats.unitsLost,
    techs: g.player(pid).techs.length,
    score,
    rank: 1 + majors.filter((p) => p.id !== pid && g.score(p.id) > score).length,
    wars,
    battles,
    reloads,
    ms: Math.round(performance.now() - t0),
    bot: bot.stats,
    problems,
  };
}

/** One line per report, for the console. */
export function describeReport(r: PlaythroughReport): string {
  const end = r.winner ? `${r.winner.kind} victory for player ${r.winner.player}` : 'no winner yet';
  return (
    `${r.nation} (${r.era}, seed ${r.seed}): ${r.turns} turns to ${r.year}, ${end}; ` +
    `bot ${r.alive ? 'alive' : 'destroyed'}, ${r.cities} cities, ${r.techs} techs, score ${r.score} (rank ${r.rank}), ` +
    `${r.bot.citiesFounded} founded, ${r.captured} captured, ${r.wars} wars, ${r.battles} battles (${r.killed} killed, ${r.lost} lost), ` +
    `${r.reloads} reloads, ${(r.ms / 1000).toFixed(1)}s, ${r.problems.length} problems`
  );
}
