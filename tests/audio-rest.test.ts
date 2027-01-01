import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sfx } from '../src/ui/sfx/synth';

/** A stand-in for the browser's audio context, which starts and stops when told. */
let made: FakeContext[] = [];
class FakeContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 10;
  constructor() {
    made.push(this);
  }
  private node = () => {
    const n = { gain: { value: 0 }, threshold: { value: 0 }, ratio: { value: 0 }, connect: (to: unknown) => to };
    return n;
  };
  createGain = this.node;
  createDynamicsCompressor = this.node;
  createBuffer = (_ch: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
  suspend = async () => void (this.state = 'suspended');
  resume = async () => void (this.state = 'running');
}

function audio(): Sfx {
  made = [];
  vi.stubGlobal('window', { AudioContext: FakeContext });
  return new Sfx();
}

describe('resting the audio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stops the clock, and a click meanwhile does not start it again', async () => {
    const sfx = audio();
    sfx.unlock();
    sfx.rest(true);
    expect(made[0].state).toBe('suspended');
    sfx.unlock();
    expect(made[0].state).toBe('suspended');
    sfx.rest(false);
    expect(made[0].state).toBe('running');
    expect(made).toHaveLength(1);
  });

  it('makes no audio at all for a player who keeps it off', () => {
    const sfx = audio();
    sfx.rest(true);
    sfx.unlock();
    expect(made).toHaveLength(0);
    // the click that switches it on may start it
    sfx.setEnabled(true);
    expect(made).toHaveLength(1);
  });

  it('does not start audio before the first gesture, which browsers refuse', () => {
    const sfx = audio();
    sfx.rest(true);
    sfx.rest(false);
    expect(made).toHaveLength(0);
  });

  it('wakes from an iPhone interruption at the next touch', () => {
    const sfx = audio();
    sfx.unlock();
    made[0].state = 'interrupted';
    sfx.unlock();
    expect(made[0].state).toBe('running');
  });
});
