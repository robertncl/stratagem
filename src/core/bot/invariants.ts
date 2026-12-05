// Rules that must hold between turns, whoever is playing. Checked by the AI
// simulation tests and by the bot after every turn it plays.

import { TERRAIN } from '../data/terrain';
import { UNITS } from '../data/units';
import type { Game } from '../game';
import { terrainAllowed } from '../rules/movement';

/** Every broken rule, described; an empty list when the game is sound. */
export function invariantProblems(g: Game): string[] {
  const out: string[] = [];
  const bad = (what: string) => out.length < 20 && out.push(what);
  const owners = new Map<number, number>();
  const ids = new Set<number>();
  for (const u of g.s.units) {
    const name = `${g.player(u.owner).adjective} ${UNITS[u.type]?.name ?? u.type} #${u.id} at ${u.tile}`;
    if (ids.has(u.id)) bad(`${name}: duplicate unit id`);
    ids.add(u.id);
    if (!UNITS[u.type]) bad(`${name}: unknown unit type`);
    if (!g.player(u.owner).alive) bad(`${name}: belongs to a fallen realm`);
    if (!terrainAllowed(g, u.owner, u.tile)) bad(`${name}: on terrain it cannot enter`);
    if (!g.unitsAt(u.tile).includes(u)) bad(`${name}: missing from the tile index`);
    if (!(u.hp > 0 && u.hp <= 100)) bad(`${name}: hp ${u.hp}`);
    if (u.moves < 0) bad(`${name}: moves ${u.moves}`);
    const o = owners.get(u.tile);
    if (o !== undefined && o !== u.owner) bad(`${name}: shares a tile with another realm's unit`);
    owners.set(u.tile, u.owner);
  }
  const names = new Set<number>();
  for (const c of g.s.cities) {
    const name = `${c.name} #${c.id}`;
    if (names.has(c.id)) bad(`${name}: duplicate city id`);
    names.add(c.id);
    if (TERRAIN[g.map.tiles[c.tile].t].water) bad(`${name}: on water`);
    if (g.map.tiles[c.tile].owner !== c.owner) bad(`${name}: its tile belongs to ${g.map.tiles[c.tile].owner}, not ${c.owner}`);
    if (g.cityAt(c.tile) !== c) bad(`${name}: missing from the city index`);
    if (!g.player(c.owner).alive) bad(`${name}: belongs to a fallen realm`);
    if (c.pop < 1) bad(`${name}: population ${c.pop}`);
    for (const u of g.unitsAt(c.tile)) if (u.owner !== c.owner) bad(`${name}: holds a foreign unit`);
  }
  for (const p of g.s.players) {
    if (p.gold < 0) bad(`${p.name}: gold ${p.gold}`);
    if (p.research && p.techs.includes(p.research)) bad(`${p.name}: researching ${p.research}, which it knows`);
    if (p.alive && !p.isMinor && !g.citiesOf(p.id).length && !g.unitsOf(p.id).some((u) => u.type === 'settler')) bad(`${p.name}: alive with no cities or settlers`);
  }
  return out;
}
