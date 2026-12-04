// The national colour of the soundtrack. Each great power's music keeps the
// form and orchestra of its era, but borrows the modes, folk instruments,
// rhythms, ornaments and drums of its people: the further back in time, the
// more of them it borrows. Pure data; score.ts does the composing.

import type { Instrument, ModeName, Mood } from './score';

export type CultureId =
  | 'english'
  | 'french'
  | 'castilian'
  | 'portuguese'
  | 'imperial'
  | 'burgundian'
  | 'venetian'
  | 'nordic'
  | 'roman'
  | 'punic'
  | 'greek'
  | 'gallic'
  | 'brythonic'
  | 'germanic'
  | 'berber'
  | 'illyrian';

/** One drum stroke in a bar: beat, pitch (low = the deep stroke) and loudness. */
export type Stroke = [beat: number, midi: number, vel: number];

export type Ornament = 'grace' | 'cut' | 'trill' | 'turn';

export interface Culture {
  id: CultureId;
  /** what the music sounds like, in a phrase, for the realm screen */
  blurb: string;
  modes: Record<Mood, ModeName[]>;
  /** characteristic four-bar progressions, preferred over the stock ones */
  progressions?: Partial<Record<ModeName, number[][]>>;
  /** folk instruments for the tune: the first states the theme, the second brings it back */
  lead: [Instrument, Instrument];
  /** the tune of the middle section */
  counter: Instrument;
  /** broken chords */
  arp: Instrument;
  /** the bass line, if not the era's */
  bass?: Instrument;
  /** a held tonic and fifth: pipes, a drone string */
  drone?: Instrument;
  /** what leads the tune at war */
  war: Instrument;
  meters: number[];
  /** tempo relative to the era's */
  tempo: number;
  /** rhythm cells that give the tunes their accent, by meter; each sums to the bar */
  rhythms: Partial<Record<number, number[][]>>;
  /** how the tunes are decorated, and how often */
  ornament?: { kind: Ornament; chance: number };
  /** scale steps (1–6) a tune passes over, for a gapped, pentatonic sound */
  gaps?: Partial<Record<ModeName, number[]>>;
  /** the drum and its pattern for each meter */
  drums: { inst: Instrument; pattern: Partial<Record<number, Stroke[]>> };
}

// Gapped scales: the major pentatonic leaves out the fourth and seventh, the minor the second and sixth.
const PENTATONIC: Partial<Record<ModeName, number[]>> = { ionian: [3, 6], mixolydian: [3, 6], dorian: [1, 5], aeolian: [1, 5] };

const TABOR: Partial<Record<number, Stroke[]>> = {
  3: [[0, 50, 0.4], [2, 62, 0.2], [2.5, 62, 0.16]],
  4: [[0, 50, 0.4], [1.5, 62, 0.2], [2, 62, 0.25], [3, 62, 0.2]],
};

const BODHRAN: Partial<Record<number, Stroke[]>> = {
  3: [[0, 48, 0.38], [1, 64, 0.18], [1.5, 64, 0.14], [2, 64, 0.2]],
  4: [[0, 48, 0.38], [1, 64, 0.2], [2, 48, 0.3], [3, 64, 0.2], [3.5, 64, 0.15]],
};

export const CULTURES: Record<CultureId, Culture> = {
  english: {
    id: 'english',
    blurb: 'Recorder, lute and a consort of viols, in pavane and galliard time.',
    modes: { peace: ['ionian', 'dorian', 'mixolydian'], war: ['aeolian', 'dorian'] },
    progressions: { dorian: [[0, 6, 0, 4], [0, 3, 6, 4]] },
    lead: ['flute', 'strings'],
    counter: 'pluck',
    arp: 'pluck',
    war: 'flute', // fife and drum
    meters: [3, 4],
    tempo: 1,
    rhythms: { 3: [[2, 1], [1.5, 0.5, 1]], 4: [[1.5, 0.5, 1.5, 0.5], [3, 0.5, 0.5]] },
    ornament: { kind: 'grace', chance: 0.08 },
    drums: { inst: 'drum', pattern: TABOR },
  },
  french: {
    id: 'french',
    blurb: 'Oboes, strings and harpsichord at the court of Versailles: minuets and dotted overtures, all trills.',
    modes: { peace: ['ionian', 'aeolian'], war: ['aeolian', 'harmonicMinor'] },
    lead: ['shawm', 'strings'],
    counter: 'flute',
    arp: 'harpsichord',
    war: 'brass',
    meters: [3, 3, 4],
    tempo: 0.95,
    rhythms: { 3: [[1.5, 0.5, 1], [1, 0.5, 0.5, 1], [2, 1]], 4: [[1.5, 0.5, 1.5, 0.5], [0.75, 0.25, 0.75, 0.25, 2]] },
    ornament: { kind: 'trill', chance: 0.14 },
    drums: {
      inst: 'drum',
      pattern: { 3: [[0, 50, 0.35], [1, 62, 0.16], [2, 62, 0.16]], 4: [[0, 50, 0.35], [0.75, 62, 0.15], [1, 62, 0.2], [2, 50, 0.3], [3, 62, 0.2]] },
    },
  },
  castilian: {
    id: 'castilian',
    blurb: 'Guitar, dulzaina and castanets in the Phrygian mode, falling home through the Andalusian cadence.',
    modes: { peace: ['phrygianDominant', 'phrygian', 'aeolian'], war: ['phrygianDominant', 'phrygian'] },
    progressions: {
      phrygianDominant: [[3, 6, 1, 0], [0, 1, 0, 1], [3, 1, 0, 0], [0, 6, 1, 0]],
      phrygian: [[3, 2, 1, 0], [0, 1, 2, 1]],
      aeolian: [[0, 6, 5, 6]],
    },
    lead: ['guitar', 'strings'],
    counter: 'shawm',
    arp: 'guitar',
    war: 'brass',
    meters: [3, 4],
    tempo: 1.05,
    rhythms: { 3: [[0.5, 0.5, 0.5, 0.5, 1], [1, 1.5, 0.5]], 4: [[1.5, 1.5, 1], [0.5, 0.5, 1, 0.5, 0.5, 1]] },
    ornament: { kind: 'grace', chance: 0.15 },
    drums: {
      inst: 'castanets',
      pattern: {
        3: [[0, 90, 0.4], [0.5, 84, 0.18], [1, 90, 0.28], [2, 90, 0.32], [2.5, 84, 0.2]],
        4: [[0, 90, 0.4], [0.5, 84, 0.18], [1.5, 90, 0.3], [2, 84, 0.2], [3, 90, 0.32], [3.5, 84, 0.2]],
      },
    },
  },
  portuguese: {
    id: 'portuguese',
    blurb: "The guitarra's trembling strings over a nylon guitar and the square adufe drum: the saudade of the sea.",
    modes: { peace: ['aeolian', 'harmonicMinor', 'ionian'], war: ['aeolian', 'harmonicMinor'] },
    progressions: { aeolian: [[0, 3, 6, 2], [0, 5, 3, 4]] },
    lead: ['mandolin', 'strings'],
    counter: 'guitar',
    arp: 'guitar',
    war: 'horn',
    meters: [4, 3],
    tempo: 0.92,
    rhythms: { 4: [[1, 0.5, 0.5, 1, 1], [2, 1, 1]], 3: [[1, 0.5, 0.5, 1]] },
    ornament: { kind: 'grace', chance: 0.12 },
    drums: {
      inst: 'frameDrum',
      pattern: { 3: [[0, 48, 0.32], [1, 66, 0.16], [2, 66, 0.18]], 4: [[0, 48, 0.32], [1, 66, 0.18], [1.5, 66, 0.14], [2, 48, 0.26], [3, 66, 0.18]] },
    },
  },
  imperial: {
    id: 'imperial',
    blurb: 'Chorales for organ and Bohemian brass, a Ländler for the zither, and Landsknecht drums.',
    modes: { peace: ['ionian', 'mixolydian', 'dorian'], war: ['aeolian', 'dorian'] },
    lead: ['brass', 'organ'],
    counter: 'choir',
    arp: 'harp',
    war: 'brass',
    meters: [4, 3],
    tempo: 0.95,
    rhythms: { 4: [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2]], 3: [[2, 1], [1, 1, 1]] },
    drums: {
      inst: 'drum',
      pattern: { 3: [[0, 50, 0.4], [1, 62, 0.2], [1.5, 62, 0.15], [2, 62, 0.2]], 4: [[0, 50, 0.4], [1, 62, 0.2], [1.5, 62, 0.15], [2, 50, 0.3], [3, 62, 0.2], [3.5, 62, 0.15]] },
    },
  },
  burgundian: {
    id: 'burgundian',
    blurb: 'Shawms and sackbuts of the alta capella, the harp and voices, in a basse danse.',
    modes: { peace: ['dorian', 'mixolydian', 'lydian'], war: ['dorian', 'aeolian'] },
    lead: ['shawm', 'choir'],
    counter: 'brass',
    arp: 'harp',
    war: 'brass',
    meters: [3, 4],
    tempo: 0.95,
    rhythms: { 3: [[2, 1], [1, 2]], 4: [[3, 1], [2, 1, 1]] },
    ornament: { kind: 'grace', chance: 0.06 },
    drums: { inst: 'drum', pattern: TABOR },
  },
  venetian: {
    id: 'venetian',
    blurb: "Mandolins on the lagoon and the antiphonal brass of St Mark's, in a barcarolle's lilt.",
    modes: { peace: ['ionian', 'lydian', 'mixolydian'], war: ['aeolian', 'dorian'] },
    lead: ['mandolin', 'brass'],
    counter: 'brass',
    arp: 'harp',
    war: 'brass',
    meters: [3, 3, 4],
    tempo: 0.95,
    rhythms: { 3: [[2, 1], [1.5, 0.5, 1], [2, 0.5, 0.5]], 4: [[1.5, 0.5, 2]] },
    ornament: { kind: 'trill', chance: 0.08 },
    drums: {
      inst: 'frameDrum',
      pattern: { 3: [[0, 50, 0.28], [1, 82, 0.12], [2, 82, 0.15]], 4: [[0, 50, 0.28], [1, 82, 0.12], [2, 66, 0.16], [3, 82, 0.14]] },
    },
  },
  nordic: {
    id: 'nordic',
    blurb: 'Fiddle over open strings, the polska\'s lilt, the kantele and the call of the lur.',
    modes: { peace: ['dorian', 'lydian', 'aeolian'], war: ['aeolian', 'dorian'] },
    lead: ['fiddle', 'horn'],
    counter: 'flute',
    arp: 'harp',
    drone: 'fiddle',
    war: 'brass',
    meters: [3, 4],
    tempo: 0.95,
    rhythms: { 3: [[1.5, 0.5, 1], [0.5, 0.5, 1, 1]], 4: [[1, 1, 2], [1.5, 0.5, 2]] },
    ornament: { kind: 'grace', chance: 0.1 },
    drums: { inst: 'frameDrum', pattern: { 3: [[0, 46, 0.36], [2, 60, 0.15]], 4: [[0, 46, 0.36], [2, 46, 0.26]] } },
  },
  roman: {
    id: 'roman',
    blurb: "Cornu and tuba, the water organ and the lyre, to the legions' march.",
    modes: { peace: ['dorian', 'mixolydian', 'ionian'], war: ['dorian', 'phrygian'] },
    lead: ['brass', 'organ'],
    counter: 'shawm',
    arp: 'harp',
    war: 'brass',
    meters: [4],
    tempo: 1,
    rhythms: { 4: [[1, 1, 2], [2, 2], [1.5, 0.5, 2]], 3: [[2, 1]] },
    drums: {
      inst: 'drum',
      pattern: { 3: [[0, 50, 0.42], [1, 62, 0.22], [2, 62, 0.22]], 4: [[0, 50, 0.45], [1, 62, 0.25], [2, 50, 0.35], [3, 62, 0.25], [3.5, 62, 0.2]] },
    },
  },
  punic: {
    id: 'punic',
    blurb: 'Double pipes, the kinnor lyre and the tof drum, in the modes of the eastern Mediterranean.',
    modes: { peace: ['phrygianDominant', 'phrygian', 'harmonicMinor'], war: ['phrygianDominant', 'harmonicMinor'] },
    progressions: { phrygianDominant: [[0, 1, 0, 1], [0, 6, 1, 0], [3, 1, 0, 0]], phrygian: [[0, 1, 6, 0]] },
    lead: ['shawm', 'harp'],
    counter: 'oud',
    arp: 'oud',
    drone: 'bagpipe',
    war: 'brass',
    meters: [4],
    tempo: 1,
    rhythms: { 4: [[0.5, 0.5, 0.5, 0.5, 1, 1], [1.5, 1.5, 1]], 3: [[1, 0.5, 0.5, 1]] },
    ornament: { kind: 'grace', chance: 0.2 },
    drums: {
      inst: 'frameDrum',
      // maqsum: dum tek – tek dum – tek –
      pattern: { 3: [[0, 48, 0.38], [1, 66, 0.2], [2, 66, 0.2]], 4: [[0, 48, 0.4], [0.5, 66, 0.2], [1.5, 66, 0.24], [2, 48, 0.34], [3, 66, 0.24]] },
    },
  },
  greek: {
    id: 'greek',
    blurb: 'The aulos and the kithara in the old Greek harmoniai, often in limping five-beat time.',
    modes: { peace: ['phrygian', 'dorian', 'mixolydian'], war: ['phrygian', 'dorian'] },
    lead: ['shawm', 'harp'],
    counter: 'harp',
    arp: 'harp',
    drone: 'bagpipe',
    war: 'shawm', // the hoplites marched to the aulos
    meters: [5, 4],
    tempo: 1,
    rhythms: { 5: [[1, 1, 1, 2], [1.5, 0.5, 1, 1, 1]], 4: [[1, 1, 2]] },
    ornament: { kind: 'grace', chance: 0.08 },
    drums: {
      inst: 'frameDrum',
      pattern: {
        3: [[0, 48, 0.36], [1, 66, 0.18], [2, 66, 0.18]],
        4: [[0, 48, 0.38], [2, 66, 0.24], [3, 66, 0.2]],
        5: [[0, 48, 0.4], [1, 66, 0.18], [2, 66, 0.18], [3, 48, 0.3], [4, 66, 0.2]],
      },
    },
  },
  gallic: {
    id: 'gallic',
    blurb: 'Harp, whistle and pipes in gapped Celtic scales, with cuts and rolls; the carnyx calls to war.',
    modes: { peace: ['mixolydian', 'dorian', 'ionian'], war: ['dorian', 'aeolian'] },
    lead: ['flute', 'harp'],
    counter: 'fiddle',
    arp: 'harp',
    drone: 'bagpipe',
    war: 'brass',
    meters: [3, 4],
    tempo: 1.08,
    rhythms: { 3: [[1, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 1]], 4: [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 0.5, 0.5, 1]] },
    ornament: { kind: 'cut', chance: 0.15 },
    gaps: PENTATONIC,
    drums: { inst: 'frameDrum', pattern: BODHRAN },
  },
  brythonic: {
    id: 'brythonic',
    blurb: 'Harp and crwth over a drone, in snapped rhythms and gapped modes; the carnyx at war.',
    modes: { peace: ['dorian', 'aeolian', 'mixolydian'], war: ['aeolian', 'dorian'] },
    lead: ['harp', 'fiddle'],
    counter: 'flute',
    arp: 'harp',
    drone: 'bagpipe',
    war: 'brass',
    meters: [4, 3],
    tempo: 0.95,
    // the snap: a short note on the beat, then a long one
    rhythms: { 4: [[0.25, 0.75, 1, 2], [0.25, 0.75, 0.25, 0.75, 2]], 3: [[0.25, 0.75, 2], [1, 0.25, 0.75, 1]] },
    ornament: { kind: 'cut', chance: 0.12 },
    gaps: PENTATONIC,
    drums: { inst: 'frameDrum', pattern: BODHRAN },
  },
  germanic: {
    id: 'germanic',
    blurb: 'Bronze lur horns, the lyre and chant over a drone, to the beat of war drums.',
    modes: { peace: ['aeolian', 'dorian', 'mixolydian'], war: ['aeolian', 'phrygian'] },
    lead: ['brass', 'choir'],
    counter: 'flute',
    arp: 'harp',
    drone: 'cello',
    war: 'brass',
    meters: [4],
    tempo: 0.9,
    rhythms: { 4: [[2, 2], [3, 1], [1, 1, 2]], 3: [[2, 1]] },
    gaps: PENTATONIC,
    drums: { inst: 'drum', pattern: { 3: [[0, 45, 0.5], [2, 45, 0.3]], 4: [[0, 45, 0.5], [2, 45, 0.4], [3, 45, 0.25]] } },
  },
  berber: {
    id: 'berber',
    blurb: 'The gasba reed flute and the gimbri over the bendir, in desert modes, the tunes richly ornamented.',
    modes: { peace: ['phrygianDominant', 'harmonicMinor', 'dorian'], war: ['phrygianDominant', 'harmonicMinor'] },
    progressions: { phrygianDominant: [[0, 1, 0, 1], [0, 6, 1, 0]] },
    lead: ['flute', 'oud'],
    counter: 'oud',
    arp: 'oud',
    bass: 'oud',
    war: 'shawm', // the rhaita
    meters: [3, 4],
    tempo: 1.05,
    rhythms: { 3: [[1, 0.5, 1.5], [1.5, 1.5]], 4: [[1.5, 1.5, 1], [0.5, 1, 0.5, 2]] },
    ornament: { kind: 'grace', chance: 0.18 },
    drums: {
      inst: 'frameDrum',
      pattern: { 3: [[0, 48, 0.4], [1, 64, 0.2], [1.5, 48, 0.25], [2, 64, 0.2]], 4: [[0, 48, 0.4], [0.75, 64, 0.2], [1.5, 48, 0.3], [2, 64, 0.24], [3, 64, 0.2]] },
    },
  },
  illyrian: {
    id: 'illyrian',
    blurb: "The zurla and the lahuta over the gajda's drone, in limping five-beat time.",
    modes: { peace: ['aeolian', 'phrygian', 'harmonicMinor'], war: ['phrygian', 'harmonicMinor'] },
    lead: ['shawm', 'fiddle'],
    counter: 'flute',
    arp: 'pluck',
    drone: 'bagpipe',
    war: 'shawm',
    meters: [5, 4],
    tempo: 1.05,
    rhythms: { 5: [[1, 1, 1, 1, 1], [1.5, 0.5, 1, 1, 1]], 4: [[1.5, 0.5, 1, 1]] },
    ornament: { kind: 'grace', chance: 0.15 },
    drums: {
      inst: 'drum', // the tapan
      pattern: {
        3: [[0, 48, 0.42], [1, 62, 0.18], [2, 62, 0.2]],
        4: [[0, 48, 0.42], [1.5, 62, 0.2], [2, 48, 0.3], [3, 62, 0.2]],
        5: [[0, 48, 0.45], [1, 62, 0.18], [2, 62, 0.18], [3, 48, 0.35], [4, 62, 0.2]],
      },
    },
  },
};

export const CULTURE_IDS = Object.keys(CULTURES) as CultureId[];

/** The music of each great power. */
const BY_NATION: Record<string, CultureId> = {
  england: 'english',
  france: 'french',
  castile: 'castilian',
  portugal: 'portuguese',
  hre: 'imperial',
  burgundy: 'burgundian',
  venice: 'venetian',
  denmark: 'nordic',
  rome: 'roman',
  carthage: 'punic',
  syracuse: 'greek',
  arverni: 'gallic',
  iceni: 'brythonic',
  marcomanni: 'germanic',
  numidia: 'berber',
  illyria: 'illyrian',
};

/** The musical culture of a realm, if it has one of its own. */
export function cultureOf(nationId: string): CultureId | undefined {
  return BY_NATION[nationId];
}
