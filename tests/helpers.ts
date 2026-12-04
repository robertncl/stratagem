import type { Game } from '../src/core/game';
import type { ResourceId } from '../src/core/data/terrain';
import { forgetResourceTiles } from '../src/core/rules/resources';

/** Put a resource on a free tile inside a realm's borders. */
export function giveResource(g: Game, pid: number, res: ResourceId): number {
  const tile = g.map.tiles.findIndex((t, i) => t.owner === pid && !t.res && !g.cityAt(i));
  g.map.tiles[tile].res = res;
  forgetResourceTiles(g.map);
  return tile;
}
