// Resources as more than a good tile: what a realm holds within its borders.
// Iron and horses are strategic: some units can only be trained by a realm
// that has them. Luxuries enrich the whole realm, by how many kinds it holds.

import { RESOURCES, ResourceId, TERRAIN, TerrainId } from '../data/terrain';
import { UNIT_LIST, UnitDef } from '../data/units';
import { distance, tilesInRadius } from '../hex';
import { hash2 } from '../rng';
import type { Game } from '../game';
import type { GameMap } from '../map/mapgen';

/** Resources stay where the map put them, so the tiles that have one are listed once per map, all together and by resource. */
interface ResourceIndex {
  all: number[];
  byRes: Map<ResourceId, number[]>;
}
const index = new WeakMap<object, ResourceIndex>();

function resourceIndex(map: GameMap): ResourceIndex {
  let ix = index.get(map.tiles);
  if (!ix) {
    ix = { all: [], byRes: new Map() };
    for (let i = 0; i < map.tiles.length; i++) {
      const res = map.tiles[i].res;
      if (!res) continue;
      ix.all.push(i);
      let list = ix.byRes.get(res);
      if (!list) ix.byRes.set(res, (list = []));
      list.push(i);
    }
    index.set(map.tiles, ix);
  }
  return ix;
}

export function resourceTiles(map: GameMap): number[] {
  return resourceIndex(map).all;
}

/** The tiles that have this resource. */
export function tilesWith(map: GameMap, res: ResourceId): number[] {
  return resourceIndex(map).byRes.get(res) ?? [];
}

/** Call after placing or removing a resource. */
export function forgetResourceTiles(map: GameMap) {
  index.delete(map.tiles);
}

/** The resources inside a realm's borders, with how many tiles of each. */
export function realmResources(g: Game, pid: number): Map<ResourceId, number> {
  const out = new Map<ResourceId, number>();
  const tiles = g.s.map.tiles;
  for (const t of resourceTiles(g.s.map)) {
    const tile = tiles[t];
    if (tile.owner === pid && tile.res) out.set(tile.res, (out.get(tile.res) ?? 0) + 1);
  }
  return out;
}

export function hasResource(g: Game, pid: number, res: ResourceId): boolean {
  const tiles = g.s.map.tiles;
  for (const t of tilesWith(g.s.map, res)) if (tiles[t].owner === pid) return true;
  return false;
}

/**
 * The strategic resource a realm lacks to train this unit, or null.
 * Independent states keep their own armouries and need none.
 */
export function missingResource(g: Game, pid: number, def: UnitDef): ResourceId | null {
  if (!def.needs || g.player(pid).isMinor) return null;
  return hasResource(g, pid, def.needs) ? null : def.needs;
}

/**
 * Units the realm knows how to make but lacks the resource for: the newest of
 * each line only (a realm without horses is told about knights, not horsemen too).
 */
export function lockedUnits(g: Game, pid: number): { def: UnitDef; res: ResourceId }[] {
  const known = (d: UnitDef) => g.inGame(d) && (!d.tech || g.hasTech(pid, d.tech));
  const out: { def: UnitDef; res: ResourceId }[] = [];
  for (const def of UNIT_LIST) {
    const res = known(def) ? missingResource(g, pid, def) : null;
    if (!res) continue;
    if (UNIT_LIST.some((o) => o.replaces?.includes(def.id) && known(o))) continue;
    out.push({ def, res });
  }
  return out;
}

const LUXURIES = (Object.keys(RESOURCES) as ResourceId[]).filter((r) => RESOURCES[r].kind === 'luxury');

/** Each kind of luxury a realm holds adds this much gold in every city… */
export const LUXURY_GOLD_PCT = 0.05;
/** …and this much culture in its capital. */
export const LUXURY_CULTURE = 1;

/** The kinds of luxury inside a realm's borders: a second vineyard adds nothing but its own tile. */
export function luxuryKinds(g: Game, pid: number): ResourceId[] {
  const tiles = g.s.map.tiles;
  const out: ResourceId[] = [];
  for (const res of LUXURIES) {
    for (const t of tilesWith(g.s.map, res)) {
      if (tiles[t].owner === pid) {
        out.push(res);
        break;
      }
    }
  }
  return out;
}

/** How far from its capital every great power is sure to find each strategic resource. */
export const STRATEGIC_REACH = 3;

/**
 * Make sure each great power has iron and horses within reach of its capital,
 * so no realm is shut out of swordsmen or cavalry by the luck of the map. A
 * resource goes on the nearest free tile of a terrain it can lie on; failing
 * that, the tile's terrain is changed to suit it.
 */
export function ensureStrategicResources(g: Game) {
  const map = g.s.map;
  const strategic = (Object.keys(RESOURCES) as ResourceId[]).filter((r) => RESOURCES[r].kind === 'strategic');
  for (const p of g.s.players) {
    if (p.isMinor || !p.alive) continue;
    const cap = g.s.cities.find((c) => c.id === p.originalCapital);
    if (!cap) continue;
    const near = tilesInRadius(map, cap.tile, STRATEGIC_REACH);
    for (const res of strategic) {
      const def = RESOURCES[res];
      if (near.some((t) => map.tiles[t].res === res && (map.tiles[t].owner === -1 || map.tiles[t].owner === p.id))) continue;
      const free = near.filter((t) => {
        const tile = map.tiles[t];
        return t !== cap.tile && !tile.res && tile.city === -1 && !g.cityAt(t) && !TERRAIN[tile.t].water && (tile.owner === -1 || tile.owner === p.id);
      });
      // nearest first; among equals, a different tile on every map
      const order = (t: number) => distance(map, cap.tile, t) + hash2(t, res.length, g.s.seed) * 0.5;
      free.sort((a, b) => order(a) - order(b));
      const fits = free.find((t) => def.terrains.includes(map.tiles[t].t));
      const tile = fits ?? free.find((t) => map.tiles[t].t !== 'mountains');
      if (tile === undefined) continue;
      if (fits === undefined) map.tiles[tile].t = def.terrains[0] as TerrainId;
      map.tiles[tile].res = res;
    }
  }
  forgetResourceTiles(map);
}
