import { afterEach, describe, expect, it, vi } from 'vitest';
import { installInputMode, usingTab } from '../src/ui/input-mode';

afterEach(() => vi.unstubAllGlobals());

describe('buttons and hotkeys', () => {
  it('knows whether the player got to a button with Tab or with the pointer', () => {
    const page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('document', { body: { classList: { toggle() {} } } });
    const press = (key: string) => page.dispatchEvent(Object.assign(new Event('keydown'), { key }));
    const click = () => page.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse' }));
    installInputMode();
    expect(usingTab()).toBe(false);
    press('Enter');
    expect(usingTab()).toBe(false);
    press('Tab');
    press('Enter');
    expect(usingTab()).toBe(true);
    click();
    expect(usingTab()).toBe(false);
  });
});
