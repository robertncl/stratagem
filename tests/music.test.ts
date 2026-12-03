import { describe, expect, it } from 'vitest';
import { compose, inScale, Instrument, Mood, PERCUSSION, pieceSeconds, STYLE_IDS, styleForEra } from '../src/ui/music/score';
import { INSTRUMENTS } from '../src/ui/music/instruments';

const MOODS: Mood[] = ['peace', 'war'];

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
        for (let seed = 0; seed < 25; seed++) {
          const p = compose(style, mood, seed);
          const secs = pieceSeconds(p);
          expect(secs, `${style}/${mood}/${seed} length`).toBeGreaterThan(40);
          expect(secs).toBeLessThan(150);
          let prev = -1;
          for (const n of p.notes) {
            expect(n.t).toBeGreaterThanOrEqual(prev);
            prev = n.t;
            expect(n.dur).toBeGreaterThan(0);
            expect(n.t + n.dur).toBeLessThanOrEqual(p.beats + 1e-9);
            expect(n.vel).toBeGreaterThan(0);
            expect(n.vel).toBeLessThanOrEqual(1);
            expect(n.midi).toBeGreaterThanOrEqual(21);
            expect(n.midi).toBeLessThanOrEqual(100);
            expect(INSTRUMENTS[n.inst], n.inst).toBeTypeOf('function');
            // everything pitched stays in the key
            if (!PERCUSSION.has(n.inst)) expect(inScale(p, n.midi), `${style}/${mood}/${seed}: ${n.inst} ${n.midi} in ${p.mode}`).toBe(true);
          }
        }
  });

  it('ends every piece on the home note', () => {
    for (const style of STYLE_IDS)
      for (const mood of MOODS)
        for (let seed = 0; seed < 10; seed++) {
          const p = compose(style, mood, seed);
          const lead = p.notes.filter((n) => n.lead);
          const last = lead[lead.length - 1];
          expect(((last.midi - p.tonic) % 12 + 12) % 12, `${style}/${mood}/${seed}`).toBe(0);
          expect(last.t + last.dur).toBe(p.beats);
        }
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
});
