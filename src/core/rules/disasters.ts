// Natural disasters: plague, famine, floods, earthquakes, eruptions and storms at sea.
// How often they strike, and how hard, scales with the difficulty (DISASTER_SCALE).

import { BUILDINGS } from '../data/buildings';
import { DISASTER_GRACE_TURNS, DISASTER_SCALE, DisasterId, DISASTERS, VOLCANOES } from '../data/disasters';
import { TERRAIN } from '../data/terrain';
import { UNITS } from '../data/units';
import type { Game } from '../game';
import { distance, neighbors, tilesInRadius } from '../hex';
import { nearestLandTile, tileLonLat } from '../map/mapgen';
import type { City, Unit } from '../types';

/** What a disaster did, for the interface to show (drained like Game.blasts). */
export interface DisasterEvent {
  id: DisasterId;
  tile: number;
  /** realms it hit */
  players: number[];
  text: string;
}

/** The disasters that strike a city, in the order they are rolled. */
const CITY_DISASTERS: DisasterId[] = ['plague', 'famine', 'flood', 'earthquake'];
/** River land within this many tiles of a flooded city goes under water. */
const FLOOD_RADIUS = 2;
/** Units are hurt by disasters, but only eruptions and storms kill them. */
const MIN_HP = 1;

export function frequency(g: Game): number {
  return DISASTER_SCALE[g.s.difficulty].frequency;
}

export function severity(g: Game): number {
  return DISASTER_SCALE[g.s.difficulty].severity;
}

/** Earthquake country: Italy and the Balkans, and the far south of Iberia and North Africa. */
export function isSeismic(g: Game, tile: number): boolean {
  const [lon, lat] = tileLonLat(g.map, tile);
  return (lon >= 6 && lat < 46.5) || lat < 39.5;
}

function nearRiver(g: Game, tile: number): boolean {
  return g.map.tiles[tile].river || neighbors(g.map, tile).some((n) => g.map.tiles[n].river);
}

/** Chance per turn that `id` strikes `city` (0 where it can't). */
export function disasterChance(g: Game, id: DisasterId, city: City): number {
  const def = DISASTERS[id];
  let p = def.chance * frequency(g);
  switch (id) {
    case 'plague':
      p *= 0.5 + city.pop / 8;
      break;
    case 'famine':
      if (city.pop < 3) return 0;
      break;
    case 'flood':
      if (!nearRiver(g, city.tile)) return 0;
      break;
    case 'earthquake':
      if (!isSeismic(g, city.tile)) return 0;
      break;
    default:
      return 0;
  }
  for (const [b, k] of Object.entries(def.protection ?? {})) if (city.buildings.includes(b)) p *= k!;
  return p;
}

/** The volcano's tile on this map, or -1 if it is off the map. */
export function volcanoTile(g: Game, v: (typeof VOLCANOES)[number]): number {
  return nearestLandTile(g.map, v.lon, v.lat);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function hurt(g: Game, u: Unit, dmg: number, canKill: boolean): boolean {
  u.hp -= dmg;
  if (u.hp > 0 || !canKill) {
    u.hp = Math.max(MIN_HP, u.hp);
    return false;
  }
  g.removeUnit(u);
  g.player(u.owner).stats.unitsLost++;
  return true;
}

function shrink(city: City, lost: number): number {
  const before = city.pop;
  city.pop = Math.max(1, city.pop - lost);
  return before - city.pop;
}

function record(g: Game, id: DisasterId, tile: number, players: number[], text: string) {
  const ps = [...new Set(players)];
  g.log('disaster', `${DISASTERS[id].icon} ${text}`, ps, tile);
  g.disasters.push({ id, tile, players: ps, text });
}

/** Strike `city` with a disaster now. */
export function strikeCity(g: Game, id: DisasterId, city: City) {
  const sev = severity(g);
  const units = [...g.unitsAt(city.tile)];
  switch (id) {
    case 'plague': {
      const lost = shrink(city, Math.max(1, Math.round(city.pop * 0.2 * sev)));
      for (const u of units) hurt(g, u, Math.round(20 * sev), false);
      record(g, id, city.tile, [city.owner], `Plague in ${city.name}: ${plural(lost, 'citizen dies', 'citizens die')}, and it falls to size ${city.pop}.`);
      return;
    }
    case 'famine': {
      city.food = 0;
      shrink(city, Math.max(1, Math.round(1.2 * sev)));
      record(g, id, city.tile, [city.owner], `Famine in ${city.name}: the stores are empty, and it falls to size ${city.pop}.`);
      return;
    }
    case 'flood': {
      city.food = Math.floor(city.food / 2);
      const turns = Math.max(2, Math.round(4 * sev));
      const flooded = tilesInRadius(g.map, city.tile, FLOOD_RADIUS).filter((t) => g.map.tiles[t].river && !TERRAIN[g.map.tiles[t].t].water && t !== city.tile);
      const owners = [city.owner];
      for (const t of flooded) {
        g.map.tiles[t].hazard = { kind: 'flood', turns };
        for (const u of [...g.unitsAt(t)]) {
          hurt(g, u, Math.round(25 * sev), false);
          owners.push(u.owner);
        }
      }
      record(g, id, city.tile, owners, `The river floods around ${city.name}: ${plural(flooded.length, 'tile', 'tiles')} under water for ${turns} turns, and half the stored food is lost.`);
      return;
    }
    case 'earthquake': {
      const ordinary = (b: string) => !BUILDINGS[b].wonder && !BUILDINGS[b].project;
      const lost: string[] = [];
      for (const wall of ['castle', 'walls']) {
        if (city.buildings.includes(wall)) {
          lost.push(wall);
          break;
        }
      }
      const others = city.buildings.filter((b) => ordinary(b) && !lost.includes(b));
      for (let n = Math.floor(sev + g.rng.next()); n > 0 && others.length; n--) lost.push(others.splice(g.rng.int(0, others.length - 1), 1)[0]);
      city.buildings = city.buildings.filter((b) => !lost.includes(b));
      const dead = shrink(city, Math.round(city.pop * 0.1 * sev));
      for (const u of units) hurt(g, u, Math.round(30 * sev), false);
      const what = lost.length ? `the ${lost.map((b) => BUILDINGS[b].name).join(' and the ')} ${lost.length === 1 ? 'falls' : 'fall'}` : 'the buildings hold';
      record(g, id, city.tile, [city.owner], `An earthquake shakes ${city.name}: ${what}${dead ? `, and it falls to size ${city.pop}` : ''}.`);
      return;
    }
  }
}

/** A volcano erupts now. */
export function erupt(g: Game, v: (typeof VOLCANOES)[number]) {
  const center = volcanoTile(g, v);
  if (center < 0) return;
  const sev = severity(g);
  const turns = Math.round(10 * sev);
  const hit: number[] = [];
  let killed = 0;
  for (const t of tilesInRadius(g.map, center, 2)) {
    const tile = g.map.tiles[t];
    const d = distance(g.map, t, center);
    if (d <= 1 && !TERRAIN[tile.t].water) {
      tile.hazard = { kind: 'ash', turns };
      if (tile.owner >= 0) hit.push(tile.owner);
      for (const u of [...g.unitsAt(t)]) {
        hit.push(u.owner);
        hurt(g, u, Infinity, true);
        killed++;
      }
    }
    const city = g.cityAt(t);
    if (city) {
      hit.push(city.owner);
      shrink(city, Math.round(city.pop * (d <= 1 ? 0.3 : 0.15) * sev));
      if (d <= 1) city.food = 0;
    }
  }
  const cities = tilesInRadius(g.map, center, 2)
    .map((t) => g.cityAt(t))
    .filter((c): c is City => !!c);
  const parts = [`the land around it lies under ash for ${turns} turns`];
  if (killed) parts.push(`${plural(killed, 'unit is', 'units are')} buried`);
  if (cities.length) parts.push(`${cities.map((c) => `${c.name} falls to size ${c.pop}`).join(', ')}`);
  record(g, 'eruption', center, hit, `${v.name} erupts: ${parts.join('; ')}.`);
}

/** A storm strikes a unit at sea now. */
export function storm(g: Game, u: Unit) {
  const dmg = Math.round((30 + 30 * g.rng.next()) * severity(g));
  const who = `${g.player(u.owner).adjective} ${UNITS[u.type].name}`;
  const tile = u.tile;
  const sank = hurt(g, u, dmg, true);
  record(g, 'storm', tile, [u.owner], sank ? `A storm at sea sinks a ${who}.` : `A storm at sea batters a ${who} (−${dmg} HP).`);
}

/** Roll this turn's disasters: at most one per city, then the volcanoes, then the seas. */
export function rollDisasters(g: Game) {
  if (g.s.turn < DISASTER_GRACE_TURNS) return;
  for (const city of [...g.s.cities]) {
    let r = g.rng.next();
    for (const id of CITY_DISASTERS) {
      const p = disasterChance(g, id, city);
      if (r < p) {
        strikeCity(g, id, city);
        break;
      }
      r -= p;
    }
  }
  for (const v of VOLCANOES) if (g.rng.chance(DISASTERS.eruption.chance * frequency(g))) erupt(g, v);
  const atSea = g.s.units.filter((u) => TERRAIN[g.map.tiles[u.tile].t].water);
  for (const u of atSea) {
    const ocean = g.map.tiles[u.tile].t === 'ocean' ? 2 : 1;
    if (g.unit(u.id) && g.rng.chance(DISASTERS.storm.chance * frequency(g) * ocean)) storm(g, u);
  }
}

/** Floods drain and ash clears, a turn at a time. */
export function decayHazards(g: Game) {
  for (const t of g.map.tiles) {
    if (!t.hazard) continue;
    if (--t.hazard.turns <= 0) delete t.hazard;
  }
}
