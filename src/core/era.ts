// The eras a game can start in, and the calendar of each.
//
// A medieval game starts in 1400 with the realms of that year and moves two
// years a turn. A classical game starts in 500 BC with the powers of
// antiquity, and its turns span centuries at first, then shorten, so the
// tech tree keeps roughly to history and the last turn still ends in 2050.
// Content marked `classical` (techs, units, buildings, faiths) exists only in
// classical games; a medieval game is played without it.

export type StartEra = 'medieval' | 'classical';

/** Years per turn in a medieval game. */
export const YEARS_PER_TURN = 2;

export interface StartEraDef {
  id: StartEra;
  name: string;
  startYear: number;
  maxTurns: number;
  /** one line for the New Game screen */
  blurb: string;
}

/** Years per turn in a classical game: each entry applies from its turn on. */
// Fitted to all-AI games, which reach the Renaissance around 1450, industry
// around 1750 and space flight around 1990, as a medieval game does.
export const CLASSICAL_CALENDAR: readonly (readonly [turn: number, yearsPerTurn: number])[] = [
  [1, 20],
  [99, 5],
  [159, YEARS_PER_TURN],
];

/** Years after the start year at the beginning of `turn` in a classical game. */
function classicalOffset(turn: number): number {
  let years = 0;
  for (let k = 0; k < CLASSICAL_CALENDAR.length; k++) {
    const [from, step] = CLASSICAL_CALENDAR[k];
    const to = k + 1 < CLASSICAL_CALENDAR.length ? CLASSICAL_CALENDAR[k + 1][0] : Infinity;
    if (turn <= from) break;
    years += (Math.min(turn, to) - from) * step;
  }
  return years;
}

const CLASSICAL_START = -500;
/** The classical calendar's last turn: the one that ends in 2050, like turn 325 of a medieval game. */
function classicalMaxTurns(): number {
  let t = 1;
  while (CLASSICAL_START + classicalOffset(t + 1) < 2050) t++;
  return t;
}

export const START_ERAS: Record<StartEra, StartEraDef> = {
  medieval: {
    id: 'medieval',
    name: 'Medieval',
    startYear: 1400,
    maxTurns: 325,
    blurb: 'Start in 1400 AD with the kingdoms of late medieval Europe.',
  },
  classical: {
    id: 'classical',
    name: 'Classical',
    startYear: CLASSICAL_START,
    maxTurns: classicalMaxTurns(),
    blurb: 'Start in 500 BC with Rome, Carthage and the peoples of antiquity, and play on through the Middle Ages.',
  },
};

/** The year at the start of `turn` (negative years are BC). */
export function yearOf(era: StartEra, startYear: number, turn: number): number {
  if (era === 'classical') return startYear + classicalOffset(turn);
  return startYear + (turn - 1) * YEARS_PER_TURN;
}

/** "500 BC", "1480 AD". There is no year 0, so it reads as 1 AD. */
export function formatYear(year: number): string {
  return year < 0 ? `${-year} BC` : `${Math.max(1, year)} AD`;
}

/** For tight spaces like the log: "480 BC", but "1480" without the AD. */
export function shortYear(year: number): string {
  return year < 0 ? `${-year} BC` : String(Math.max(1, year));
}

/** Does a tech, unit, building or faith exist in a game that started in `era`? */
export function inEra(def: { classical?: boolean }, era: StartEra): boolean {
  return !def.classical || era === 'classical';
}
