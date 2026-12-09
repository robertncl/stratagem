// Movement costs, passability and A* pathfinding.

import { distance, neighbors } from '../hex';
import { TERRAIN } from '../data/terrain';
import { UNITS, isMilitary } from '../data/units';
import type { Game } from '../game';
import type { Unit } from '../types';

/** Sentinel cost meaning "uses all remaining movement" (embarking / disembarking). */
export const ALL_MOVES = 99;

export function isWaterTile(g: Game, tile: number): boolean {
  return TERRAIN[g.s.map.tiles[tile].t].water;
}

/** Can units of this player stand on this tile's terrain at all? */
export function terrainAllowed(g: Game, owner: number, tile: number): boolean {
  const t = g.s.map.tiles[tile].t;
  if (!TERRAIN[t].water) return true;
  if (t === 'ocean') return g.hasTech(owner, 'navigation');
  return g.hasTech(owner, 'sailing');
}

export function moveCost(g: Game, unit: Unit, from: number, to: number): number {
  const fromWater = isWaterTile(g, from);
  const toWater = isWaterTile(g, to);
  if (fromWater !== toWater) return ALL_MOVES;
  if (toWater) return 1;
  const def = UNITS[unit.type];
  const terrain = g.s.map.tiles[to].t;
  if (def.cls === 'recon') return terrain === 'mountains' ? 2 : 1;
  // Rivers through both tiles act as a highway.
  if (g.s.map.tiles[from].river && g.s.map.tiles[to].river && terrain !== 'mountains') return 1;
  return TERRAIN[terrain].moveCost;
}

export type EnterKind = 'move' | 'attack' | 'capture' | null;

/**
 * What would happen if `unit` tried to step onto `tile`?
 * 'attack' = enemy military there, 'capture' = undefended enemy city or civilians.
 */
export function enterKind(g: Game, unit: Unit, tile: number): EnterKind {
  if (!terrainAllowed(g, unit.owner, tile)) return null;
  const here = g.unitsAt(tile);
  const city = g.cityAt(tile);
  // the common case, an empty tile, without building any lists
  if (here.length === 0 && (!city || city.owner === unit.owner)) return 'move';
  const def = UNITS[unit.type];
  const others = here.filter((u) => u.owner !== unit.owner);
  const foreignCity = city && city.owner !== unit.owner ? city : undefined;
  if (others.length === 0 && !foreignCity) return 'move';
  const owner = others.length ? others[0].owner : foreignCity!.owner;
  if (!g.atWar(unit.owner, owner)) return null;
  if (!isMilitary(def) || isWaterTile(g, unit.tile)) return null; // civilians & embarked units can't fight
  const military = others.some((u) => isMilitary(UNITS[u.type]));
  if (military) return 'attack';
  if (isWaterTile(g, tile)) return null;
  if (def.cls === 'siege' || def.cls === 'ranged') return foreignCity ? null : 'capture';
  return 'capture';
}

/** Per-tile terrain facts for the pathfinder, so its inner loop reads typed arrays instead of looking terrain up by name. */
interface TerrainFacts {
  /** 0 land, 1 coastal waters, 2 ocean */
  water: Uint8Array;
  /** movement cost of the terrain, for land units */
  cost: Uint8Array;
  river: Uint8Array;
  mountains: Uint8Array;
}

// Terrain is settled once a game is set up (only setup tweaks it, before anyone moves), so the facts are kept per map.
const facts = new WeakMap<object, TerrainFacts>();

function terrainFacts(g: Game): TerrainFacts {
  const tiles = g.s.map.tiles;
  let f = facts.get(tiles);
  if (f) return f;
  const n = tiles.length;
  f = { water: new Uint8Array(n), cost: new Uint8Array(n), river: new Uint8Array(n), mountains: new Uint8Array(n) };
  for (let i = 0; i < n; i++) {
    const t = tiles[i];
    const def = TERRAIN[t.t];
    f.water[i] = def.water ? (t.t === 'ocean' ? 2 : 1) : 0;
    f.cost[i] = def.moveCost;
    f.river[i] = t.river ? 1 : 0;
    f.mountains[i] = t.t === 'mountains' ? 1 : 0;
  }
  facts.set(tiles, f);
  return f;
}

/** moveCost() for one unit, on the per-tile facts: the same answers, made for the pathfinder's inner loop. */
export function stepCost(g: Game, unit: Unit): (from: number, to: number) => number {
  const tf = terrainFacts(g);
  const recon = UNITS[unit.type].cls === 'recon';
  return (from, to) => {
    const wf = tf.water[from] !== 0;
    const wt = tf.water[to] !== 0;
    if (wf !== wt) return ALL_MOVES;
    if (wt) return 1;
    if (recon) return tf.mountains[to] ? 2 : 1;
    if (tf.river[from] && tf.river[to] && !tf.mountains[to]) return 1;
    return tf.cost[to];
  };
}

/**
 * Per-tile search state, reused across calls: a tile's entries are only valid
 * when its stamp equals the current search's, which saves clearing them.
 */
let stamp = new Uint32Array(0);
let bestKey = new Int32Array(0);
let parentOf = new Int32Array(0);
let turnOf = new Int32Array(0);
let search = 0;

function beginSearch(tiles: number) {
  if (stamp.length < tiles) {
    stamp = new Uint32Array(tiles);
    bestKey = new Int32Array(tiles);
    parentOf = new Int32Array(tiles);
    turnOf = new Int32Array(tiles);
    search = 0;
  }
  if (++search === 0xffffffff) {
    stamp.fill(0);
    search = 1;
  }
}

interface Node {
  tile: number;
  turn: number;
  left: number;
  key: number;
  f: number;
}

class Heap {
  items: Node[] = [];
  push(n: Node) {
    const a = this.items;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): Node | undefined {
    const a = this.items;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.items.length;
  }
}

export interface PathOptions {
  /** give up after exploring this many nodes */
  maxNodes?: number;
  /** stop when adjacent to the target instead of on it */
  adjacent?: boolean;
}

export interface PathStep {
  tile: number;
  /** 0 = reached this turn, 1 = next turn… */
  turn: number;
}

/**
 * A* over (turns, remaining moves). Returns the steps after the start tile, or
 * null if unreachable. The final step may be an attack/capture onto an enemy.
 */
export function findPath(g: Game, unit: Unit, target: number, opts: PathOptions = {}): PathStep[] | null {
  if (target === unit.tile) return [];
  if (opts.adjacent && distance(g.s.map, unit.tile, target) <= 1) return [];
  const map = g.s.map;
  const maxMoves = UNITS[unit.type].moves;
  const maxNodes = opts.maxNodes ?? 8000;
  beginSearch(map.tiles.length);
  const s = search;
  const heap = new Heap();
  // terrainAllowed(), looked up once rather than for every neighbour
  const sail = g.hasTech(unit.owner, 'sailing');
  const ocean = g.hasTech(unit.owner, 'navigation');
  const tf = terrainFacts(g);
  const cost = stepCost(g, unit);
  // A lower bound on the key at the goal, for A*'s f: every step spends at least one move
  // point (a costlier step spends at least one too, as a unit may always enter with what it
  // has left, and a turn ends only when none are left).
  const bound = (t: number, turn: number, left: number) => {
    const d = distance(map, t, target) - (opts.adjacent ? 1 : 0);
    if (d <= 0) return turn * 100 - left;
    if (left <= 0) {
      turn++;
      left = maxMoves;
    }
    if (d <= left) return turn * 100 - (left - d);
    const r = d - left;
    const extra = Math.ceil(r / maxMoves);
    return (turn + extra) * 100 - (extra * maxMoves - r);
  };
  const startLeft = unit.moves > 0 ? unit.moves : maxMoves;
  const startTurn = unit.moves > 0 ? 0 : 1;
  const startKey = startTurn * 100 - startLeft;
  stamp[unit.tile] = s;
  bestKey[unit.tile] = startKey;
  heap.push({ tile: unit.tile, turn: startTurn, left: startLeft, key: startKey, f: bound(unit.tile, startTurn, startLeft) });
  let explored = 0;
  let goal = -1;
  while (heap.size) {
    const cur = heap.pop()!;
    if (cur.key !== bestKey[cur.tile]) continue;
    if (cur.tile === target || (opts.adjacent && distance(map, cur.tile, target) <= 1 && cur.tile !== unit.tile)) {
      goal = cur.tile;
      break;
    }
    if (++explored > maxNodes) break;
    for (const nb of neighbors(map, cur.tile)) {
      const w = tf.water[nb];
      if (w && !(w === 2 ? ocean : sail)) continue;
      // enterKind(), without the call for the common case of an empty tile
      const city = g.cityAt(nb);
      const kind = g.unitsAt(nb).length === 0 && (!city || city.owner === unit.owner) ? 'move' : enterKind(g, unit, nb);
      if (kind === null) continue;
      if (kind !== 'move' && nb !== target) continue; // only fight at the destination
      let turn = cur.turn;
      let left = cur.left;
      if (left <= 0) {
        turn++;
        left = maxMoves;
      }
      const c = cost(cur.tile, nb);
      left = c >= ALL_MOVES ? 0 : Math.max(0, left - c);
      const key = turn * 100 - left;
      if (stamp[nb] === s && bestKey[nb] <= key) continue;
      stamp[nb] = s;
      bestKey[nb] = key;
      parentOf[nb] = cur.tile;
      turnOf[nb] = turn;
      heap.push({ tile: nb, turn, left, key, f: bound(nb, turn, left) });
    }
  }
  if (goal < 0) return null;
  const steps: PathStep[] = [];
  for (let t = goal; t !== unit.tile; t = parentOf[t]) steps.push({ tile: t, turn: turnOf[t] });
  return steps.reverse();
}

/** Tiles this unit can reach (or attack) this turn, with moves remaining after arrival. */
export function reachableThisTurn(g: Game, unit: Unit): Map<number, number> {
  const out = new Map<number, number>();
  if (unit.moves <= 0) return out;
  const map = g.s.map;
  const best = new Map<number, number>([[unit.tile, unit.moves]]);
  const queue: number[] = [unit.tile];
  while (queue.length) {
    queue.sort((a, b) => best.get(b)! - best.get(a)!);
    const cur = queue.shift()!;
    const left = best.get(cur)!;
    if (left <= 0) continue;
    for (const nb of neighbors(map, cur)) {
      const kind = enterKind(g, unit, nb);
      if (kind === null) continue;
      if (kind !== 'move') {
        if (!out.has(nb)) out.set(nb, -1);
        continue;
      }
      const c = moveCost(g, unit, cur, nb);
      const nl = c >= ALL_MOVES ? 0 : Math.max(0, left - c);
      if ((best.get(nb) ?? -1) >= nl) continue;
      best.set(nb, nl);
      out.set(nb, nl);
      queue.push(nb);
    }
  }
  out.delete(unit.tile);
  return out;
}
