// Checks a loaded save before the game trusts it. A save is only text in the
// browser's storage: it can be cut short, edited by hand, or written by another
// page on the same site. Names from a save are escaped where they are shown, but
// ids, colours and numbers go into the interface's HTML as they are, and are used
// to look things up in the game's data, so each must be what it claims to be.

import { BUILDINGS } from './data/buildings';
import { RELIGIONS } from './data/religions';
import { TECHS } from './data/techs';
import { RESOURCES, TERRAIN } from './data/terrain';
import { UNITS } from './data/units';
import { START_ERAS } from './era';
import { MAX_BORDER_RADIUS } from './rules/cities';
import type { GameState, LogKind } from './types';

const LOG_KINDS: Record<LogKind, true> = { info: true, combat: true, war: true, peace: true, city: true, tech: true, wonder: true, victory: true, religion: true, disaster: true };

type Obj = Record<string, unknown>;

function fail(what: string): never {
  throw new Error(`Damaged save: ${what}`);
}

function obj(v: unknown, what: string): Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : fail(what);
}

function list(v: unknown, what: string): unknown[] {
  return Array.isArray(v) ? v : fail(what);
}

/** Every one of an object's fields named here is a finite number. */
function nums(o: Obj, keys: string[], what: string) {
  for (const k of keys) if (!Number.isFinite(o[k])) fail(`${what}.${k}`);
}

function strs(o: Obj, keys: string[], what: string) {
  for (const k of keys) if (typeof o[k] !== 'string') fail(`${what}.${k}`);
}

/** Names are drawn on the map, whole: far longer ones than the game gives would take a picture of gigabytes. */
const MAX_NAME = 100;

function names(o: Obj, keys: string[], what: string) {
  strs(o, keys, what);
  for (const k of keys) if ((o[k] as string).length > MAX_NAME) fail(`${what}.${k}`);
}

/** Far more than a town can feed; its size is used to draw it. */
const MAX_POP = 1000;

/** A whole number from `lo` up to, but not including, `hi`. */
function index(v: unknown, lo: number, hi: number, what: string) {
  if (!Number.isInteger(v) || (v as number) < lo || (v as number) >= hi) fail(what);
}

/** An entry of one of the game's data tables ("constructor" and the like are not). */
function id(v: unknown, table: object, what: string) {
  if (typeof v !== 'string' || !Object.hasOwn(table, v)) fail(what);
}

const ids = (v: unknown, table: object, what: string) => list(v, what).forEach((x) => id(x, table, what));
/** Absent, null, or an entry of the table. */
const optId = (v: unknown, table: object, what: string) => v == null || id(v, table, what);

/** Throws an error naming the first thing wrong with a parsed save. */
export function checkState(raw: unknown): asserts raw is GameState {
  const s = obj(raw, 'state');
  if (s.version !== 1) throw new Error('Unsupported save version');
  nums(s, ['seed', 'rng', 'turn', 'maxTurns', 'startYear', 'nextId'], 'state');
  optId(s.startEra, START_ERAS, 'startEra');
  if (!['easy', 'normal', 'hard'].includes(s.difficulty as string)) fail('difficulty');

  const map = obj(s.map, 'map');
  nums(map, ['width', 'height', 'hexKm'], 'map');
  const tiles = list(map.tiles, 'tiles');
  const n = tiles.length;
  // two negative or fractional sides can multiply to the right number as well
  for (const side of [map.width, map.height]) index(side, 1, n + 1, 'map size');
  if ((map.width as number) * (map.height as number) !== n) fail('map size');
  const players = list(s.players, 'players');
  const realms = players.length;
  for (const v of tiles) {
    const t = obj(v, 'tile');
    id(t.t, TERRAIN, 'terrain');
    optId(t.res, RESOURCES, 'resource');
    index(t.owner, -1, realms, 'tile owner');
    nums(t, ['city'], 'tile');
    if (t.fallout !== undefined) nums(t, ['fallout'], 'tile');
    if (t.hazard !== undefined) nums(obj(t.hazard, 'hazard'), ['turns'], 'hazard');
  }
  for (const v of list(map.rivers, 'rivers')) {
    const path = list(obj(v, 'river').path, 'river');
    // drawn from its first tile to its last
    if (path.length < 2) fail('river');
    for (const t of path) index(t, 0, n, 'river');
  }

  players.forEach((v, i) => {
    const p = obj(v, 'player');
    if (p.id !== i) fail('player id');
    names(p, ['nation', 'name', 'adjective', 'ruler'], 'player');
    if (typeof p.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(p.color)) fail('player colour');
    nums(p, ['gold', 'researchProgress', 'originalCapital', 'aggression'], 'player');
    ids(p.techs, TECHS, 'tech');
    optId(p.research, TECHS, 'research');
    optId(p.researchGoal, TECHS, 'research goal');
    optId(p.religion, RELIGIONS, 'state religion');
    if (p.projects !== undefined) ids(p.projects, BUILDINGS, 'project');
    if (p.explored !== null && list(p.explored, 'explored').length !== n) fail('explored');
    if (p.spaceship != null) nums(obj(p.spaceship, 'spaceship'), ['launched', 'arrives'], 'spaceship');
    nums(obj(p.stats, 'stats'), ['citiesFounded', 'citiesCaptured', 'unitsKilled', 'unitsLost'], 'stats');
  });

  for (const v of list(s.units, 'units')) {
    const u = obj(v, 'unit');
    id(u.type, UNITS, 'unit type');
    index(u.owner, 0, realms, 'unit owner');
    index(u.tile, 0, n, 'unit tile');
    if (u.goto !== null) index(u.goto, 0, n, 'unit target');
    nums(u, ['id', 'hp', 'moves', 'xp'], 'unit');
    optId(u.religion, RELIGIONS, 'unit faith');
  }

  for (const v of list(s.cities, 'cities')) {
    const c = obj(v, 'city');
    names(c, ['name'], 'city');
    index(c.owner, 0, realms, 'city owner');
    index(c.founder, 0, realms, 'city founder');
    index(c.tile, 0, n, 'city tile');
    nums(c, ['id', 'food', 'prod', 'culture', 'founded', 'unrest'], 'city');
    index(c.pop, 1, MAX_POP + 1, 'city.pop');
    // the game walks over every tile this far away: a huge number would freeze the page as it loads
    index(c.borderRadius, 0, MAX_BORDER_RADIUS + 1, 'city.borderRadius');
    ids(c.buildings, BUILDINGS, 'building');
    if (c.build !== null) {
      const b = obj(c.build, 'build');
      if (b.kind === 'unit') id(b.id, UNITS, 'build');
      else if (b.kind === 'building') id(b.id, BUILDINGS, 'build');
      else if (b.kind !== 'wealth') fail('build');
    }
    optId(c.religion, RELIGIONS, 'city faith');
    if (c.faith !== undefined) {
      const faith = obj(c.faith, 'faith');
      ids(Object.keys(faith), RELIGIONS, 'faith');
      nums(faith, Object.keys(faith), 'faith');
    }
  }

  for (const v of Object.values(obj(s.relations, 'relations'))) nums(obj(v, 'relation'), ['since'], 'relation');
  const wonders = obj(s.wonders, 'wonders');
  ids(Object.keys(wonders), BUILDINGS, 'wonder');
  nums(wonders, Object.keys(wonders), 'wonders');
  if (s.religions !== undefined) ids(Object.keys(obj(s.religions, 'religions')), RELIGIONS, 'religion');

  for (const v of list(s.log, 'log')) {
    const e = obj(v, 'log entry');
    id(e.kind, LOG_KINDS, 'log kind');
    strs(e, ['text'], 'log');
    nums(e, ['turn'], 'log');
    if (e.tile !== undefined) index(e.tile, 0, n, 'log tile');
    for (const p of list(e.players, 'log players')) index(p, 0, realms, 'log player');
  }
  for (const v of list(s.proposals, 'proposals')) {
    const p = obj(v, 'proposal');
    index(p.from, 0, realms, 'proposal');
    index(p.to, 0, realms, 'proposal');
  }
  if (s.winner !== null) index(obj(s.winner, 'winner').player, 0, realms, 'winner');
}
