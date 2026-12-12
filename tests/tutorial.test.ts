import { describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import { RESOURCES, TERRAIN } from '../src/core/data/terrain';
import { neighbors } from '../src/core/hex';
import { createGame } from '../src/core/setup';
import { TUTORIAL, TUTORIAL_STEPS, Tutorial, TutorialHost } from '../src/ui/tutorial';

// The coach card needs a page, so the steps are driven here through a stand-in
// for the interface: the real tutorial game, without the DOM.
function setup() {
  const game = createGame({ humanNation: TUTORIAL.nation, difficulty: TUTORIAL.difficulty, seed: TUTORIAL.seed, revealMap: true });
  const ui = { city: null as number | null, open: new Set<string>() };
  const host: TutorialHost = {
    game,
    openCity: () => ui.city,
    centerOn: () => {},
    refresh: () => {},
    toast: () => {},
    isOpen: (id) => ui.open.has(id),
  };
  // skip the constructor, which builds the card on the page
  const t: Tutorial = Object.assign(Object.create(Tutorial.prototype), {
    host,
    index: 0,
    scoutStart: -1,
    turnStart: 0,
    focusStart: 'balanced',
    siteTile: -1,
    secondCity: -1,
  });
  const g = game;
  const me = g.humanId;
  const step = (title: string) => {
    const s = TUTORIAL_STEPS.find((x) => x.title === title);
    if (!s) throw new Error(`no step "${title}"`);
    s.enter?.(t);
    return s;
  };
  return { g, me, t, ui, step };
}

describe('tutorial', () => {
  it('teaches in chapters, and every step reads cleanly', () => {
    const { t } = setup();
    expect(TUTORIAL_STEPS.length).toBeGreaterThanOrEqual(20);
    const chapters = [...new Set(TUTORIAL_STEPS.map((s) => s.chapter))];
    expect(chapters).toEqual(['The basics', 'Knowledge', 'Your cities', 'Units', 'Growing the realm', 'War and peace', 'The long game']);
    for (const s of TUTORIAL_STEPS) {
      s.enter?.(t);
      const html = s.body(t);
      expect(html.length, s.title).toBeGreaterThan(100);
      expect(html, s.title).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it('speaks to a finger on a touch screen: no clicks, hovering or keys', () => {
    const { t } = setup();
    const read = () => TUTORIAL_STEPS.map((s) => (s.enter?.(t), s.body(t))).join('\n');
    expect(read()).toMatch(/right-click/i);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }));
    try {
      const html = read();
      expect(html).not.toMatch(/click|hover|<kbd>/i);
      expect(html).toMatch(/\btap\b/i);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('only makes elements glow that the page has', () => {
    const page = fs.readFileSync('index.html', 'utf8');
    for (const s of TUTORIAL_STEPS) if (s.glow) expect(page, s.title).toContain(`id="${s.glow}"`);
    for (const id of ['dlg-empire', 'dlg-diplo']) expect(page).toContain(`id="${id}"`);
  });

  it('points at real resources near Paris', () => {
    const { g, t, step } = setup();
    const land = step('Reading the land');
    const spot = land.marker!(t);
    expect(spot).toBeGreaterThanOrEqual(0);
    expect(land.body(t)).toContain(RESOURCES[g.map.tiles[spot].res!].name);
    // every great power has iron and horses near its capital, so there's one to show
    const res = step('Resources within your borders');
    expect(RESOURCES[g.map.tiles[res.marker!(t)].res!].kind).toBe('strategic');
    expect(t.traitText()).toContain('Grandeur');
  });

  it('moves on when the player does each task', () => {
    const { g, me, t, ui, step } = setup();
    const p = g.player(me);
    const paris = g.capitalOf(me)!;
    const check = (title: string, act: () => void) => {
      const s = step(title);
      expect(s.done!(t), `${title} before`).toBe(false);
      act();
      expect(s.done!(t), `${title} after`).toBe(true);
    };
    check('Choose your research', () => g.setResearch(me, g.availableTechs(me)[0]));
    check('Plan ahead with a goal', () => g.setResearchGoal(me, 'feudalism'));
    check('Open Paris', () => (ui.city = paris.id));
    check('Choose what Paris builds', () => g.setBuild(paris, { kind: 'unit', id: 'settler' }));
    check('City focus', () => g.setFocus(paris, 'food'));
    check('Explore with the Scout', () => {
      const scout = g.unitsOf(me).find((u) => u.type === 'scout')!;
      const next = neighbors(g.map, scout.tile).find((n) => !TERRAIN[g.map.tiles[n].t].water && !g.unitsAt(n).length)!;
      g.moveUnit(scout, next);
    });
    check('Guard the capital', () => g.fortify(g.unitsOf(me).find((u) => u.type === 'levy')!));
    check('End the turn', () => g.endTurn());
    check('Found a second city', () => {
      const settler = g.unitsOf(me).find((u) => u.type === 'settler')!;
      const site = t.site();
      expect(site).toBeGreaterThanOrEqual(0);
      g.createCity(me, site, 1);
      g.removeUnit(settler);
    });
    check('Run your new city', () => g.setBuild(t.newCity()!, { kind: 'unit', id: 'levy' }));
    check('The Empire screen', () => ui.open.add('dlg-empire'));
    check('Diplomacy', () => ui.open.add('dlg-diplo'));
    expect(p.researchGoal).toBe('feudalism');
  });
});
