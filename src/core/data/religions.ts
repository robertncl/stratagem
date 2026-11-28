// The faiths of the map. Every city follows one; the faith it follows adds
// a yield bonus, and a city whose faith differs from its owner's state
// religion is restless (see rules/religion.ts).

export type ReligionId = 'catholic' | 'islam' | 'protestant' | 'hellenic' | 'punic' | 'druidic' | 'germanic';

export interface ReligionEffects {
  culture?: number;
  sci?: number;
  gold?: number;
  food?: number;
  prod?: number;
}

export interface ReligionDef {
  id: ReligionId;
  name: string;
  adjective: string;
  /** banner colour on the map and in panels */
  color: string;
  /** independent state whose capital is the holy city at the start, if any */
  holyCityOf?: string;
  /** tech whose first discoverer founds this faith in their capital */
  foundedBy?: string;
  /** in a classical game: the founding tech, for faiths that exist from the start in a medieval one */
  classicalFoundedBy?: string;
  /** the log line when a tech founds it: {city}, {realm} and {faith} are filled in */
  founding?: string;
  /** a faith of antiquity: exists only in games that start in the classical era (see era.ts) */
  classical?: boolean;
  effects: ReligionEffects;
  effectText: string;
}

const list: ReligionDef[] = [
  {
    id: 'catholic', name: 'Catholicism', adjective: 'Catholic', color: '#e3c25a', holyCityOf: 'papal',
    classicalFoundedBy: 'monotheism', founding: 'Christianity takes root in {city}: {realm} founds the Catholic Church.',
    effects: { culture: 2 }, effectText: '+2 culture',
  },
  {
    id: 'islam', name: 'Islam', adjective: 'Muslim', color: '#3f9f6a', holyCityOf: 'hafsid',
    classicalFoundedBy: 'theology', founding: 'Islam is proclaimed in {city}, and {realm} embraces the new faith.',
    effects: { sci: 2 }, effectText: '+2 science',
  },
  {
    id: 'protestant', name: 'Protestantism', adjective: 'Protestant', color: '#7f9fe0', foundedBy: 'printingPress',
    founding: 'The Reformation begins in {city}: {realm} breaks with Rome and founds {faith}.',
    effects: { gold: 2 }, effectText: '+2 gold',
  },
  // The faiths of antiquity, in classical games. Their holy cities are those of independent peoples.
  {
    id: 'hellenic', name: 'Hellenism', adjective: 'Hellenic', color: '#ddd5c2', holyCityOf: 'cumae', classical: true,
    effects: { sci: 1, culture: 1 }, effectText: '+1 science, +1 culture',
  },
  {
    id: 'punic', name: 'Punic Faith', adjective: 'Punic', color: '#c8735e', holyCityOf: 'gadir', classical: true,
    effects: { gold: 2 }, effectText: '+2 gold',
  },
  {
    id: 'druidic', name: 'Druidism', adjective: 'Druidic', color: '#9cbf5a', holyCityOf: 'carnutes', classical: true,
    effects: { food: 1, culture: 1 }, effectText: '+1 food, +1 culture',
  },
  {
    id: 'germanic', name: 'Germanic Paganism', adjective: 'Germanic', color: '#c9a27a', holyCityOf: 'suiones', classical: true,
    effects: { prod: 1, culture: 1 }, effectText: '+1 production, +1 culture',
  },
];

export const RELIGIONS: Record<ReligionId, ReligionDef> = Object.fromEntries(list.map((r) => [r.id, r])) as Record<ReligionId, ReligionDef>;
export const RELIGION_LIST = list;

/** Holy cities: extra yields and extra pressure; they never convert. */
export const HOLY_CITY = { gold: 3, culture: 2, pressure: 3 };
/** Production lost in a city that does not share its owner's state religion. */
export const DISSENT_PROD_PCT = 0.2;
/** Extra turns of unrest when a city is captured by a realm of another faith. */
export const DISSENT_UNREST = 2;
