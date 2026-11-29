// Natural disasters: what each one is, where it can strike and what guards against it.
// The rules that roll and apply them are in rules/disasters.ts.

import type { Difficulty } from '../types';

export type DisasterId = 'plague' | 'famine' | 'flood' | 'earthquake' | 'eruption' | 'storm';

export interface DisasterDef {
  id: DisasterId;
  name: string;
  /** a one-glyph mark for the log, toasts and guide */
  icon: string;
  /** chance per turn on Normal, for each city (each volcano for eruptions, each unit at sea for storms) */
  chance: number;
  where: string;
  effect: string;
  /** buildings that make it rarer, and by how much (0.5 = half as likely) */
  protection?: Partial<Record<string, number>>;
}

export const DISASTER_LIST: DisasterDef[] = [
  {
    id: 'plague',
    name: 'Plague',
    icon: '☠',
    chance: 0.003,
    where: 'Any city, more often the larger it is (twice as often at size 12 as at size 4).',
    effect: 'A fifth of the people die, and units in the city are weakened.',
    protection: { aqueduct: 0.5, hospital: 0.25 },
  },
  {
    id: 'famine',
    name: 'Famine',
    icon: '🌾',
    chance: 0.002,
    where: 'Cities of size 3 or more.',
    effect: 'The stored food is lost and the city shrinks by 1 (2 on Hard).',
    protection: { granary: 0.5, supermarket: 0.5 },
  },
  {
    id: 'flood',
    name: 'Flood',
    icon: '🌊',
    chance: 0.004,
    where: 'Cities on or beside a river.',
    effect: 'Half the stored food is lost. River land within 2 tiles floods and grows no food for a few turns; units there are hurt.',
  },
  {
    id: 'earthquake',
    name: 'Earthquake',
    icon: '⚡',
    chance: 0.003,
    where: 'The seismic south: Italy, the Balkans, southern Iberia and North Africa.',
    effect: 'Walls or a castle fall first, then other buildings (never wonders). Some people die, and units in the city are hurt.',
  },
  {
    id: 'eruption',
    name: 'Volcanic eruption',
    icon: '🌋',
    chance: 0.012,
    where: 'Vesuvius and Etna.',
    effect: 'Units on land within 1 tile die, and that land lies under ash, yielding nothing, for several turns. Cities within 2 tiles lose people.',
  },
  {
    id: 'storm',
    name: 'Storm at sea',
    icon: '⛈',
    chance: 0.008,
    where: 'Units at sea, twice as often on the open ocean.',
    effect: 'The unit is battered, and sinks if it was already weak.',
  },
];

export const DISASTERS = Object.fromEntries(DISASTER_LIST.map((d) => [d.id, d])) as Record<DisasterId, DisasterDef>;

/** How often disasters strike, and how hard, at each difficulty. */
export const DISASTER_SCALE: Record<Difficulty, { frequency: number; severity: number }> = {
  easy: { frequency: 0.5, severity: 0.6 },
  normal: { frequency: 1, severity: 1 },
  hard: { frequency: 1.6, severity: 1.4 },
};

/** No disasters in the first turns, while realms find their feet. */
export const DISASTER_GRACE_TURNS = 20;

export const VOLCANOES = [
  { name: 'Vesuvius', lon: 14.43, lat: 40.82 },
  { name: 'Etna', lon: 14.99, lat: 37.75 },
];
