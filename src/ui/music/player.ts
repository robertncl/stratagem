// Plays the soundtrack: composes a piece for the scene (the main theme in the
// menu, in the manner of the realm being chosen once there is one; in game the
// era's music as the player's people would play it, darker when at war),
// schedules its notes a
// little ahead of time, rests between pieces, and fades out when the mood turns.

import type { CultureId } from './cultures';
import { compose, Mood, Piece, pieceSeconds, StyleId } from './score';
import { hallImpulse, INSTRUMENTS, NoteOut } from './instruments';
import { sfx } from '../sfx/synth';

const STORE_KEY = 'stratagem:music';
/** notes are scheduled this far ahead (s) */
const LOOKAHEAD = 1.6;
const TICK_MS = 250;
/** time for a piece to fade when the scene changes (s) */
const FADE = 2.5;
/** the orchestra is mixed quietly so chords don't clip; this brings it up to the effects' level */
const MAKEUP = 2.6;

export type Scene = { kind: 'menu'; culture?: CultureId } | { kind: 'game'; style: StyleId; mood: Mood; culture?: CultureId } | { kind: 'silent' };

interface Playing {
  piece: Piece;
  scene: Scene;
  /** audio-clock time of beat 0 */
  start: number;
  /** next note to schedule */
  next: number;
  /** this piece's own volume, for fading it alone */
  gain: GainNode;
}

/** Scenes with the same key share their music: a new era waits for the next piece, but a new mood or realm does not. */
const sceneKey = (s: Scene) => (s.kind === 'game' ? `game:${s.mood}:${s.culture ?? ''}` : s.kind === 'menu' ? `menu:${s.culture ?? ''}` : s.kind);

export class Music {
  enabled = true;
  volume = 0.5;
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private scene: Scene = { kind: 'silent' };
  private playing: Playing | null = null;
  /** audio-clock time when the next piece may begin */
  private restUntil = 0;
  private timer = 0;
  private count = 0;

  /** `audio` hands over the page's audio context once a gesture has unlocked it. */
  constructor(private audio: () => AudioContext | null) {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { enabled?: boolean; volume?: number } | null;
      if (saved) {
        this.enabled = saved.enabled ?? true;
        if (typeof saved.volume === 'number') this.volume = Math.min(1, Math.max(0, saved.volume));
      }
    } catch {
      /* no storage: keep the defaults */
    }
    this.count = Math.floor(Math.random() * 1000);
  }

  /** What should be playing. A change of mood, realm or scene fades the current piece; a new era waits for the next one. */
  setScene(scene: Scene) {
    const changed = sceneKey(scene) !== sceneKey(this.scene);
    this.scene = scene;
    if (!changed) return;
    this.fadeOut(scene.kind === 'menu' ? 1 : 2.5);
    this.ensureTimer();
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.persist();
    if (!on) this.fadeOut(0);
    this.ensureTimer();
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume * MAKEUP, this.ctx.currentTime, 0.05);
    this.persist();
  }

  /** The piece now playing, if any (for display and debugging). */
  get current(): Piece | null {
    return this.playing?.piece ?? null;
  }

  private ensureTimer() {
    if (typeof window === 'undefined' || this.timer) return;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  private setup(): boolean {
    if (this.ctx) return this.ctx.state === 'running';
    const ctx = this.audio();
    if (!ctx) return false;
    this.ctx = ctx;
    this.noise = noiseBuffer(ctx);
    // notes → bus → (dry + hall) → master → compressor → speakers
    const bus = ctx.createGain();
    const master = ctx.createGain();
    master.gain.value = this.volume * MAKEUP;
    const dry = ctx.createGain();
    dry.gain.value = 0.8;
    const hall = ctx.createConvolver();
    hall.buffer = hallImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    bus.connect(dry).connect(master);
    bus.connect(hall).connect(wet).connect(master);
    master.connect(comp).connect(ctx.destination);
    this.bus = bus;
    this.master = master;
    return ctx.state === 'running';
  }

  private tick() {
    if (!this.setup()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const p = this.playing;
    if (p) {
      this.schedule(p, now);
      const end = p.start + pieceSeconds(p.piece) + 4;
      if (now > end) {
        p.gain.disconnect();
        this.playing = null;
        // war music rests briefly; peace lets the world breathe
        const s = this.scene;
        this.restUntil = now + (s.kind === 'game' && s.mood === 'war' ? 3 + Math.random() * 4 : 8 + Math.random() * 12);
      }
      return;
    }
    if (!this.enabled || this.scene.kind === 'silent' || now < this.restUntil) {
      if (!this.enabled) this.stopTimer();
      return;
    }
    this.begin(this.scene, now);
  }

  private begin(scene: Scene, now: number) {
    const piece = scene.kind === 'game' ? compose(scene.style, scene.mood, this.count++, scene.culture) : compose('theme', 'peace', 1 + (this.count++ % 3), scene.kind === 'menu' ? scene.culture : undefined);
    const gain = this.ctx!.createGain();
    gain.connect(this.bus!);
    this.playing = { piece, scene, start: now + 0.3, next: 0, gain };
    this.schedule(this.playing, now);
  }

  private schedule(p: Playing, now: number) {
    const spb = 60 / p.piece.bpm;
    const out: NoteOut = { ctx: this.ctx!, out: p.gain, noise: this.noise! };
    const notes = p.piece.notes;
    while (p.next < notes.length) {
      const n = notes[p.next];
      const when = p.start + n.t * spb;
      if (when > now + LOOKAHEAD) break;
      p.next++;
      if (when < now - 0.05) continue;
      // a touch of human looseness, except on the drums
      const jitter = n.inst === 'drum' || n.inst === 'timpani' ? 0 : (Math.random() - 0.5) * 0.02;
      INSTRUMENTS[n.inst](out, n.midi, Math.max(now + 0.01, when + jitter), n.dur * spb, n.vel);
    }
  }

  /** Fade out the piece now playing; the next starts after `rest` seconds. */
  private fadeOut(rest: number) {
    const p = this.playing;
    if (!p || !this.ctx) return;
    const now = this.ctx.currentTime;
    p.gain.gain.setValueAtTime(p.gain.gain.value, now);
    p.gain.gain.linearRampToValueAtTime(0, now + FADE);
    window.setTimeout(() => p.gain.disconnect(), (FADE + 0.5) * 1000);
    this.playing = null;
    this.restUntil = now + FADE + rest;
  }

  private stopTimer() {
    if (this.timer) window.clearInterval(this.timer);
    this.timer = 0;
  }

  private persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ enabled: this.enabled, volume: this.volume }));
    } catch {
      /* ignore */
    }
  }
}

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** The soundtrack, on the audio context the sound effects unlock. */
export const music = new Music(() => sfx.audioContext);
