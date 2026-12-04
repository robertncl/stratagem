// The soundtrack's composer: pure logic, no audio. Each piece is written on the
// spot from a seed, in the style of the player's era and the culture of their
// realm (cultures.ts), as a list of notes for the synthesized orchestra in
// instruments.ts to play.
//
// A piece has a short introduction, a theme (A), a contrasting middle (B), the
// theme again more fully scored (A'), and a coda on the home chord. Melodies
// are built from a two-bar motif that is repeated and answered, so they can be
// remembered; harmony moves through a stock progression for the mode.

import { Rng } from '../../core/rng';
import { CULTURE_IDS, CULTURES, Culture, CultureId, Stroke } from './cultures';

export type StyleId = 'theme' | 'antiquity' | 'medieval' | 'renaissance' | 'industrial' | 'modern' | 'space';
export type Mood = 'peace' | 'war';
export type Instrument =
  | 'strings'
  | 'cello'
  | 'choir'
  | 'flute'
  | 'pluck'
  | 'harpsichord'
  | 'piano'
  | 'horn'
  | 'bell'
  | 'timpani'
  | 'drum'
  // folk instruments, for the music of each realm
  | 'bagpipe'
  | 'shawm'
  | 'guitar'
  | 'oud'
  | 'harp'
  | 'organ'
  | 'brass'
  | 'mandolin'
  | 'fiddle'
  | 'castanets'
  | 'frameDrum';
export type ModeName = 'ionian' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'aeolian' | 'harmonicMinor' | 'phrygianDominant';

/** Instruments without a pitch: their `midi` only colours the sound. */
export const PERCUSSION: ReadonlySet<Instrument> = new Set(['drum', 'castanets', 'frameDrum']);

export interface NoteEvent {
  /** start, in beats from the beginning of the piece */
  t: number;
  /** length in beats */
  dur: number;
  inst: Instrument;
  midi: number;
  /** loudness, 0–1 */
  vel: number;
  /** the tune itself, rather than the accompaniment */
  lead?: boolean;
}

export interface Piece {
  style: StyleId;
  mood: Mood;
  bpm: number;
  /** beats to a bar */
  meter: number;
  /** total length in beats */
  beats: number;
  /** MIDI note of the home pitch */
  tonic: number;
  mode: ModeName;
  /** the realm's music it borrows from, if any */
  culture?: CultureId;
  /** sorted by start */
  notes: NoteEvent[];
}

export const MODES: Record<ModeName, readonly number[]> = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  // the flamenco and Levantine scale: Phrygian with a major third
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
};

/** Four-bar chord progressions for each mode, as scale degrees (0 = home). */
const PROGRESSIONS: Record<ModeName, number[][]> = {
  ionian: [
    [0, 4, 5, 3],
    [0, 3, 4, 0],
    [0, 5, 3, 4],
    [0, 3, 0, 4],
    [5, 3, 0, 4],
    [0, 2, 3, 4],
  ],
  dorian: [
    [0, 3, 0, 3],
    [0, 6, 3, 0],
    [0, 3, 6, 0],
    [0, 2, 3, 0],
  ],
  phrygian: [
    [0, 1, 0, 6],
    [0, 1, 6, 0],
    [0, 6, 5, 1],
  ],
  lydian: [
    [0, 1, 0, 1],
    [0, 1, 4, 0],
    [0, 4, 1, 0],
    [5, 1, 0, 4],
  ],
  mixolydian: [
    [0, 6, 3, 0],
    [0, 3, 6, 0],
    [0, 6, 0, 3],
  ],
  aeolian: [
    [0, 5, 2, 6],
    [0, 3, 4, 0],
    [0, 6, 5, 6],
    [0, 3, 6, 2],
    [0, 5, 3, 4],
  ],
  harmonicMinor: [
    [0, 3, 4, 0],
    [0, 5, 3, 4],
    [0, 3, 5, 4],
  ],
  phrygianDominant: [
    [0, 1, 0, 1],
    [0, 1, 6, 0],
    [3, 6, 1, 0],
  ],
};

/** The chord a phrase pauses on before the theme comes home: the dominant, or where that is diminished, the chord a step from home. */
const HALF: Record<ModeName, number> = { ionian: 4, dorian: 4, phrygian: 6, lydian: 4, mixolydian: 4, aeolian: 4, harmonicMinor: 4, phrygianDominant: 1 };

/** Bar rhythms, in beats; each sums to the bar's length. */
const RHYTHMS: Record<number, number[][]> = {
  4: [[4], [2, 2], [3, 1], [1, 1, 2], [2, 1, 1], [1.5, 0.5, 2], [1, 1, 1, 1], [1, 0.5, 0.5, 2], [1.5, 0.5, 1, 1], [0.5, 0.5, 1, 2], [1, 1, 1, 0.5, 0.5]],
  3: [[3], [2, 1], [1, 2], [1, 1, 1], [1.5, 0.5, 1], [1, 0.5, 0.5, 1], [0.5, 0.5, 1, 1]],
  // five beats, grouped three and two
  5: [[3, 2], [2, 1, 2], [1, 1, 1, 2], [1.5, 0.5, 1, 2], [3, 1, 1], [1, 1, 1, 1, 1], [2, 1, 1, 1], [1, 0.5, 0.5, 1, 2]],
};

/** Where the strong beats of a bar fall. */
const STRONG: Record<number, number[]> = { 3: [0], 4: [0, 2], 5: [0, 3] };

interface Style {
  modes: Record<Mood, ModeName[]>;
  tempo: Record<Mood, [number, number]>;
  meters: number[];
  /** lead instruments: the first plays the theme, the second its return */
  lead: Instrument[];
  /** lead of the middle section */
  counter: Instrument;
  pad: Instrument[];
  /** broken chords: instrument and notes per beat */
  arp?: { inst: Instrument; rate: number };
  bass: Instrument;
  /** a held fifth under everything, as of a hurdy-gurdy or pipes */
  drone?: boolean;
  /** percussion in peacetime; war always has drums */
  perc?: Instrument;
  /** chance of a seventh in a chord, and of an added ninth */
  sevenths: number;
  ninths: number;
  /** 0 calm (long notes) to 1 busy (short notes) */
  busy: number;
  /** semitones above the default register for the tune */
  lift?: number;
}

const STYLES: Record<StyleId, Style> = {
  theme: {
    modes: { peace: ['ionian', 'mixolydian'], war: ['aeolian'] },
    tempo: { peace: [64, 70], war: [72, 78] },
    meters: [4],
    lead: ['horn', 'strings'],
    counter: 'flute',
    pad: ['strings', 'choir'],
    arp: { inst: 'pluck', rate: 2 },
    bass: 'cello',
    perc: 'timpani',
    sevenths: 0.1,
    ninths: 0,
    busy: 0.35,
  },
  antiquity: {
    modes: { peace: ['dorian', 'phrygian', 'mixolydian'], war: ['phrygian', 'harmonicMinor'] },
    tempo: { peace: [62, 74], war: [78, 90] },
    meters: [4, 3],
    lead: ['flute', 'flute'],
    counter: 'pluck',
    pad: ['choir'],
    arp: { inst: 'pluck', rate: 1 },
    bass: 'cello',
    drone: true,
    perc: 'drum',
    sevenths: 0,
    ninths: 0,
    busy: 0.4,
  },
  medieval: {
    modes: { peace: ['dorian', 'mixolydian', 'aeolian'], war: ['aeolian', 'dorian'] },
    tempo: { peace: [76, 96], war: [92, 104] },
    meters: [3, 4],
    lead: ['flute', 'strings'],
    counter: 'pluck',
    pad: ['choir', 'strings'],
    arp: { inst: 'pluck', rate: 2 },
    bass: 'cello',
    drone: true,
    perc: 'drum',
    sevenths: 0,
    ninths: 0,
    busy: 0.6,
  },
  renaissance: {
    modes: { peace: ['ionian', 'aeolian', 'dorian'], war: ['aeolian', 'harmonicMinor'] },
    tempo: { peace: [80, 98], war: [92, 106] },
    meters: [4, 3],
    lead: ['strings', 'flute'],
    counter: 'horn',
    pad: ['strings'],
    arp: { inst: 'harpsichord', rate: 2 },
    bass: 'cello',
    sevenths: 0.1,
    ninths: 0,
    busy: 0.6,
  },
  industrial: {
    modes: { peace: ['ionian', 'aeolian'], war: ['harmonicMinor', 'aeolian'] },
    tempo: { peace: [66, 82], war: [84, 96] },
    meters: [4, 3],
    lead: ['strings', 'horn'],
    counter: 'flute',
    pad: ['strings'],
    arp: { inst: 'piano', rate: 2 },
    bass: 'cello',
    sevenths: 0.3,
    ninths: 0.1,
    busy: 0.45,
  },
  modern: {
    modes: { peace: ['lydian', 'ionian', 'aeolian'], war: ['aeolian', 'phrygian'] },
    tempo: { peace: [70, 90], war: [92, 108] },
    meters: [4],
    lead: ['piano', 'strings'],
    counter: 'flute',
    pad: ['strings'],
    arp: { inst: 'piano', rate: 2 },
    bass: 'cello',
    sevenths: 0.4,
    ninths: 0.3,
    busy: 0.5,
  },
  space: {
    modes: { peace: ['lydian', 'ionian'], war: ['aeolian', 'phrygian'] },
    tempo: { peace: [56, 66], war: [76, 88] },
    meters: [4],
    lead: ['bell', 'piano'],
    counter: 'choir',
    pad: ['strings', 'choir'],
    arp: { inst: 'bell', rate: 1 },
    bass: 'cello',
    sevenths: 0.4,
    ninths: 0.5,
    busy: 0.2,
    lift: 5,
  },
};

export const STYLE_IDS = Object.keys(STYLES) as StyleId[];

/** How much of a realm's folk music each era borrows, 0–1: ancient music is all folk, the Space Age a hint. */
const FOLK: Record<StyleId, number> = { theme: 0.6, antiquity: 1, medieval: 0.9, renaissance: 0.7, industrial: 0.5, modern: 0.4, space: 0.25 };

/** The music of an era (an index into ERA_NAMES: 1 Ancient … 11 Space Age). */
export function styleForEra(era: number): StyleId {
  if (era <= 2) return 'antiquity';
  if (era === 3) return 'medieval';
  if (era <= 6) return 'renaissance';
  if (era === 7) return 'industrial';
  if (era <= 9) return 'modern';
  return 'space';
}

/** Where each instrument's tunes sit, as scale steps above the home note in the bass octave. */
const LEAD_RANGE: Record<Instrument, [number, number]> = {
  flute: [11, 22],
  strings: [8, 19],
  horn: [5, 14],
  piano: [9, 20],
  pluck: [7, 18],
  harpsichord: [9, 20],
  choir: [7, 15],
  bell: [12, 22],
  cello: [0, 9],
  timpani: [-7, -3],
  drum: [0, 0],
  bagpipe: [9, 17],
  shawm: [9, 19],
  guitar: [7, 18],
  oud: [6, 16],
  harp: [8, 20],
  organ: [7, 18],
  brass: [5, 14],
  mandolin: [9, 20],
  fiddle: [9, 19],
  castanets: [0, 0],
  frameDrum: [0, 0],
};

/** Pitch of a scale step: step 0 is the tonic; seven steps make an octave. */
export function stepToMidi(tonic: number, mode: ModeName, step: number): number {
  const scale = MODES[mode];
  const oct = Math.floor(step / 7);
  return tonic + 12 * oct + scale[((step % 7) + 7) % 7];
}

/** Whether a MIDI note is in the piece's scale. */
export function inScale(piece: Pick<Piece, 'tonic' | 'mode'>, midi: number): boolean {
  return MODES[piece.mode].includes((((midi - piece.tonic) % 12) + 12) % 12);
}

/** Scale steps of a chord on `degree`. */
function chordSteps(degree: number, seventh: boolean, ninth: boolean): number[] {
  const out = [degree, degree + 2, degree + 4];
  if (seventh) out.push(degree + 6);
  if (ninth) out.push(degree + 8);
  return out;
}

/** The chord tone nearest to `step` (ties go up). */
function nearestChordTone(step: number, chord: number[]): number {
  let best = step;
  let bestD = Infinity;
  for (let s = step - 4; s <= step + 4; s++) {
    if (!chord.some((c) => (((s - c) % 7) + 7) % 7 === 0)) continue;
    const d = Math.abs(s - step) - (s > step ? 0.1 : 0);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const mod7 = (s: number) => ((s % 7) + 7) % 7;

/** A rhythm for one bar, biased to long notes when `busy` is low; `extra` cells (a culture's) are favoured by `extraWeight`. */
function pickRhythm(rng: Rng, meter: number, busy: number, ending = false, extra: number[][] = [], extraWeight = 1): number[] {
  const all = extra.length ? [...RHYTHMS[meter], ...extra] : RHYTHMS[meter];
  const fits = (r: number[]) => !ending || r[r.length - 1] >= Math.min(2, meter - 1);
  const pool = all.filter(fits);
  const weights = pool.map((r) => {
    const n = r.length / meter;
    return Math.exp(-Math.abs(n - (0.3 + busy * 0.9)) * 3) * (extra.includes(r) ? extraWeight : 1);
  });
  let x = rng.next() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < pool.length; i++) {
    x -= weights[i];
    if (x <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

interface Phrase {
  /** per note: start (beats from phrase start), length, scale step */
  notes: { t: number; dur: number; step: number }[];
}

/** How a culture shapes its tunes. */
interface Accent {
  /** rhythm cells of the culture for this meter, and how strongly they are preferred */
  cells: number[][];
  weight: number;
  /** scale-step classes the tune passes over */
  gaps: number[];
}

const PLAIN: Accent = { cells: [], weight: 1, gaps: [] };

/**
 * A four-bar phrase over `chords` (one per bar): a two-bar motif, the motif
 * again, and an ending bar that comes to rest on `cadence` (a scale step
 * class, 0 = tonic) if given.
 */
function writePhrase(rng: Rng, meter: number, busy: number, chords: number[][], range: [number, number], start: number, motif?: number[][], cadence?: number, accent: Accent = PLAIN): { phrase: Phrase; motif: number[][]; end: number } {
  const pick = (ending = false) => pickRhythm(rng, meter, busy, ending, accent.cells, accent.weight);
  const bars = motif ?? [pick(), pick(true)];
  const rhythm = [bars[0], bars[1], bars[0], pick(true)];
  const strongBeats = STRONG[meter] ?? [0];
  const notes: Phrase['notes'] = [];
  let step = start;
  let lastMove = 0;
  for (let bar = 0; bar < 4; bar++) {
    let t = 0;
    const chord = chords[bar];
    rhythm[bar].forEach((dur, i) => {
      const strong = strongBeats.includes(t);
      const last = bar === 3 && i === rhythm[bar].length - 1;
      if (last && cadence !== undefined) {
        // land on the cadence note nearest to where the tune is
        let best = Infinity;
        for (let s = step - 6; s <= step + 6; s++) if (mod7(s - cadence) === 0 && Math.abs(s - step) < Math.abs(best - step)) best = s;
        step = best;
      } else if (strong || dur >= 2) {
        step = nearestChordTone(step + (rng.chance(0.5) ? rng.int(-2, 2) : 0), chord);
      } else {
        // after a leap, step back the other way
        const r = rng.next();
        const move = Math.abs(lastMove) >= 2 ? -Math.sign(lastMove) : r < 0.7 ? (rng.chance(0.5) ? 1 : -1) : r < 0.9 ? rng.pick([-3, -2, 2, 3]) : 0;
        step += move;
      }
      // keep inside the range, folding back an octave if needed
      if (step < range[0]) step += step + 7 <= range[1] ? 7 : range[0] - step;
      if (step > range[1]) step -= step - 7 >= range[0] ? 7 : step - range[1];
      // a gapped scale: step over the missing notes, on the way the tune is going
      if (!last && accent.gaps.includes(mod7(step))) {
        const dir = lastMove < 0 ? -1 : 1;
        step += accent.gaps.includes(mod7(step + dir)) ? -dir : dir;
      }
      lastMove = step - (notes.length ? notes[notes.length - 1].step : step);
      notes.push({ t: bar * meter + t, dur, step });
      t += dur;
    });
  }
  return { phrase: { notes }, motif: bars, end: step };
}

/** The cadence note for a phrase ending on `chord`: the fifth of the scale if the chord holds it, else the chord's root. */
const cadenceOn = (chord: number[]) => (chord.some((s) => mod7(s) === 4) ? 4 : mod7(chord[0]));

/**
 * Compose a piece. The same arguments always give the same piece. With a
 * `culture`, the era's music takes on that realm's modes, instruments,
 * rhythms, ornaments and drums.
 */
export function compose(style: StyleId, mood: Mood, seed: number, culture?: CultureId): Piece {
  const rng = new Rng(seed * 7919 + STYLE_IDS.indexOf(style) * 104729 + (mood === 'war' ? 31 : 0));
  const era = STYLES[style];
  const war = mood === 'war';
  const c: Culture | undefined = culture ? CULTURES[culture] : undefined;
  const folk = c ? FOLK[style] : 0;
  // the culture's choices come from a generator of their own, so the era's music is unchanged without one
  const crng = new Rng(seed * 6007 + (c ? CULTURE_IDS.indexOf(c.id) * 92821 : 0) + STYLE_IDS.indexOf(style) * 17 + (war ? 5 : 0));
  const folkish = (p: number) => !!c && crng.chance(p);

  const st: Style = c ? flavour(era, c, folk, folkish) : era;
  const mode = rng.pick(st.modes[mood]);
  const [lo, hi] = st.tempo[mood];
  let bpm = Math.round(rng.range(lo, hi));
  const meter = rng.pick(st.meters);
  // home pitch between A2 and G#3
  const pc = rng.pick([0, 2, 4, 5, 7, 9, 10]);
  const tonic = 45 + ((pc - 9 + 12) % 12);
  const notes: NoteEvent[] = [];
  const busy = clamp(st.busy + (war ? 0.15 : 0), 0, 1);

  // what the culture brings to this piece
  const accent: Accent = c ? { cells: c.rhythms[meter] ?? [], weight: 1 + 3 * folk, gaps: folk >= 0.5 ? (c.gaps?.[mode] ?? []) : [] } : PLAIN;
  const drums: { inst: Instrument; strokes: Stroke[] } | undefined = c?.drums.pattern[meter] ? { inst: c.drums.inst, strokes: c.drums.pattern[meter]! } : undefined;
  const percKind: 'timpani' | 'drum' | 'culture' | undefined = drums && folk >= 0.5 ? 'culture' : st.perc === 'timpani' ? 'timpani' : st.perc ? 'drum' : undefined;
  const ornament = c?.ornament ? { kind: c.ornament.kind, chance: c.ornament.chance * (0.4 + 0.6 * folk) } : undefined;
  const droneInst: Instrument | undefined = c?.drone && folk >= 0.5 ? c.drone : st.drone ? 'cello' : undefined;
  const bassInst: Instrument = c?.bass && folk >= 0.5 ? c.bass : st.bass;
  const warLead: Instrument | undefined = war && folkish(0.3 + 0.7 * folk) ? c!.war : undefined;
  const ownProgs = c?.progressions?.[mode];

  const progA = ownProgs && folkish(0.4 + 0.5 * folk) ? crng.pick(ownProgs) : rng.pick(PROGRESSIONS[mode]);
  let progB = rng.pick(PROGRESSIONS[mode]);
  for (let i = 0; i < 4 && progB === progA; i++) progB = rng.pick(PROGRESSIONS[mode]);
  const voiced = (prog: number[]) => prog.map((d) => chordSteps(d, rng.chance(st.sevenths), rng.chance(st.ninths)));
  const home = chordSteps(0, false, false);
  const half = chordSteps(HALF[mode], false, false);
  // the theme's first phrase pauses where its progression ends; the answer comes home
  const chordsA = voiced(progA);
  const chordsA2 = [...chordsA.slice(0, 3), home];
  const chordsB = voiced(progB);
  const chordsB2 = [...chordsB.slice(0, 3), half];

  const at = (bar: number) => bar * meter;
  const pitch = (step: number) => stepToMidi(tonic, mode, step);
  const lift = st.lift ?? 0;
  const leadRange = (inst: Instrument): [number, number] => {
    const [a, b] = LEAD_RANGE[inst];
    const k = Math.round((lift * 7) / 12);
    return [a + k, b + k];
  };
  const strong = STRONG[meter] ?? [0];

  // ---- accompaniment for a run of bars over the given chords
  const accompany = (bar0: number, chords: number[][], o: { pad: Instrument; vel: number; arp: boolean; perc: boolean; bass: boolean; drone: boolean }) => {
    chords.forEach((chord, i) => {
      const t = at(bar0 + i);
      // pad: the chord held through the bar, voiced in the middle register
      for (const s of chord) notes.push({ t, dur: meter, inst: o.pad, midi: pitch(s + 7), vel: o.vel * 0.4 });
      if (o.bass) {
        // a bass note on each strong beat: the root, then the fifth or third below
        strong.forEach((b, k) => {
          const len = (strong[k + 1] ?? meter) - b;
          const s = k === 0 ? chord[0] - 7 : chord[0] - (rng.chance(0.5) ? 7 : 3);
          notes.push({ t: t + b, dur: len, inst: bassInst, midi: pitch(s), vel: o.vel * (k === 0 ? 0.7 : 0.55) });
        });
      }
      if (o.arp && st.arp) {
        const n = meter * st.arp.rate;
        const tones = [...chord, chord[0] + 7, chord[1] + 7].map((s) => s + 7);
        const pattern = rng.pick([
          [0, 1, 2, 3, 4, 3, 2, 1],
          [0, 2, 1, 3, 2, 4, 3, 1],
          [0, 1, 2, 1, 3, 2, 4, 2],
        ]);
        for (let k = 0; k < n; k++) {
          notes.push({ t: t + k / st.arp.rate, dur: (1 / st.arp.rate) * 1.6, inst: st.arp.inst, midi: pitch(tones[pattern[k % pattern.length] % tones.length]), vel: o.vel * (k % st.arp.rate === 0 ? 0.42 : 0.32) });
        }
      }
      if (o.perc) percussion(t, i === chords.length - 1);
    });
    if (o.drone && droneInst) {
      const len = chords.length * meter;
      notes.push({ t: at(bar0), dur: len, inst: droneInst, midi: pitch(-7), vel: o.vel * 0.45 });
      notes.push({ t: at(bar0), dur: len, inst: droneInst, midi: pitch(-3), vel: o.vel * 0.35 });
    }
  };

  // ---- drums: the realm's own, or a frame drum, in peace; timpani and drums in war
  const low = () => (pitch(-7) > 52 ? pitch(-14) : pitch(-7));
  const strokes = (t: number, boost: number) => {
    for (const [b, midi, vel] of drums!.strokes) notes.push({ t: t + b, dur: 0.3, inst: drums!.inst, midi, vel: Math.min(1, vel * boost) });
  };
  const percussion = (t: number, lastBar: boolean) => {
    if (war) {
      const hits = meter === 4 ? [0, 0.5, 1, 2, 2.5, 3] : meter === 5 ? [0, 0.5, 1, 3, 3.5, 4] : [0, 0.5, 1, 2];
      for (const h of hits) notes.push({ t: t + h, dur: 0.5, inst: 'timpani', midi: strong.includes(h) ? low() : low() + 7, vel: h === 0 ? 0.75 : 0.45 });
      if (drums) strokes(t, 1.3);
      else for (let b = 0; b < meter; b++) notes.push({ t: t + b + 0.5, dur: 0.25, inst: 'drum', midi: 72, vel: 0.25 });
      if (lastBar) for (let k = 0; k < 8; k++) notes.push({ t: t + meter - 1 + k / 8, dur: 0.15, inst: 'drum', midi: 60, vel: 0.15 + k * 0.05 });
      return;
    }
    if (percKind === 'culture') return strokes(t, 1);
    if (percKind === 'timpani') {
      if (lastBar) for (let k = 0; k < 12; k++) notes.push({ t: t + meter - 1.5 + k / 8, dur: 0.2, inst: 'timpani', midi: low(), vel: 0.12 + k * 0.035 });
      return;
    }
    if (percKind === 'drum') {
      const hits = meter === 4 ? [0, 1.5, 2, 3] : meter === 5 ? [0, 1.5, 3, 4] : [0, 1, 2];
      for (const h of hits) notes.push({ t: t + h, dur: 0.3, inst: 'drum', midi: h === 0 ? 50 : 62, vel: h === 0 ? 0.4 : 0.22 });
    }
  };

  // ---- ornaments, timed in seconds so they stay quick at any tempo
  const beatsOf = (secs: number) => (secs * bpm) / 60;
  const decorate = (t: number, dur: number, step: number, inst: Instrument, v: number) => {
    const out: { t: number; dur: number; step: number; vel: number }[] = [];
    const kind = ornament && dur >= 1 && crng.chance(ornament.chance) ? ornament.kind : undefined;
    if (kind === 'grace' || kind === 'cut') {
      // a quick note from above, leaning onto the note
      const g = beatsOf(kind === 'cut' ? 0.06 : 0.1);
      out.push({ t, dur: g, step: step + (kind === 'cut' ? 2 : 1), vel: v * 0.8 });
      t += g;
      dur -= g;
    } else if (kind === 'trill' && dur >= 1.5) {
      // shake with the note above for half the note
      const g = beatsOf(0.09);
      const n = Math.floor(dur / 2 / g / 2) * 2;
      for (let k = 0; k < n; k++) out.push({ t: t + k * g, dur: g, step: k % 2 === 0 ? step + 1 : step, vel: v * 0.8 });
      t += n * g;
      dur -= n * g;
    } else if (kind === 'turn') {
      // above, on, below, and onto the note
      const g = beatsOf(0.09);
      [1, 0, -1].forEach((d, k) => out.push({ t: t + k * g, dur: g, step: step + d, vel: v * 0.8 }));
      t += 3 * g;
      dur -= 3 * g;
    }
    out.push({ t, dur, step, vel: v });
    for (const n of out) notes.push({ t: n.t, dur: n.dur, inst, midi: pitch(n.step), vel: n.vel, lead: true });
  };

  // ---- the tune, written into `notes`
  const playPhrase = (bar0: number, phrase: Phrase, inst: Instrument, vel: number, shift = 0, double?: Instrument) => {
    phrase.notes.forEach((n, i) => {
      // shape each phrase: swell to the middle, ease off at the end
      const arc = Math.sin(((i + 0.5) / phrase.notes.length) * Math.PI);
      const v = vel * (0.82 + 0.18 * arc);
      decorate(at(bar0) + n.t, n.dur, n.step + shift, inst, v);
      if (double) notes.push({ t: at(bar0) + n.t, dur: n.dur, inst: double, midi: pitch(n.step + shift - 7), vel: v * 0.6 });
    });
  };

  let bar = 0;
  // introduction
  const intro = war ? 2 : rng.pick([2, 4]);
  // keep every piece between 45 seconds and 2 minutes 20, whatever its meter
  const totalBeats = at(intro + 26);
  bpm = clamp(bpm, Math.ceil((totalBeats * 60) / 140), Math.floor((totalBeats * 60) / 45));
  accompany(bar, (intro === 2 ? chordsA.slice(0, 2) : chordsA), { pad: st.pad[0], vel: 0.5, arp: !war && rng.chance(0.5), perc: war, bass: false, drone: !!droneInst });
  bar += intro;

  // A: theme and answer
  const leadA = warLead ?? (war && st.lead.includes('horn') ? 'horn' : st.lead[0]);
  const rA = leadRange(leadA);
  const startA = nearestChordTone(Math.round((rA[0] + rA[1]) / 2) - 2, chordsA[0]);
  const a1 = writePhrase(rng, meter, busy, chordsA, rA, startA, undefined, cadenceOn(chordsA[3]), accent);
  const a2 = writePhrase(rng, meter, busy, chordsA2, rA, a1.end, a1.motif, 0, accent);
  const accA = { pad: st.pad[0], vel: 0.55, arp: true, perc: war || percKind === 'drum' || percKind === 'culture', bass: true, drone: !!droneInst };
  accompany(bar, chordsA, accA);
  playPhrase(bar, a1.phrase, leadA, 0.62);
  bar += 4;
  accompany(bar, chordsA2, accA);
  playPhrase(bar, a2.phrase, leadA, 0.62);
  bar += 4;

  // B: a new tune on another instrument, over other chords
  const leadB = st.counter;
  const rB = leadRange(leadB);
  const b1 = writePhrase(rng, meter, clamp(busy + 0.1, 0, 1), chordsB, rB, nearestChordTone(Math.round((rB[0] + rB[1]) / 2), chordsB[0]), undefined, cadenceOn(chordsB[3]), accent);
  const b2 = writePhrase(rng, meter, clamp(busy + 0.1, 0, 1), chordsB2, rB, b1.end, b1.motif, HALF[mode], accent);
  const accB = { pad: st.pad[1] ?? st.pad[0], vel: war ? 0.6 : 0.45, arp: !droneInst, perc: war, bass: true, drone: false };
  accompany(bar, chordsB, accB);
  playPhrase(bar, b1.phrase, leadB, 0.55);
  bar += 4;
  accompany(bar, chordsB2, accB);
  playPhrase(bar, b2.phrase, leadB, 0.58);
  bar += 4;

  // A': the theme returns, more fully scored, and comes home
  const leadA2 = war ? leadA : (st.lead[1] ?? leadA);
  const shift = nearestOctaveShift(rA, leadRange(leadA2));
  const accA2 = { ...accA, vel: 0.65, perc: war || !!percKind };
  accompany(bar, chordsA, accA2);
  playPhrase(bar, a1.phrase, leadA2, 0.68, shift, leadA2 === 'strings' ? 'cello' : undefined);
  bar += 4;
  const a3 = writePhrase(rng, meter, busy, chordsA2, rA, a1.end, a1.motif, 0, accent);
  accompany(bar, chordsA2, accA2);
  playPhrase(bar, a3.phrase, leadA2, 0.66, shift, leadA2 === 'strings' ? 'cello' : undefined);
  bar += 4;

  // coda: the home chord, held
  const coda = 2;
  const ct = at(bar);
  for (const s of home) notes.push({ t: ct, dur: coda * meter, inst: st.pad[0], midi: pitch(s + 7), vel: 0.4 });
  notes.push({ t: ct, dur: coda * meter, inst: bassInst, midi: pitch(-7), vel: 0.45 });
  if (droneInst) notes.push({ t: ct, dur: coda * meter, inst: droneInst, midi: pitch(-3), vel: 0.3 });
  const finalStep = a3.end + shift;
  notes.push({ t: ct, dur: coda * meter, inst: leadA2, midi: pitch(finalStep - mod7(finalStep)), vel: 0.5, lead: true });
  if (war || percKind === 'timpani') notes.push({ t: ct, dur: 1, inst: 'timpani', midi: low(), vel: 0.7 });
  else if (percKind === 'culture') notes.push({ t: ct, dur: 0.3, inst: drums!.inst, midi: drums!.strokes[0][1], vel: drums!.strokes[0][2] });
  bar += coda;

  notes.sort((x, y) => x.t - y.t);
  return { style, mood, bpm, meter, beats: at(bar), tonic, mode, culture, notes };
}

/** An era's style as played by a realm: its modes, meters, tempo and folk instruments, more of them the further back in time. */
function flavour(era: Style, c: Culture, folk: number, folkish: (p: number) => boolean): Style {
  const tempo = 1 + (c.tempo - 1) * folk;
  const scale = ([lo, hi]: [number, number]): [number, number] => [lo * tempo, hi * tempo];
  return {
    ...era,
    modes: folkish(0.5 + 0.5 * folk) ? c.modes : era.modes,
    tempo: { peace: scale(era.tempo.peace), war: scale(era.tempo.war) },
    meters: folkish(folk) ? c.meters : era.meters,
    // the folk instrument states the theme; in later eras the orchestra takes it back
    lead: [folkish(0.3 + 0.7 * folk) ? c.lead[0] : era.lead[0], folk >= 0.7 ? c.lead[1] : (era.lead[1] ?? era.lead[0])],
    counter: folkish(folk) ? c.counter : era.counter,
    arp: folkish(0.3 + 0.7 * folk) ? { inst: c.arp, rate: era.arp?.rate ?? 2 } : era.arp,
  };
}

/** Octaves (in scale steps) to move a phrase written for one range into another. */
function nearestOctaveShift(from: [number, number], to: [number, number]): number {
  const mid = (from[0] + from[1]) / 2;
  const target = (to[0] + to[1]) / 2;
  return Math.round((target - mid) / 7) * 7;
}

/** Length of a piece in seconds. */
export const pieceSeconds = (p: Piece) => (p.beats * 60) / p.bpm;
