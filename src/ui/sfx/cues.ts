// Which sound effect goes with which unit, action and log entry. Pure logic, no audio: see synth.ts.

import type { DisasterId } from '../../core/data/disasters';
import { UNITS } from '../../core/data/units';
import type { LogEntry } from '../../core/types';

export type SfxId =
  // interface
  | 'click'
  | 'select'
  | 'error'
  | 'build'
  | 'buy'
  | 'research'
  | 'turn'
  | 'fortify'
  | 'sleep'
  // movement
  | 'march'
  | 'gallop'
  | 'engine'
  | 'oars'
  // weapons
  | 'sword'
  | 'arrow'
  | 'catapult'
  | 'musket'
  | 'cannon'
  | 'machineGun'
  | 'rockets'
  // outcomes and events
  | 'kill'
  | 'lost'
  | 'found'
  | 'trained'
  | 'built'
  | 'capture'
  | 'cityLost'
  | 'tech'
  | 'wonder'
  | 'war'
  | 'peace'
  | 'religion'
  | 'nuke'
  | 'intercept'
  | 'victory'
  | 'defeat'
  // natural disasters
  | 'plague'
  | 'famine'
  | 'flood'
  | 'quake'
  | 'eruption'
  | 'storm';

const DISASTER_SOUNDS: Record<DisasterId, SfxId> = {
  plague: 'plague',
  famine: 'famine',
  flood: 'flood',
  earthquake: 'quake',
  eruption: 'eruption',
  storm: 'storm',
};

/** The sound of a natural disaster. */
export function disasterSound(id: DisasterId): SfxId {
  return DISASTER_SOUNDS[id];
}

const ENGINES = new Set(['tank', 'modernArmor', 'mechInfantry', 'rocketArtillery']);

/** The sound of a unit on the move. */
export function moveSound(unitType: string, onWater = false): SfxId {
  if (onWater) return 'oars';
  if (ENGINES.has(unitType)) return 'engine';
  return UNITS[unitType]?.cls === 'mounted' ? 'gallop' : 'march';
}

const WEAPONS: Record<string, SfxId> = {
  archer: 'arrow',
  crossbowman: 'arrow',
  catapult: 'catapult',
  trebuchet: 'catapult',
  musketeer: 'musket',
  cuirassier: 'musket',
  rifleman: 'musket',
  infantry: 'musket',
  mechInfantry: 'machineGun',
  cannon: 'cannon',
  artillery: 'cannon',
  tank: 'cannon',
  modernArmor: 'cannon',
  gatlingGun: 'machineGun',
  machineGun: 'machineGun',
  rocketArtillery: 'rockets',
};

/** The sound of a unit attacking: blades until gunpowder, then guns. */
export function attackSound(unitType: string): SfxId {
  return WEAPONS[unitType] ?? 'sword';
}

export interface Cue {
  id: SfxId;
  /** higher plays first when a turn brings many events */
  priority: number;
}

export interface CueContext {
  me: number;
  isMinor: (pid: number) => boolean;
  /** the human realm fights with guns */
  gunpowder: boolean;
}

/**
 * The sound for an event that happened during the other realms' turns, or null when it
 * doesn't concern the player enough to be heard. Nuclear strikes and natural disasters
 * are not handled here: the app plays them from Game.blasts and Game.disasters.
 */
export function cueForLog(e: LogEntry, ctx: CueContext): Cue | null {
  const mine = e.players.includes(ctx.me);
  const t = e.text;
  switch (e.kind) {
    case 'combat': {
      if (!mine) return null;
      if (t.includes(' capture a ')) return { id: e.players[0] === ctx.me ? 'kill' : 'lost', priority: 3 };
      // "A repels and destroys B": the attacker (first player) died; "A destroys B": the defender did
      const died = t.includes(' repels and destroys ') ? e.players[0] : t.includes(' destroys ') ? e.players[1] : -1;
      if (died === ctx.me) return { id: 'lost', priority: 3 };
      if (died >= 0) return { id: 'kill', priority: 3 };
      return { id: ctx.gunpowder ? 'musket' : 'sword', priority: 2 };
    }
    case 'city':
      if (!mine) return null;
      if (t.includes(' captures ')) return { id: e.players[0] === ctx.me ? 'capture' : 'cityLost', priority: 9 };
      if (t.includes(' trains a new ')) return { id: 'trained', priority: 1 };
      if (t.includes(' completes the ')) return { id: 'built', priority: 1 };
      if (t.includes(' is starving ')) return { id: 'error', priority: 1 };
      return null;
    case 'war':
      if (!mine) return null;
      if (t.includes(' has been destroyed by ')) return { id: e.players[0] === ctx.me ? 'defeat' : 'capture', priority: 9 };
      return { id: 'war', priority: 8 };
    case 'peace':
      return mine ? { id: 'peace', priority: 6 } : null;
    case 'tech':
      return mine ? { id: 'tech', priority: 5 } : null;
    case 'wonder':
      return mine ? { id: 'wonder', priority: 7 } : null;
    case 'victory':
      return { id: 'wonder', priority: 7 };
    case 'religion':
      return mine || e.players.length === 0 ? { id: 'religion', priority: 4 } : null;
    case 'info':
      return mine && t.includes(' deserts') ? { id: 'lost', priority: 2 } : null;
  }
  return null;
}

/** The few sounds worth playing after a turn: the most important events, each sound once. */
export function turnCues(entries: LogEntry[], ctx: CueContext, max = 3): SfxId[] {
  const best = new Map<SfxId, number>();
  for (const e of entries) {
    const c = cueForLog(e, ctx);
    if (c && (best.get(c.id) ?? -1) < c.priority) best.set(c.id, c.priority);
  }
  return [...best.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([id]) => id);
}
