import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetSprites, onContextRestored, resourceSprite, unitSprite, warmUp } from '../src/ui/render/three/models';

// a stand-in for the WebGL renderer, whose context the tests take away
const gl = vi.hoisted(() => ({ lost: false, losesInBake: false, bakes: 0, giveBack: () => {} }));
vi.mock('../src/ui/render/three/baker', () => ({
  Baker: class {
    constructor(onRestored: () => void) {
      gl.giveBack = () => {
        gl.lost = false;
        onRestored();
      };
    }
    get lost() {
      return gl.lost;
    }
    async warmUp() {}
    bake(_model: unknown, ppu: number) {
      gl.bakes++;
      if (gl.losesInBake) gl.lost = true;
      return { canvas: { width: 10, height: 10 }, ox: 0, oy: 0, ppu };
    }
  },
}));

const levy = (ppu: number) => unitSprite('levy', '#2f62c8', false, ppu, true);

describe('model sprites when the browser takes the graphics context away', () => {
  beforeEach(() => {
    forgetSprites();
    Object.assign(gl, { lost: false, losesInBake: false, bakes: 0 });
  });

  it('bakes each size once', () => {
    expect(levy(2)).toMatchObject({ exact: true, sprite: { ppu: 2 } });
    expect(levy(2)).toMatchObject({ exact: true, sprite: { ppu: 2 } });
    expect(gl.bakes).toBe(1);
  });

  it('keeps nothing of the sprite it warms up with', async () => {
    await warmUp();
    expect(unitSprite('levy', '#888888', false, 1, false).sprite).toBeNull();
  });

  it('stands in with another size, bakes nothing and does not ask to be called again', () => {
    levy(2);
    gl.lost = true;
    expect(levy(4)).toMatchObject({ exact: true, sprite: { ppu: 2 } });
    expect(gl.bakes).toBe(1);
    // with nothing to stand in, the caller draws its flat version
    expect(resourceSprite('iron', 2)).toBeNull();
  });

  it('bakes again once the context is back, and says so', () => {
    levy(2);
    gl.lost = true;
    levy(4);
    const back = vi.fn();
    onContextRestored(back);
    gl.giveBack();
    expect(back).toHaveBeenCalledOnce();
    expect(levy(4)).toMatchObject({ exact: true, sprite: { ppu: 4 } });
  });

  it('does not keep a sprite whose context went while it was baking', () => {
    levy(2);
    gl.losesInBake = true;
    expect(levy(4).sprite?.ppu).toBe(2);
    gl.losesInBake = false;
    gl.giveBack();
    expect(levy(4).sprite?.ppu).toBe(4);
    expect(gl.bakes).toBe(3);
  });
});
