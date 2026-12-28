// Save games in localStorage: one autosave plus three manual slots.

import { Game } from '../core/game';

const PREFIX = 'stratagem:';
export const AUTOSAVE = 'autosave';
export const SLOTS = ['slot1', 'slot2', 'slot3'];

export interface SaveInfo {
  key: string;
  nation: string;
  turn: number;
  year: number;
  savedAt: number;
}

export function save(game: Game, key: string): boolean {
  try {
    const json = game.serialize();
    localStorage.setItem(PREFIX + key, json);
    const h = game.humanId;
    const info: SaveInfo = {
      key,
      nation: h >= 0 ? game.player(h).name : 'Observer',
      turn: game.s.turn,
      year: game.year(),
      savedAt: Date.now(),
    };
    localStorage.setItem(PREFIX + key + ':info', JSON.stringify(info));
    return true;
  } catch (e) {
    console.warn('Save failed', e);
    return false;
  }
}

export function load(key: string): Game | null {
  try {
    const json = localStorage.getItem(PREFIX + key);
    if (!json) return null;
    const game = Game.deserialize(json);
    // valid, and all-AI games are used for testing, but every screen shows the player's realm
    if (game.humanId < 0) throw new Error('No realm to play in this save');
    return game;
  } catch (e) {
    console.warn('Load failed', e);
    return null;
  }
}

/** What a slot holds; null if it is empty, damaged, or the browser refuses storage (which throws). */
export function info(key: string): SaveInfo | null {
  try {
    const s = JSON.parse(localStorage.getItem(PREFIX + key + ':info') ?? 'null') as SaveInfo | null;
    // the numbers are shown as they are
    return s && typeof s.nation === 'string' && [s.turn, s.year, s.savedAt].every(Number.isFinite) ? s : null;
  } catch {
    return null;
  }
}

export function remove(key: string) {
  localStorage.removeItem(PREFIX + key);
  localStorage.removeItem(PREFIX + key + ':info');
}
