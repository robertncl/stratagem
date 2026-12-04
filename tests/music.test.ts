import { describe, expect, it } from 'vitest';
import { compose, inScale, Instrument, MODES, Mood, PERCUSSION, Piece, pieceSeconds, STYLE_IDS, styleForEra } from '../src/ui/music/score';
import { INSTRUMENTS } from '../src/ui/music/instruments';
import { CULTURE_IDS, CULTURES, cultureOf } from '../src/ui/music/cultures';
import { majorsOf } from '../src/core/data/nations';

const MOODS: Mood[] = ['peace', 'war'];

/** Everything a piece must be to be played. */
function checkPlayable(p: Piece, label: string) {
  const secs = pieceSeconds(p);
  expect(secs, `${label} length`).toBeGreaterThan(40);
  expect(secs, `${label} length`).toBeLessThan(150);
  // collected, then checked at once: thousands of expect() calls are slow
  const problems: string[] = [];
  let prev = -1;
  for (const n of p.notes) {
    const at = `${label}: ${n.inst} ${n.midi} at ${n.t}`;
    if (n.t < prev) problems.push(`${at} out of order`);
    prev = n.t;
    if (!(n.dur > 0)) problems.push(`${at} has no length`);
    if (n.t + n.dur > p.beats + 1e-9) problems.push(`${at} runs past the end`);
    if (!(n.vel > 0 && n.vel <= 1)) problems.push(`${at} velocity ${n.vel}`);
    if (n.midi < 21 || n.midi > 100) problems.push(`${at} out of range`);
    if (typeof INSTRUMENTS[n.inst] !== 'function') problems.push(`${at} no such instrument`);
    // everything pitched stays in the key
    if (!PERCUSSION.has(n.inst) && !inScale(p, n.midi)) problems.push(`${at} not in ${p.mode}`);
  }
  expect(problems).toEqual([]);
}

/** The last note of the tune: home, and held to the end. */
function checkEnding(p: Piece, label: string) {
  const lead = p.notes.filter((n) => n.lead);
  const last = lead[lead.length - 1];
  expect(((last.midi - p.tonic) % 12 + 12) % 12, label).toBe(0);
  expect(last.t + last.dur).toBe(p.beats);
}

describe('music', () => {
  it('gives each era its own music', () => {
    expect(styleForEra(1)).toBe('antiquity');
    expect(styleForEra(2)).toBe('antiquity');
    expect(styleForEra(3)).toBe('medieval');
    expect(styleForEra(4)).toBe('renaissance');
    expect(styleForEra(6)).toBe('renaissance');
    expect(styleForEra(7)).toBe('industrial');
    expect(styleForEra(9)).toBe('modern');
    expect(styleForEra(11)).toBe('space');
  });

  it('composes the same piece from the same seed, and different ones from others', () => {
    expect(compose('medieval', 'peace', 5)).toEqual(compose('medieval', 'peace', 5));
    const tunes = new Set([1, 2, 3, 4, 5, 6].map((s) => JSON.stringify(compose('renaissance', 'peace', s).notes.filter((n) => n.lead).map((n) => n.midi))));
    expect(tunes.size).toBeGreaterThan(4);
  });

  it('writes playable pieces in every style and mood', () => {
    for (const style of STYLE_IDS)
      for (const mood of MOODS)
        for (let seed = 0; seed < 25; seed++) checkPlayable(compose(style, mood, seed), `${style}/${mood}/${seed}`);
  });

  it('ends every piece on the home note', () => {
    for (const style of STYLE_IDS)
      for (const mood of MOODS)
        for (let seed = 0; seed < 10; seed++) checkEnding(compose(style, mood, seed), `${style}/${mood}/${seed}`);
  });

  it('keeps each tune singable: mostly steps, in a sensible range', () => {
    for (const style of STYLE_IDS) {
      const p = compose(style, 'peace', 3);
      const lead = p.notes.filter((n) => n.lead && n.t < p.beats - p.meter * 2);
      const byInst = new Map<Instrument, number[]>();
      for (const n of lead) byInst.set(n.inst, [...(byInst.get(n.inst) ?? []), n.midi]);
      for (const [inst, pitches] of byInst) {
        expect(Math.max(...pitches) - Math.min(...pitches), `${style} ${inst} span`).toBeLessThanOrEqual(24);
        const leaps = pitches.slice(1).filter((m, i) => Math.abs(m - pitches[i]) > 7).length;
        expect(leaps / pitches.length, `${style} ${inst} leaps`).toBeLessThan(0.25);
      }
    }
  });

  it('brings drums to war', () => {
    for (const style of STYLE_IDS) {
      const war = compose(style, 'war', 2);
      expect(war.notes.filter((n) => n.inst === 'timpani' || n.inst === 'drum').length, style).toBeGreaterThan(20);
      expect(war.mode).not.toBe('ionian');
      expect(war.mode).not.toBe('lydian');
    }
  });

  describe('in the manner of each realm', () => {
    it('gives every great power of either start its own music', () => {
      const seen = new Set<string>();
      for (const era of ['medieval', 'classical'] as const)
        for (const n of majorsOf(era)) {
          const c = cultureOf(n.id);
          expect(c, n.id).toBeDefined();
          seen.add(c!);
        }
      expect(seen.size).toBe(CULTURE_IDS.length);
      expect(cultureOf('nowhere')).toBeUndefined();
    });

    it('defines rhythms and drums that fit their bars', () => {
      for (const c of CULTURE_IDS.map((id) => CULTURES[id])) {
        for (const [meter, cells] of Object.entries(c.rhythms))
          for (const cell of cells!) expect(cell.reduce((a, b) => a + b, 0), `${c.id} ${meter}: ${cell}`).toBe(Number(meter));
        // a drum pattern for its own meters, and for the 3 and 4 of any era
        for (const meter of new Set([3, 4, ...c.meters])) {
          const strokes = c.drums.pattern[meter];
          expect(strokes, `${c.id} drums in ${meter}`).toBeDefined();
          for (const [beat] of strokes!) expect(beat >= 0 && beat < meter, `${c.id} ${meter}: stroke at ${beat}`).toBe(true);
        }
        for (const gaps of Object.values(c.gaps ?? {})) expect(gaps!.every((g) => g > 0 && g < 7 && g !== 4)).toBe(true);
        for (const mood of MOODS) for (const m of c.modes[mood]) expect(MODES[m], `${c.id} ${m}`).toBeDefined();
        expect(c.modes.war, c.id).not.toContain('ionian');
        expect(c.modes.war, c.id).not.toContain('lydian');
      }
    });

    it('writes playable pieces for every realm, era and mood, ending at home', () => {
      for (const culture of CULTURE_IDS)
        for (const style of STYLE_IDS)
          for (const mood of MOODS)
            for (let seed = 0; seed < 6; seed++) {
              const label = `${culture}/${style}/${mood}/${seed}`;
              const p = compose(style, mood, seed, culture);
              expect(p.culture).toBe(culture);
              checkPlayable(p, label);
              checkEnding(p, label);
            }
    });

    it('is still the same piece from the same seed', () => {
      expect(compose('antiquity', 'war', 9, 'punic')).toEqual(compose('antiquity', 'war', 9, 'punic'));
    });

    it('plays the folk instruments of the realm, more of them the older the era', () => {
      const folkShare = (culture: (typeof CULTURE_IDS)[number], style: (typeof STYLE_IDS)[number]) => {
        const c = CULTURES[culture];
        const own = new Set<Instrument>([...c.lead, c.counter, c.arp, c.drums.inst, ...(c.drone ? [c.drone] : [])]);
        let mine = 0;
        let all = 0;
        for (let seed = 0; seed < 8; seed++)
          for (const n of compose(style, 'peace', seed, culture).notes) {
            all++;
            if (own.has(n.inst)) mine++;
          }
        return mine / all;
      };
      for (const culture of ['castilian', 'gallic', 'punic', 'venetian'] as const) {
        expect(folkShare(culture, 'medieval'), culture).toBeGreaterThan(0.3);
        expect(folkShare(culture, 'medieval'), culture).toBeGreaterThan(folkShare(culture, 'space'));
      }
      const spanish = [0, 1, 2, 3].map((s) => compose('medieval', 'peace', s, 'castilian'));
      expect(spanish.some((p) => p.notes.some((n) => n.inst === 'guitar'))).toBe(true);
      expect(spanish.some((p) => p.notes.some((n) => n.inst === 'castanets'))).toBe(true);
    });

    it('sounds unlike the plain era music', () => {
      const plain = compose('medieval', 'peace', 4);
      for (const culture of CULTURE_IDS) {
        const p = compose('medieval', 'peace', 4, culture);
        const insts = (q: Piece) => [...new Set(q.notes.map((n) => n.inst))].sort().join();
        expect(insts(p) !== insts(plain) || p.mode !== plain.mode || p.meter !== plain.meter, culture).toBe(true);
      }
    });

    it('uses its own modes, meters and ornaments', () => {
      const pieces = (culture: (typeof CULTURE_IDS)[number], mood: Mood = 'peace') => Array.from({ length: 12 }, (_, s) => compose('antiquity', mood, s, culture));
      // Spain and Carthage reach for the Phrygian colours
      for (const c of ['castilian', 'punic'] as const) expect(pieces(c).filter((p) => p.mode.startsWith('phrygian')).length, c).toBeGreaterThan(5);
      // the Greeks and Illyrians dance in five
      for (const c of ['greek', 'illyrian'] as const) expect(pieces(c).some((p) => p.meter === 5), c).toBe(true);
      // French tunes are full of trills: runs of very short notes
      const short = (p: Piece) => p.notes.filter((n) => n.lead && n.dur < 0.3).length;
      expect(pieces('french').reduce((s, p) => s + short(p), 0)).toBeGreaterThan(pieces('imperial').reduce((s, p) => s + short(p), 0));
    });

    it('keeps the Celtic tunes to gapped scales', () => {
      for (let seed = 0; seed < 6; seed++) {
        const p = compose('antiquity', 'peace', seed, 'gallic');
        const gaps = CULTURES.gallic.gaps![p.mode];
        if (!gaps) continue;
        // the theme's first statement, before the ornaments and the cadence
        const lead = p.notes.filter((n) => n.lead && n.dur >= 0.25 && n.t < p.beats / 2);
        const degree = (midi: number) => MODES[p.mode].indexOf((((midi - p.tonic) % 12) + 12) % 12);
        const off = lead.filter((n) => gaps.includes(degree(n.midi))).length;
        expect(off / lead.length, `${seed} ${p.mode}`).toBeLessThan(0.1);
      }
    });
  });
});
