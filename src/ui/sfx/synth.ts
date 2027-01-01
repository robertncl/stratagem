// Sound effects, synthesized at play time with the Web Audio API: no sample files to load.
// Each effect is a small score of oscillators and filtered noise with their own envelopes.

import type { SfxId } from './cues';

const STORE_KEY = 'stratagem:sfx';
/** don't stack the same sound faster than this (s) */
const MIN_GAP = 0.06;

type Wave = OscillatorType;

/** Equal-tempered pitch: 0 = A4 (440 Hz). */
const note = (semis: number) => 440 * 2 ** (semis / 12);
const C4 = -9;

class Voice {
  constructor(
    readonly ctx: BaseAudioContext,
    readonly out: AudioNode,
    readonly noiseBuf: AudioBuffer,
    readonly t0: number,
  ) {}

  private env(at: number, peak: number, attack: number, decay: number): GainNode {
    const g = this.ctx.createGain();
    const t = this.t0 + at;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  /** A pitched tone, optionally gliding to `to` Hz. */
  tone(at: number, freq: number, dur: number, o: { wave?: Wave; gain?: number; attack?: number; to?: number; detune?: number; dest?: AudioNode } = {}) {
    const osc = this.ctx.createOscillator();
    osc.type = o.wave ?? 'sine';
    const t = this.t0 + at;
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    const g = this.env(at, o.gain ?? 0.2, o.attack ?? 0.005, dur);
    osc.connect(g).connect(o.dest ?? this.out);
    osc.start(t);
    osc.stop(t + (o.attack ?? 0.005) + dur + 0.05);
  }

  /** Filtered white noise; the filter can sweep from `freq` to `to`. */
  noise(at: number, dur: number, o: { type?: BiquadFilterType; freq?: number; to?: number; q?: number; gain?: number; attack?: number } = {}) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = o.type ?? 'lowpass';
    const t = this.t0 + at;
    f.frequency.setValueAtTime(o.freq ?? 1000, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    f.Q.value = o.q ?? 1;
    const g = this.env(at, o.gain ?? 0.2, o.attack ?? 0.003, dur);
    src.connect(f).connect(g).connect(this.out);
    const offset = Math.random() * (this.noiseBuf.duration - dur - 0.2);
    src.start(t, Math.max(0, offset));
    src.stop(t + (o.attack ?? 0.003) + dur + 0.05);
  }

  /** A brass-like note: sawtooths through an opening low-pass filter, with a touch of vibrato. */
  brass(at: number, freq: number, dur: number, gain = 0.12) {
    const t = this.t0 + at;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(freq * 1.2, t);
    f.frequency.linearRampToValueAtTime(freq * 6, t + 0.06);
    f.frequency.exponentialRampToValueAtTime(freq * 2.5, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.04);
    g.gain.setValueAtTime(gain * 0.8, t + Math.max(0.05, dur - 0.08));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
    f.connect(g).connect(this.out);
    const vib = this.ctx.createOscillator();
    const vibAmt = this.ctx.createGain();
    vib.frequency.value = 5.5;
    vibAmt.gain.value = freq * 0.006;
    vib.connect(vibAmt);
    for (const det of [-6, 6]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = det;
      vibAmt.connect(osc.frequency);
      osc.connect(f);
      osc.start(t);
      osc.stop(t + dur + 0.2);
    }
    vib.start(t);
    vib.stop(t + dur + 0.2);
  }

  /** A struck bell: inharmonic partials that ring out. */
  bell(at: number, freq: number, dur = 1.6, gain = 0.12) {
    const partials: [number, number][] = [
      [0.5, 0.5],
      [1, 1],
      [1.19, 0.5],
      [1.5, 0.35],
      [2, 0.3],
      [2.74, 0.2],
      [3.76, 0.1],
    ];
    for (const [r, a] of partials) this.tone(at, freq * r, dur / (0.6 + r * 0.4), { gain: gain * a, attack: 0.002 });
  }

  /** A drum: a pitch-dropping thump with a burst of noise for the skin. */
  drum(at: number, freq = 90, gain = 0.5, dur = 0.35) {
    this.tone(at, freq, dur, { to: freq * 0.5, gain });
    this.noise(at, dur * 0.4, { freq: 900, gain: gain * 0.35 });
  }

  /** A sustained vowel, sung by a small choir: detuned sawtooths through two formant filters. */
  choir(at: number, freqs: number[], dur: number, gain = 0.05) {
    const t = this.t0 + at;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.35);
    g.gain.setValueAtTime(gain, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    const formants = [700, 1150].map((fr) => {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = fr;
      f.Q.value = 6;
      f.connect(g);
      return f;
    });
    for (const freq of freqs)
      for (const det of [-9, 0, 9]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = det;
        for (const f of formants) osc.connect(f);
        osc.start(t);
        osc.stop(t + dur + 0.05);
      }
  }

  /** A metallic clang: a cluster of inharmonic, fast-decaying partials. */
  clang(at: number, base: number, gain = 0.1) {
    this.noise(at, 0.03, { type: 'bandpass', freq: 3500, q: 1.5, gain: gain * 2 });
    for (const r of [1, 1.47, 2.09, 2.71, 3.35]) this.tone(at, base * r * (0.98 + Math.random() * 0.04), 0.25 + Math.random() * 0.15, { gain: gain / r, attack: 0.001 });
  }

  /** A gunshot crack with its echo. */
  shot(at: number, gain = 0.4) {
    this.noise(at, 0.08, { type: 'highpass', freq: 700, gain });
    this.tone(at, 140, 0.16, { to: 45, gain: gain * 0.8 });
    this.noise(at + 0.02, 0.5, { freq: 900, to: 200, gain: gain * 0.25 });
  }

  /** A heavy explosion. */
  boom(at: number, gain = 0.6, dur = 1) {
    this.noise(at, 0.06, { type: 'highpass', freq: 400, gain: gain * 0.5 });
    this.tone(at, 75, dur * 0.6, { to: 28, gain });
    this.noise(at, dur, { freq: 600, to: 80, gain: gain * 0.6 });
    // the body of the blast, for speakers too small for the low end
    this.noise(at, dur * 0.5, { type: 'bandpass', freq: 1400, to: 250, q: 0.7, gain: gain * 0.6 });
  }

  /** A hollow knock, as of wood or hoof on ground. */
  knock(at: number, freq = 500, gain = 0.25) {
    this.tone(at, freq, 0.06, { to: freq * 0.6, gain, wave: 'triangle' });
    this.noise(at, 0.03, { type: 'bandpass', freq: freq * 2.5, q: 3, gain: gain * 0.6 });
  }

  /** A whoosh through the air: band-passed noise sweeping in pitch. */
  whoosh(at: number, dur: number, from: number, to: number, gain = 0.2) {
    this.noise(at, dur, { type: 'bandpass', freq: from, to, q: 4, gain, attack: dur * 0.4 });
  }
}

/** How long each effect lasts (s), to space out a sequence of them. */
const LENGTH: Partial<Record<SfxId, number>> = {
  capture: 1.5,
  cityLost: 1.6,
  wonder: 2.4,
  war: 1.8,
  peace: 1.8,
  religion: 1.8,
  tech: 1.1,
  nuke: 3,
  victory: 3,
  defeat: 3,
  found: 1.3,
  plague: 2.4,
  famine: 2,
  flood: 1.8,
  quake: 2,
  eruption: 2.6,
  storm: 2,
};

const SCORES: Record<SfxId, (v: Voice) => void> = {
  click: (v) => v.tone(0, 1700, 0.03, { to: 1100, gain: 0.12 }),
  select: (v) => {
    v.tone(0, note(7), 0.05, { wave: 'triangle', gain: 0.09 });
    v.tone(0.05, note(12), 0.07, { wave: 'triangle', gain: 0.09 });
  },
  error: (v) => {
    v.tone(0, 160, 0.08, { wave: 'square', gain: 0.05 });
    v.tone(0.11, 130, 0.12, { wave: 'square', gain: 0.05 });
  },
  build: (v) => {
    v.knock(0, 420, 0.2);
    v.knock(0.1, 560, 0.18);
  },
  buy: (v) => {
    for (let i = 0; i < 7; i++) {
      const at = i * 0.045 + Math.random() * 0.03;
      const f = 2600 + Math.random() * 1800;
      v.tone(at, f, 0.12, { gain: 0.05, attack: 0.001 });
      v.tone(at, f * 1.51, 0.08, { gain: 0.025, attack: 0.001 });
    }
  },
  research: (v) => {
    v.whoosh(0, 0.18, 1800, 5000, 0.06);
    v.tone(0.12, note(15), 0.3, { wave: 'triangle', gain: 0.07 });
    v.tone(0.2, note(22), 0.4, { wave: 'triangle', gain: 0.06 });
  },
  turn: (v) => v.bell(0, note(C4 + 12), 1.4, 0.08),
  fortify: (v) => {
    v.drum(0, 110, 0.3, 0.15);
    v.clang(0.02, 700, 0.05);
  },
  sleep: (v) => {
    v.tone(0, note(4), 0.15, { wave: 'triangle', gain: 0.07 });
    v.tone(0.12, note(-1), 0.25, { wave: 'triangle', gain: 0.06 });
  },
  march: (v) => {
    for (let i = 0; i < 4; i++) {
      v.noise(i * 0.13, 0.07, { freq: 380, gain: 0.3 });
      v.noise(i * 0.13 + 0.01, 0.05, { type: 'highpass', freq: 5000, gain: 0.03 });
    }
  },
  gallop: (v) => {
    for (let bar = 0; bar < 2; bar++) for (const s of [0, 0.07, 0.14]) v.knock(bar * 0.3 + s, 260 + Math.random() * 60, 0.18);
  },
  engine: (v) => {
    const t = v.t0;
    const f = v.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    const g = v.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.1);
    g.gain.setValueAtTime(0.25, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    f.connect(g).connect(v.out);
    const osc = v.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(48, t);
    osc.frequency.linearRampToValueAtTime(70, t + 0.4);
    osc.frequency.linearRampToValueAtTime(58, t + 0.9);
    const lfo = v.ctx.createOscillator();
    const lfoAmt = v.ctx.createGain();
    lfo.frequency.value = 22;
    lfoAmt.gain.value = 0.12;
    lfo.connect(lfoAmt).connect(g.gain);
    osc.connect(f);
    for (const n of [osc, lfo]) {
      n.start(t);
      n.stop(t + 1);
    }
    v.noise(0, 0.9, { freq: 200, gain: 0.12, attack: 0.1 });
  },
  oars: (v) => {
    for (let i = 0; i < 2; i++) {
      v.whoosh(i * 0.38, 0.28, 400, 1400, 0.4);
      v.noise(i * 0.38 + 0.25, 0.15, { type: 'bandpass', freq: 2500, q: 0.8, gain: 0.15 });
    }
  },
  sword: (v) => {
    v.whoosh(0, 0.1, 1200, 3500, 0.08);
    v.clang(0.1, 1250, 0.1);
    v.clang(0.28, 1100, 0.08);
    v.noise(0.1, 0.12, { freq: 500, gain: 0.15 });
  },
  arrow: (v) => {
    v.knock(0, 900, 0.12);
    for (const at of [0.02, 0.09, 0.15]) v.whoosh(at, 0.3, 3000, 700, 0.1);
    for (const at of [0.38, 0.45, 0.5]) v.knock(at, 220, 0.12);
  },
  catapult: (v) => {
    v.knock(0, 140, 0.35);
    v.noise(0, 0.15, { type: 'bandpass', freq: 700, q: 3, gain: 0.12 });
    v.whoosh(0.08, 0.5, 300, 1200, 0.12);
    v.boom(0.6, 0.35, 0.6);
  },
  musket: (v) => {
    v.shot(0, 0.35);
    v.shot(0.11, 0.25);
    v.shot(0.19, 0.2);
  },
  cannon: (v) => {
    v.shot(0, 0.3);
    v.boom(0, 0.7, 1.2);
  },
  machineGun: (v) => {
    for (let i = 0; i < 9; i++) {
      v.noise(i * 0.065, 0.05, { type: 'highpass', freq: 900, gain: 0.25 });
      v.tone(i * 0.065, 120, 0.06, { to: 50, gain: 0.25 });
    }
    v.noise(0, 0.9, { freq: 700, to: 200, gain: 0.08 });
  },
  rockets: (v) => {
    for (let i = 0; i < 3; i++) {
      v.whoosh(i * 0.12, 0.5, 500, 3500, 0.15);
      v.boom(0.55 + i * 0.12, 0.3, 0.7);
    }
  },
  kill: (v) => {
    v.brass(0, note(C4 + 7), 0.12, 0.09);
    v.brass(0.13, note(C4 + 12), 0.35, 0.1);
  },
  lost: (v) => {
    v.brass(0, note(C4 + 3), 0.2, 0.08);
    v.brass(0.22, note(C4 - 2), 0.5, 0.08);
    v.drum(0.22, 70, 0.3, 0.5);
  },
  found: (v) => {
    for (let i = 0; i < 3; i++) v.knock(i * 0.16, 380 + i * 40, 0.25);
    for (const s of [0, 4, 7, 12]) v.tone(0.5, note(C4 + s), 0.8, { wave: 'triangle', gain: 0.05, attack: 0.08 });
    v.bell(0.5, note(C4 + 24), 0.8, 0.04);
  },
  trained: (v) => {
    for (let i = 0; i < 5; i++) v.noise(i * 0.045, 0.05, { type: 'bandpass', freq: 1800, q: 1, gain: 0.15 - i * 0.02 });
    v.drum(0.25, 120, 0.25, 0.2);
  },
  built: (v) => {
    v.knock(0, 480, 0.18);
    v.tone(0.12, note(C4 + 16), 0.4, { wave: 'triangle', gain: 0.06 });
    v.tone(0.12, note(C4 + 19), 0.4, { wave: 'triangle', gain: 0.05 });
  },
  capture: (v) => {
    const line: [number, number, number][] = [
      [0, 7, 0.12],
      [0.14, 7, 0.12],
      [0.28, 12, 0.25],
      [0.56, 16, 0.25],
      [0.84, 19, 0.6],
    ];
    for (const [at, s, d] of line) v.brass(at, note(C4 + s), d, 0.09);
    v.brass(0.84, note(C4 + 12), 0.6, 0.06);
    for (const at of [0.28, 0.56, 0.84]) v.drum(at, 85, 0.35);
  },
  cityLost: (v) => {
    const line: [number, number, number][] = [
      [0, 12, 0.35],
      [0.38, 8, 0.35],
      [0.76, 5, 0.8],
    ];
    for (const [at, s, d] of line) v.brass(at, note(C4 + s), d, 0.08);
    v.brass(0.76, note(C4 - 7), 0.8, 0.07);
    for (const at of [0, 0.76]) v.drum(at, 60, 0.45, 0.7);
  },
  tech: (v) => {
    [0, 4, 7, 12, 16].forEach((s, i) => v.bell(i * 0.09, note(C4 + 12 + s), 0.9, 0.05));
  },
  wonder: (v) => {
    const chords: [number, number[], number][] = [
      [0, [0, 4, 7], 0.5],
      [0.55, [5, 9, 12], 0.5],
      [1.1, [7, 11, 14], 0.35],
      [1.5, [12, 16, 19], 0.9],
    ];
    for (const [at, ch, d] of chords) for (const s of ch) v.brass(at, note(C4 + s), d, 0.06);
    for (let i = 0; i < 8; i++) v.drum(1.1 + i * 0.05, 75, 0.1 + i * 0.02, 0.15);
    v.drum(1.5, 70, 0.5, 0.8);
    v.bell(1.5, note(C4 + 24), 1.4, 0.05);
  },
  war: (v) => {
    for (const at of [0, 0.25, 0.5, 0.62, 0.75]) v.drum(at, 70, 0.5);
    v.brass(0.9, note(C4 - 10), 0.8, 0.12);
    v.brass(0.9, note(C4 - 3), 0.8, 0.08);
  },
  peace: (v) => {
    [12, 7, 4, 0].forEach((s, i) => v.bell(i * 0.3, note(C4 + 12 + s), 1.6, 0.06));
  },
  religion: (v) => {
    v.choir(0, [note(C4 - 12), note(C4 - 5), note(C4 + 4)], 1.8, 0.1);
    v.bell(0.1, note(C4 + 16), 1.6, 0.03);
  },
  nuke: (v) => {
    v.noise(0, 0.15, { type: 'highpass', freq: 300, gain: 0.5 });
    v.tone(0, 60, 2.5, { to: 18, gain: 0.7 });
    v.noise(0, 3, { freq: 900, to: 50, gain: 0.6, attack: 0.05 });
    v.noise(0.4, 2.4, { freq: 300, to: 40, gain: 0.4, attack: 0.4 });
  },
  intercept: (v) => {
    v.tone(0, 1800, 0.35, { to: 200, wave: 'square', gain: 0.05 });
    v.whoosh(0, 0.3, 3000, 800, 0.1);
    v.boom(0.35, 0.2, 0.6);
  },
  victory: (v) => {
    SCORES.capture(v);
    const end = new Voice(v.ctx, v.out, v.noiseBuf, v.t0 + 1.5);
    for (const s of [0, 4, 7, 12]) end.brass(0, note(C4 + s), 1.3, 0.06);
    end.drum(0, 70, 0.5, 1);
    end.bell(0, note(C4 + 24), 1.6, 0.05);
  },
  plague: (v) => {
    // a slow funeral toll over a low, minor drone
    for (let i = 0; i < 3; i++) v.bell(i * 0.7, note(C4 - 5), 1.4, 0.07);
    v.choir(0, [note(C4 - 12), note(C4 - 9), note(C4 - 5)], 2.3, 0.07);
  },
  famine: (v) => {
    // a dry wind and a single toll
    v.noise(0, 1.9, { type: 'bandpass', freq: 500, to: 900, q: 2, gain: 0.12, attack: 0.8 });
    v.bell(0.5, note(C4 - 10), 1.5, 0.08);
  },
  flood: (v) => {
    // rushing water, with bubbles rising through it
    v.noise(0, 1.7, { type: 'bandpass', freq: 700, to: 300, q: 0.8, gain: 0.3, attack: 0.4 });
    v.noise(0, 1.7, { freq: 300, gain: 0.2, attack: 0.5 });
    for (let i = 0; i < 9; i++) {
      const f = 300 + Math.random() * 500;
      v.tone(0.2 + i * 0.15 + Math.random() * 0.05, f, 0.08, { to: f * 1.6, gain: 0.04 });
    }
  },
  quake: (v) => {
    // a deep rumble that shudders, and things falling
    const t = v.t0;
    const f = v.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 160;
    const g = v.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.6, t + 0.25);
    g.gain.setValueAtTime(0.6, t + 1.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    const lfo = v.ctx.createOscillator();
    const amt = v.ctx.createGain();
    lfo.frequency.value = 9;
    amt.gain.value = 0.25;
    lfo.connect(amt).connect(g.gain);
    const src = v.ctx.createBufferSource();
    src.buffer = v.noiseBuf;
    src.connect(f).connect(g).connect(v.out);
    src.start(t, Math.random());
    src.stop(t + 2);
    lfo.start(t);
    lfo.stop(t + 2);
    v.tone(0, 45, 1.6, { to: 30, gain: 0.4, attack: 0.2 });
    for (const at of [0.5, 0.75, 1.05, 1.2]) v.knock(at, 180 + Math.random() * 120, 0.2);
  },
  eruption: (v) => {
    v.boom(0, 0.7, 1.4);
    v.noise(0.3, 2.2, { freq: 250, to: 60, gain: 0.35, attack: 0.3 });
    for (let i = 0; i < 10; i++) v.noise(0.4 + i * 0.16 + Math.random() * 0.1, 0.03, { type: 'highpass', freq: 2500, gain: 0.1 });
  },
  storm: (v) => {
    // wind rising and falling, then a thunderclap
    v.whoosh(0, 1.2, 400, 1500, 0.2);
    v.whoosh(0.6, 1.2, 1200, 500, 0.18);
    v.noise(0.7, 0.05, { type: 'highpass', freq: 1500, gain: 0.4 });
    v.boom(0.72, 0.45, 1.2);
  },
  defeat: (v) => {
    const line: [number, number, number][] = [
      [0, 0, 0.6],
      [0.65, -2, 0.6],
      [1.3, -4, 0.4],
      [1.75, -9, 1.2],
    ];
    for (const [at, s, d] of line) {
      v.brass(at, note(C4 + s), d, 0.08);
      v.drum(at, 55, 0.35, 0.8);
    }
  },
};

/** White noise for the filters to shape. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** Schedule one effect on any audio context (an OfflineAudioContext renders it to a buffer). */
export function scoreSfx(ctx: BaseAudioContext, out: AudioNode, id: SfxId, at = 0, noise = noiseBuffer(ctx)) {
  SCORES[id](new Voice(ctx, out, noise, at));
}

export const SFX_IDS = Object.keys(SCORES) as SfxId[];

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<SfxId, number>();
  /** nothing should be heard now (see rest) */
  private resting = false;
  /** a gesture came while resting: audio may start as soon as that ends */
  private asked = false;
  /** the context was told to run, and will in a moment */
  private waking = false;
  enabled = true;
  volume = 0.7;

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { enabled?: boolean; volume?: number } | null;
      if (saved) {
        this.enabled = saved.enabled ?? true;
        if (typeof saved.volume === 'number') this.volume = Math.min(1, Math.max(0, saved.volume));
      }
    } catch {
      /* no storage: keep the defaults */
    }
  }

  /** The page's audio context, once a gesture has created it (the music shares it). */
  get audioContext(): AudioContext | null {
    return this.ctx;
  }

  /** Browsers only allow audio after a user gesture: call this from one. */
  unlock() {
    this.asked = true;
    if (this.resting) return;
    const ctx = this.context();
    // an iPhone calls it 'interrupted' after a call or another app, not 'suspended'
    if (!ctx || ctx.state === 'running') return;
    this.waking = true;
    void ctx.resume().catch(() => {}).finally(() => (this.waking = false));
  }

  /**
   * Stop the audio clock, and everything scheduled on it, or let it go on from there.
   * Audio that runs costs processor time and battery even while nothing is heard.
   */
  rest(on: boolean) {
    if (on === this.resting) return;
    this.resting = on;
    if (on) void this.ctx?.suspend().catch(() => {});
    else if (this.asked) this.unlock();
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.persist();
    if (on) {
      this.rest(false);
      this.unlock();
    }
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    this.persist();
  }

  /** Play a sound now, or `delay` seconds from now. */
  play(id: SfxId, delay = 0) {
    if (!this.enabled) return;
    const ctx = this.context();
    if (!ctx || !this.master || !this.noiseBuf || (ctx.state !== 'running' && !this.waking)) return;
    const at = ctx.currentTime + delay + 0.01;
    if (at - (this.last.get(id) ?? -1) < MIN_GAP) return;
    this.last.set(id, at);
    scoreSfx(ctx, this.master, id, at, this.noiseBuf);
  }

  /** Play sounds one after another. */
  sequence(ids: SfxId[], gap = 0.15) {
    let at = 0;
    for (const id of ids) {
      this.play(id, at);
      at += (LENGTH[id] ?? 0.7) + gap;
    }
  }

  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
    if (!Ctor) return null;
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    this.noiseBuf = noiseBuffer(ctx);
    return ctx;
  }

  private persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ enabled: this.enabled, volume: this.volume }));
    } catch {
      /* ignore */
    }
  }
}

export const sfx = new Sfx();
