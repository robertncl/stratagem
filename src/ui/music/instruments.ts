// The soundtrack's orchestra, synthesized with the Web Audio API: each
// instrument turns one note of a score into oscillators, filters and envelopes.
// Besides the orchestra there are the folk instruments of each realm's music:
// pipes, shawms, guitars, lutes, harps, organs, war horns and hand drums.

import type { Instrument } from './score';

export interface NoteOut {
  ctx: BaseAudioContext;
  /** where the note goes (the music bus) */
  out: AudioNode;
  /** white noise, for breath and drum skins */
  noise: AudioBuffer;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A gain envelope: rise over `a`, hold, then release over `r` after `dur`. */
function envelope(o: NoteOut, when: number, dur: number, peak: number, a: number, r: number): GainNode {
  const g = o.ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(peak, when + a);
  const hold = Math.max(when + a, when + dur);
  g.gain.setValueAtTime(peak, hold);
  g.gain.setTargetAtTime(0, hold, r / 4);
  return g;
}

/** An exponentially decaying gain, for struck and plucked strings. */
function decay(o: NoteOut, when: number, peak: number, a: number, t60: number): GainNode {
  const g = o.ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(peak, when + a);
  g.gain.setTargetAtTime(0, when + a, t60 / 6.9);
  return g;
}

function osc(o: NoteOut, type: OscillatorType, freq: number, when: number, stop: number, detune = 0): OscillatorNode {
  const n = o.ctx.createOscillator();
  n.type = type;
  n.frequency.value = freq;
  n.detune.value = detune;
  n.start(when);
  n.stop(stop);
  return n;
}

/** A slow vibrato that fades in, applied to the given oscillators' detune (cents). */
function vibrato(o: NoteOut, targets: OscillatorNode[], when: number, stop: number, depth: number, rate = 5.2, delay = 0.25) {
  const lfo = osc(o, 'sine', rate * (0.95 + Math.random() * 0.1), when, stop);
  const amt = o.ctx.createGain();
  amt.gain.setValueAtTime(0, when);
  amt.gain.linearRampToValueAtTime(depth, when + delay + 0.3);
  lfo.connect(amt);
  for (const t of targets) amt.connect(t.detune);
}

function lowpass(o: NoteOut, freq: number, q = 0.7): BiquadFilterNode {
  const f = o.ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = Math.min(freq, 16000);
  f.Q.value = q;
  return f;
}

function noiseSource(o: NoteOut, when: number, stop: number): AudioBufferSourceNode {
  const src = o.ctx.createBufferSource();
  src.buffer = o.noise;
  src.loop = true;
  src.start(when, Math.random() * (o.noise.duration - 0.5));
  src.stop(stop);
  return src;
}

type Play = (o: NoteOut, midi: number, when: number, dur: number, vel: number) => void;

/** Bowed strings: detuned sawtooths through a soft filter, slow to speak. */
const bowed =
  (attack: number, bright: number, level: number): Play =>
  (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const rel = 0.5;
    const stop = when + dur + rel * 1.5;
    const g = envelope(o, when, dur, level * vel, Math.min(attack, dur * 0.6), rel);
    const lp = lowpass(o, Math.min(f * bright, 4200), 0.5);
    lp.frequency.setValueAtTime(Math.min(f * bright * 0.6, 3000), when);
    lp.frequency.linearRampToValueAtTime(Math.min(f * bright, 4200), when + attack);
    const oscs = [-7, 6].map((d) => osc(o, 'sawtooth', f, when, stop, d));
    oscs.push(osc(o, 'triangle', f / 2, when, stop));
    vibrato(o, oscs, when, stop, 9);
    for (const n of oscs) n.connect(lp);
    lp.connect(g).connect(o.out);
  };

function bandpass(o: NoteOut, freq: number, q: number): BiquadFilterNode {
  const f = o.ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = Math.min(freq, 16000);
  f.Q.value = q;
  return f;
}

/** Start an oscillator `by` cents off its pitch (`detune` cents) and glide onto it. */
function scoop(n: OscillatorNode, detune: number, by: number, when: number, tau: number) {
  n.detune.setValueAtTime(detune + by, when);
  n.detune.setTargetAtTime(detune, when, tau);
}

/** A plucked string: bright at the pluck, mellowing as it rings. `bend` starts the note that many cents sharp (a fretless lute's slide). */
const plucked =
  (level: number, bright: number, ringFor: (dur: number) => number, saw: number, bend = 0): Play =>
  (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const ring = ringFor(dur);
    const stop = when + ring + 0.1;
    const g = decay(o, when, level * vel, 0.004, ring);
    const lp = lowpass(o, f * bright, 1);
    lp.frequency.setValueAtTime(Math.min(f * bright, 9000), when);
    lp.frequency.setTargetAtTime(f * 1.5, when + 0.01, ring / 8);
    const body = osc(o, 'triangle', f, when, stop);
    const edge = osc(o, 'sawtooth', f, when, stop, 4);
    if (bend) {
      scoop(body, 0, bend, when, 0.03);
      scoop(edge, 4, bend, when, 0.03);
    }
    const el = o.ctx.createGain();
    el.gain.value = saw;
    body.connect(lp);
    edge.connect(el).connect(lp);
    lp.connect(g).connect(o.out);
  };

/** A reed: the shawm's nasal buzz, or the pipes' steady skirl. */
const reed =
  (level: number, attack: number, formants: [number, number][], vib: number): Play =>
  (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const stop = when + dur + 0.4;
    const g = envelope(o, when, dur, level * vel, Math.min(attack, dur * 0.5), 0.12);
    const oscs = [osc(o, 'sawtooth', f, when, stop, -3), osc(o, 'square', f, when, stop, 3)];
    if (vib) vibrato(o, oscs, when, stop, vib, 5.6, 0.2);
    const hp = o.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = Math.max(180, f * 0.7);
    for (const n of oscs) n.connect(hp);
    for (const [fr, lvl] of formants) {
      const l = o.ctx.createGain();
      l.gain.value = lvl;
      hp.connect(bandpass(o, fr, 3)).connect(l).connect(g);
    }
    g.connect(o.out);
  };

/** A drum stroke: a pitched thump for the deep stroke, a slap of noise for the edge. */
function stroke(o: NoteOut, when: number, vel: number, body: number, drop: number, ring: number, noiseType: BiquadFilterType, noiseFreq: number, noiseLevel: number, noiseRing: number) {
  const stop = when + ring + 0.1;
  if (body) {
    const g = decay(o, when, vel, 0.002, ring);
    const b = osc(o, 'sine', body, when, stop);
    b.frequency.setTargetAtTime(body * drop, when, 0.04);
    b.connect(g).connect(o.out);
  }
  const skin = decay(o, when, noiseLevel * vel, 0.001, noiseRing);
  const f = o.ctx.createBiquadFilter();
  f.type = noiseType;
  f.frequency.value = noiseFreq;
  noiseSource(o, when, when + noiseRing + 0.1).connect(f).connect(skin).connect(o.out);
}

export const INSTRUMENTS: Record<Instrument, Play> = {
  strings: bowed(0.35, 3.2, 0.05),
  cello: bowed(0.25, 4, 0.07),
  // a folk fiddle: quicker to speak, brighter, with less vibrato
  fiddle: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const stop = when + dur + 0.5;
    const g = envelope(o, when, dur, 0.045 * vel, Math.min(0.06, dur * 0.4), 0.2);
    const oscs = [-4, 4].map((d) => osc(o, 'sawtooth', f, when, stop, d));
    vibrato(o, oscs, when, stop, 6, 5.8, 0.3);
    const lp = lowpass(o, Math.min(f * 6, 6000), 0.8);
    const body = bandpass(o, 2600, 1.2);
    const bl = o.ctx.createGain();
    bl.gain.value = 0.6;
    for (const n of oscs) n.connect(lp);
    lp.connect(g);
    lp.connect(body).connect(bl).connect(g);
    g.connect(o.out);
  },

  choir: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const stop = when + dur + 1;
    const g = envelope(o, when, dur, 0.13 * vel, Math.min(0.5, dur * 0.6), 0.6);
    // an "ah": two vowel formants over a breathy buzz
    const formants = [700, 1150, 2600].map((fr, i) => {
      const bp = o.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = fr;
      bp.Q.value = 5 + i * 2;
      const lvl = o.ctx.createGain();
      lvl.gain.value = [1, 0.6, 0.2][i];
      bp.connect(lvl).connect(g);
      return bp;
    });
    const oscs = [-10, 0, 9].map((d) => osc(o, 'sawtooth', f, when, stop, d));
    vibrato(o, oscs, when, stop, 12, 4.6, 0.4);
    for (const n of oscs) for (const fm of formants) n.connect(fm);
    g.connect(o.out);
  },

  flute: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const stop = when + dur + 0.5;
    const g = envelope(o, when, dur, 0.085 * vel, 0.06, 0.18);
    const body = osc(o, 'sine', f, when, stop);
    const over = osc(o, 'triangle', f * 2, when, stop);
    const overLvl = o.ctx.createGain();
    overLvl.gain.value = 0.12;
    vibrato(o, [body, over], when, stop, 14, 5.4, 0.3);
    body.connect(g);
    over.connect(overLvl).connect(g);
    // breath
    const bp = o.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 2;
    const breath = o.ctx.createGain();
    breath.gain.setValueAtTime(0.05 * vel, when);
    breath.gain.setTargetAtTime(0.012 * vel, when + 0.05, 0.08);
    noiseSource(o, when, stop).connect(bp).connect(breath).connect(g);
    g.connect(o.out);
  },

  pluck: (o, midi, when, dur, vel) => {
    // harp, lyre or lute: bright at the pluck, mellowing as it rings
    const f = hz(midi);
    const ring = Math.min(2.4, 0.8 + dur * 0.5);
    const stop = when + ring + 0.1;
    const g = decay(o, when, 0.18 * vel, 0.004, ring);
    const lp = lowpass(o, f * 8, 1);
    lp.frequency.setValueAtTime(Math.min(f * 10, 9000), when);
    lp.frequency.setTargetAtTime(f * 2, when + 0.01, 0.25);
    osc(o, 'triangle', f, when, stop).connect(lp);
    const h = osc(o, 'sawtooth', f, when, stop, 3);
    const hl = o.ctx.createGain();
    hl.gain.value = 0.25;
    h.connect(hl).connect(lp);
    lp.connect(g).connect(o.out);
  },

  harpsichord: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const ring = Math.min(1.6, 0.5 + dur * 0.5);
    const stop = when + ring + 0.1;
    const g = decay(o, when, 0.1 * vel, 0.002, ring);
    const hp = o.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = f * 0.8;
    const lp = lowpass(o, 5200, 0.8);
    for (const [type, mult, det] of [['sawtooth', 1, 0], ['square', 2, 4]] as const) osc(o, type, f * mult, when, stop, det).connect(hp);
    hp.connect(lp).connect(g).connect(o.out);
    // the quill's click
    const click = o.ctx.createGain();
    click.gain.setValueAtTime(0.04 * vel, when);
    click.gain.setTargetAtTime(0, when, 0.004);
    const cbp = o.ctx.createBiquadFilter();
    cbp.type = 'bandpass';
    cbp.frequency.value = 3800;
    noiseSource(o, when, when + 0.05).connect(cbp).connect(click).connect(o.out);
  },

  piano: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const ring = Math.min(3.2, 1 + dur * 0.6) * (midi < 60 ? 1.3 : 1);
    const stop = when + Math.max(ring, dur) + 0.3;
    const out = o.ctx.createGain();
    // dampers fall when the key is let go
    out.gain.setValueAtTime(1, when);
    out.gain.setTargetAtTime(0, when + Math.max(dur, 0.2), 0.12);
    out.connect(o.out);
    const partials: [number, number, number][] = [
      [1, 1, 1],
      [2, 0.45, 0.6],
      [3, 0.2, 0.4],
      [4, 0.12, 0.3],
      [5.02, 0.05, 0.2],
    ];
    for (const [m, a, len] of partials) {
      const g = decay(o, when, 0.14 * vel * a, 0.003, ring * len);
      osc(o, 'sine', f * m, when, stop, (Math.random() - 0.5) * 4).connect(g).connect(out);
    }
    const g = decay(o, when, 0.03 * vel, 0.001, 0.05);
    const bp = o.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(f * 4, 6000);
    noiseSource(o, when, when + 0.08).connect(bp).connect(g).connect(out);
  },

  horn: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const stop = when + dur + 0.6;
    const g = envelope(o, when, dur, 0.06 * vel, 0.09, 0.25);
    const lp = lowpass(o, f * 2, 1.2);
    // the brass "blat" opens the filter, then it settles
    lp.frequency.setValueAtTime(f * 1.2, when);
    lp.frequency.linearRampToValueAtTime(f * (2.5 + vel * 2.5), when + 0.08);
    lp.frequency.setTargetAtTime(f * (1.8 + vel * 1.5), when + 0.1, 0.3);
    const oscs = [-5, 5].map((d) => osc(o, 'sawtooth', f, when, stop, d));
    vibrato(o, oscs, when, stop, 6, 4.8, 0.35);
    for (const n of oscs) n.connect(lp);
    lp.connect(g).connect(o.out);
  },

  bell: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const ring = Math.min(4, 1.6 + dur * 0.6);
    const stop = when + ring + 0.1;
    const partials: [number, number][] = [
      [1, 1],
      [2.01, 0.4],
      [2.76, 0.25],
      [4.07, 0.12],
      [5.4, 0.06],
    ];
    for (const [m, a] of partials) {
      const g = decay(o, when, 0.11 * vel * a, 0.002, ring / Math.sqrt(m));
      osc(o, 'sine', f * m, when, stop).connect(g).connect(o.out);
    }
  },

  timpani: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const ring = 1.4;
    const stop = when + ring + 0.1;
    const g = decay(o, when, 0.24 * vel, 0.003, ring);
    const body = osc(o, 'sine', f * 1.08, when, stop);
    body.frequency.setTargetAtTime(f, when, 0.03);
    body.connect(g);
    const over = osc(o, 'sine', f * 1.5, when, stop);
    const ol = o.ctx.createGain();
    ol.gain.value = 0.35;
    over.connect(ol).connect(g);
    const skin = decay(o, when, 0.18 * vel, 0.001, 0.12);
    noiseSource(o, when, when + 0.2).connect(lowpass(o, 900)).connect(skin).connect(o.out);
    g.connect(o.out);
    void dur;
  },

  drum: (o, midi, when, dur, vel) => {
    // a frame drum or snare: low thump for low notes, rattle for high ones
    const deep = midi < 60;
    const stop = when + 0.6;
    const g = decay(o, when, (deep ? 0.3 : 0.12) * vel, 0.002, deep ? 0.45 : 0.2);
    const body = osc(o, 'sine', deep ? 110 : 190, when, stop);
    body.frequency.setTargetAtTime(deep ? 70 : 150, when, 0.04);
    body.connect(g);
    const skin = decay(o, when, (deep ? 0.12 : 0.2) * vel, 0.001, deep ? 0.15 : 0.18);
    const bp = o.ctx.createBiquadFilter();
    bp.type = deep ? 'lowpass' : 'bandpass';
    bp.frequency.value = deep ? 1200 : 2600;
    noiseSource(o, when, stop).connect(bp).connect(skin).connect(o.out);
    g.connect(o.out);
    void dur;
  },

  // the pipes: bagpipe, musette, gajda; also the drone pipe of the double aulos
  bagpipe: reed(0.035, 0.03, [[900, 1], [2400, 0.5]], 0),
  // shawm, aulos, zurla, rhaita, and the courtly oboe
  shawm: reed(0.045, 0.05, [[1200, 1], [2900, 0.45]], 9),
  guitar: plucked(0.17, 7, (dur) => Math.min(2.2, 0.8 + dur * 0.45), 0.18),
  // oud and gimbri: a fretless lute, dark and quickly damped, sliding into the note
  oud: plucked(0.19, 5, (dur) => Math.min(1.5, 0.5 + dur * 0.3), 0.3, 25),
  // harp, lyre, kithara, kantele: soft at the pluck, long to ring
  harp: plucked(0.15, 4, (dur) => Math.min(3.2, 1.4 + dur * 0.5), 0.08),

  // the mandolin's or guitarra's tremolo: a long note is plucked over and over
  mandolin: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const stop = when + dur + 0.5;
    const lp = lowpass(o, Math.min(f * 6, 8000), 0.9);
    const g = o.ctx.createGain();
    const peak = 0.12 * vel;
    g.gain.setValueAtTime(0, when);
    const gap = dur > 0.5 ? 1 / 13 : dur + 1;
    for (let t = when, k = 0; t < when + Math.max(dur, 0.01); t += gap, k++) {
      g.gain.setValueAtTime(peak * (k % 2 ? 0.75 : 1), t);
      g.gain.setTargetAtTime(peak * 0.2, t + 0.003, 0.03);
    }
    g.gain.setTargetAtTime(0, when + Math.max(dur, 0.05), 0.12);
    for (const d of [-6, 6]) osc(o, d < 0 ? 'triangle' : 'sawtooth', f, when, stop, d).connect(lp);
    lp.connect(g).connect(o.out);
  },

  // pipe organ (and the Roman water organ): flue stops, steady as a rock
  organ: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const stop = when + dur + 0.3;
    const g = envelope(o, when, dur, 0.05 * vel, 0.04, 0.12);
    for (const [m, a] of [[1, 1], [2, 0.5], [3, 0.22], [4, 0.18], [0.5, 0.35]] as const) {
      const l = o.ctx.createGain();
      l.gain.value = a;
      osc(o, 'sine', f * m, when, stop).connect(l).connect(g);
    }
    g.connect(o.out);
  },

  // a raw war horn: cornu, lur, carnyx, sackbut; scooping up to the note
  brass: (o, midi, when, dur, vel) => {
    const f = hz(midi);
    const stop = when + dur + 0.5;
    const g = envelope(o, when, dur, 0.055 * vel, 0.07, 0.2);
    const lp = lowpass(o, f * 2, 1.6);
    lp.frequency.setValueAtTime(f, when);
    lp.frequency.linearRampToValueAtTime(f * (3 + vel * 3), when + 0.07);
    lp.frequency.setTargetAtTime(f * (2.2 + vel * 2), when + 0.09, 0.25);
    for (const [type, d] of [['sawtooth', -4], ['square', 4]] as const) {
      const n = osc(o, type, f, when, stop, d);
      scoop(n, d, -40, when, 0.04);
      n.connect(lp);
    }
    lp.connect(g).connect(o.out);
  },

  castanets: (o, midi, when, _dur, vel) => {
    // a click, or for the high notes a quick rattle of two
    const clicks = midi >= 88 ? [0, 0.028] : [0];
    for (const c of clicks) stroke(o, when + c, vel, 0, 1, 0.05, 'bandpass', 2900 + (midi % 7) * 90, 0.35, 0.035);
  },

  // frame drums: bendir, tof, bodhran, adufe, tambourine. Low notes are the deep
  // stroke in the middle of the skin, middle ones the slap at the rim, high ones the jingles.
  frameDrum: (o, midi, when, _dur, vel) => {
    if (midi < 56) stroke(o, when, vel * 0.3, 95, 0.65, 0.4, 'lowpass', 700, 0.4, 0.08);
    else if (midi < 76) stroke(o, when, vel * 0.08, 320, 0.9, 0.08, 'bandpass', 2400, 1.6, 0.06);
    else stroke(o, when, vel, 0, 1, 0.2, 'highpass', 6500, 0.18, 0.18);
  },
};

/** A hall's reverberation: stereo noise that dies away over `seconds`. */
export function hallImpulse(ctx: BaseAudioContext, seconds = 2.8): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // a short pre-delay, then an exponential tail
      d[i] = i < ctx.sampleRate * 0.012 ? 0 : (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2) * Math.exp(-t * 3);
    }
  }
  return buf;
}
