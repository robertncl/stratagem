// Guided first game: a coach card walks a new player through the game in
// chapters: the land, research, cities, units, growing the realm, war and
// peace, and the long game. Each task step watches the game and moves on by
// itself once done; the others explain and wait for Next.

import { ALL_MAJORS } from '../core/data/nations';
import { RELIGIONS } from '../core/data/religions';
import { ERA_NAMES } from '../core/data/techs';
import { RESOURCES, ResourceId, TERRAIN } from '../core/data/terrain';
import { UNITS } from '../core/data/units';
import type { Game } from '../core/game';
import { distance, tilesInRadius } from '../core/hex';
import { borderThreshold, growthThreshold, isCoastal, tileYield } from '../core/rules/cities';
import { LUXURY_CULTURE, LUXURY_GOLD_PCT } from '../core/rules/resources';
import { findPath } from '../core/rules/movement';
import type { City } from '../core/types';
import { $, esc } from './dialogs';
import { faithIcon } from './render/faith';
import { act } from './input-mode';

/** The tutorial always plays the same map: France, easy, known world. */
export const TUTORIAL = { nation: 'france', seed: 7, difficulty: 'easy' as const };

export interface TutorialHost {
  readonly game: Game;
  /** id of the city whose panel is open, if any */
  openCity(): number | null;
  centerOn(tile: number): void;
  refresh(): void;
  toast(text: string, ms?: number): void;
  /** whether a dialog (by element id) is open */
  isOpen(dialogId: string): boolean;
}

export interface Step {
  /** the part of the game the step belongs to */
  chapter: string;
  title: string;
  body(t: Tutorial): string;
  /** the task is complete; steps without one are read and then Next */
  done?(t: Tutorial): boolean;
  /** element to make glow while the step is shown */
  glow?: string;
  /** tile to point at on the map */
  marker?(t: Tutorial): number;
  /** runs when the step is shown */
  enter?(t: Tutorial): void;
}

const kbd = (k: string) => `<kbd>${k}</kbd>`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

const STEPS: Step[] = [
  // ------------------------------------------------------------- the basics
  {
    chapter: 'The basics',
    title: 'Welcome, Your Majesty',
    body: (t) =>
      `<p>It is 1400, and you rule the <b>${esc(t.me.name)}</b> from Paris. This tutorial teaches the game in short chapters: the land, research, cities, units, growth, war and the long road to victory.</p>
       <p>${act(`Drag the map to pan (or use ${kbd('W')} ${kbd('A')} ${kbd('S')} ${kbd('D')} and the arrow keys), and use the mouse wheel or ${kbd('+')} / ${kbd('−')} to zoom.`, 'Drag the map to pan, and pinch it to zoom.')}</p>
       <p>Steps marked <b>Your move</b> wait for you to do something and move on by themselves. You can skip any step, go back, or close the tutorial with ✕.</p>`,
    marker: (t) => t.capital()?.tile ?? -1,
    enter: (t) => {
      const cap = t.capital();
      if (cap) t.host.centerOn(cap.tile);
    },
  },
  {
    chapter: 'The basics',
    title: 'The top bar',
    body: (t) =>
      `<p>Along the top, from the left:</p>
       <ul>
         <li><b>Science</b> a turn, which buys technologies.</li>
         <li><b>Gold</b> in the treasury, with the change each turn in brackets. Buildings and a large army cost upkeep.</li>
         <li><b>Culture</b> a turn, which pushes your borders out.</li>
         <li><b>Cities</b> and total <b>population</b>.</li>
         <li>Your realm's <b>faith</b>.</li>
       </ul>
       <p>On the right are the turn and the year. The game runs to <b>2050 AD</b>, with early turns covering more years than late ones. The buttons open Research, Diplomacy, the Empire overview, Help and the menu.</p>
       <p>France's gift is ${esc(t.traitText())}</p>`,
    glow: 'topbar',
  },
  {
    chapter: 'The basics',
    title: 'Reading the land',
    body: (t) => {
      const res = t.resourceSpot();
      const r = res >= 0 ? t.game.map.tiles[res].res : null;
      return `<p>${act('Hover', 'Hold a finger on')} any tile to see what it yields: <b>food</b> grows cities, <b>production</b> builds things, and <b>gold</b> fills the treasury. Grassland gives food, plains and forest give production, and hills and mountains help a defender (+50% and +75%). Rivers add gold.</p>
       <p>Some tiles hold a <b>resource</b>, worth more when a city works it.</p>
       <ul>
         <li><b>Bonus</b> (Wheat, Cattle, Fish): extra yield.</li>
         <li><b>Strategic</b> (Iron, Horses): needed to train swordsmen, knights and their like.</li>
         <li><b>Luxury</b> (Wine, Furs, Silver, Salt, Olives): every kind you hold enriches the whole realm.</li>
       </ul>
       ${r ? `<p>The marked tile holds <b>${esc(RESOURCES[r].name)}</b>. ${act('Hover', 'Hold')} it to see.</p>` : ''}`;
    },
    marker: (t) => t.resourceSpot(),
    enter: (t) => {
      const r = t.resourceSpot();
      if (r >= 0) t.host.centerOn(r);
    },
  },

  // -------------------------------------------------------------- knowledge
  {
    chapter: 'Knowledge',
    title: 'Choose your research',
    body: () =>
      `<p>Your scholars need a subject. ${act(`Click the research button in the top bar (or press ${kbd('T')})`, 'Tap the research button at the top')} and pick a technology that is available now.</p>
       <p>Each one unlocks units, buildings or wonders. <b>Pottery</b> (Granary: more food) and <b>Bronze Working</b> (Spearman: a sturdy defender) are good first picks. ${act('Hover a technology to see what it gives and needs.', 'Each card says what it gives and needs.')}</p>`,
    glow: 'tb-research',
    done: (t) => !!t.me.research || t.me.techs.length > 2,
  },
  {
    chapter: 'Knowledge',
    title: 'Plan ahead with a goal',
    body: () =>
      `<p>You needn't pick every technology yourself. Open the research screen again and ${act('click', 'tap')} a <b>locked</b> technology further along, such as <b>Feudalism</b> (Pikemen) or <b>Currency</b> (Markets). It becomes your <b>goal</b>.</p>
       <p>Research then works through the technologies on the way, cheapest first, and chooses each next step for you. The path is highlighted, with the turns it will take. <b>Clear goal</b> stops it.</p>`,
    glow: 'tb-research',
    done: (t) => !!t.me.researchGoal,
  },

  // ------------------------------------------------------------ your cities
  {
    chapter: 'Your cities',
    title: 'Open Paris',
    body: () => `<p>${act('Click', 'Tap')} <b>Paris</b> once to select it and again to open its panel. Everything about a city is run from there.</p>`,
    marker: (t) => t.capital()?.tile ?? -1,
    enter: (t) => {
      const cap = t.capital();
      if (cap) t.host.centerOn(cap.tile);
    },
    done: (t) => t.host.openCity() === t.capital()?.id,
  },
  {
    chapter: 'Your cities',
    title: 'How a city works',
    body: (t) => {
      const cap = t.capital();
      return `<p>A city's <b>citizens</b> each work one tile within two hexes; worked tiles are outlined on the map while the panel is open. Each citizen eats 2 food. Food left over fills the growth bar, and the city grows by one when it is full${cap ? ` (${esc(cap.name)} needs ${growthThreshold(cap.pop)} food to grow now)` : ''}. Each size up takes a little more.</p>
       <p><b>Production</b> goes into whatever the city is building. <b>Gold</b> and <b>science</b> go to the realm. <b>Culture</b> builds up and pushes the borders out: to two tiles at ${borderThreshold(1)} culture, then to three at ${borderThreshold(2)}. Land inside your borders is yours to work, and its resources count as yours.</p>`;
    },
    glow: 'city-panel',
  },
  {
    chapter: 'Your cities',
    title: 'Choose what Paris builds',
    body: () =>
      `<p>Pick something from the city's build list. Each entry shows its cost and how many turns it will take.</p>
       <ul>
         <li><b>Settler:</b> founds a new city. More cities is the surest way to grow. A city must reach size 2 to train one, and it shrinks by one when the Settler leaves.</li>
         <li><b>Units:</b> defend you, explore and fight.</li>
         <li><b>Buildings:</b> stay in the city for good. A Granary helps it grow, a Library adds science, a Market adds gold, and Walls help defence. Most cost a little gold each turn in upkeep.</li>
         <li><b>Wealth:</b> turns half the city's production into gold when there's nothing to build.</li>
       </ul>`,
    marker: (t) => t.capital()?.tile ?? -1,
    done: (t) => !!t.capital()?.build,
  },
  {
    chapter: 'Your cities',
    title: 'City focus',
    body: () =>
      `<p>The <b>focus</b> buttons in the city panel decide which tiles the citizens work.</p>
       <ul>
         <li><b>Balanced:</b> a bit of everything.</li>
         <li><b>Food:</b> grow quickly.</li>
         <li><b>Production:</b> build quickly.</li>
         <li><b>Gold:</b> fill the treasury.</li>
       </ul>
       <p>Try one now and watch the yields and the outlined tiles change. A young city usually does best on Balanced or Food: every citizen it adds works another tile.</p>`,
    marker: (t) => t.capital()?.tile ?? -1,
    enter: (t) => (t.focusStart = t.capital()?.focus ?? 'balanced'),
    done: (t) => (t.capital()?.focus ?? 'balanced') !== t.focusStart,
  },

  // ------------------------------------------------------------------ units
  {
    chapter: 'Units',
    title: 'Explore with the Scout',
    body: () =>
      `<p>${act(`Press ${kbd('Space')} until your <b>Scout</b> is selected, or click it next to Paris. Then <b>right-click</b> a far-off tile to send it there.`, 'Tap your <b>Scout</b> next to Paris to select it. Then <b>tap</b> a far-off tile to see the path, and tap it <b>again</b> to send the Scout there.')}</p>
       <p>${act('Hover a tile first to preview the path; the', 'The')} numbers mark where each turn ends. A unit with a long order keeps walking each turn until it arrives. Most units pay 2 movement for forests and hills, but Scouts pay just 1 for any land.</p>`,
    marker: (t) => t.scout()?.tile ?? -1,
    enter: (t) => {
      const s = t.scout();
      t.scoutStart = s ? s.tile : -1;
    },
    done: (t) => {
      const s = t.scout();
      return !s || s.tile !== t.scoutStart || s.goto !== null || s.moves < UNITS.scout.moves;
    },
  },
  {
    chapter: 'Units',
    title: 'Guard the capital',
    body: () =>
      `<p>${act(
        `Two <b>Levies</b> stand in Paris. Select one (click Paris once, or press ${kbd('Space')}) and press ${kbd('F')} to <b>fortify</b>: it digs in for +25% defence and stops asking for orders. ${kbd('S')} puts a unit to sleep instead, and ${kbd('Space')} skips it for this turn.`,
        'Two <b>Levies</b> stand in Paris. Select one (tap Paris once) and tap <b>Fortify</b>: it digs in for +25% defence and stops asking for orders. <b>Sleep</b> puts a unit to sleep instead, and <b>Skip</b> passes it over for this turn.',
      )}</p>
       <p>An empty city falls to the first enemy that walks in, so never leave one unguarded. Units in a city already have the fortified bonus, and Walls add more.</p>`,
    marker: (t) => t.capital()?.tile ?? -1,
    done: (t) => t.game.unitsOf(t.me.id).some((u) => u.type === 'levy' && (u.fortified || u.sleeping)),
  },
  {
    chapter: 'Units',
    title: 'End the turn',
    body: () =>
      `<p>The button in the bottom-right corner always names the next thing that needs you: research, production, or a unit waiting for orders. ${act('Click', 'Tap')} it to deal with each in turn.</p>
       <p>When it says <b>End Turn</b>, ${act(`click it or press ${kbd('Enter')}`, 'tap it')}. The rival realms move, and your cities grow and build. News of your realm appears on the left, and the <b>Chronicle</b> at the bottom keeps the history of the world.</p>`,
    glow: 'btn-endturn',
    enter: (t) => (t.turnStart = t.game.s.turn),
    done: (t) => t.game.s.turn > t.turnStart,
  },

  // ------------------------------------------------------- growing the realm
  {
    chapter: 'Growing the realm',
    title: 'Found a second city',
    body: (t) =>
      `<p>Your <b>Settler</b> founds new cities. The marked tile is a good site: fertile land${t.siteNote()}, three tiles from Paris (cities must be at least three tiles apart).</p>
       <p>${act(`Select the Settler, right-click the marked tile, and press ${kbd('B')} (<b>Found city</b>) once it arrives.`, 'Select the Settler, tap the marked tile twice, and tap <b>Found city</b> once it arrives.')} It may take a turn or two, so end the turn while it travels.</p>
       <p>A good site has food to grow on, some hills or forest for production, and room that no other city works. A river or the coast is a bonus.</p>`,
    marker: (t) => t.site(),
    enter: (t) => {
      const s = t.site();
      if (s >= 0) t.host.centerOn(s);
    },
    done: (t) => t.game.citiesOf(t.me.id).length >= 2,
  },
  {
    chapter: 'Growing the realm',
    title: 'Run your new city',
    body: (t) =>
      `<p>${esc(t.newCity()?.name ?? 'Your new city')} is yours. Open it (${act('click', 'tap')} it twice) and choose what it builds.</p>
       <p>A new city is small and slow. A <b>Levy</b> to guard it, then a <b>Granary</b> or another <b>Settler</b>, is a sound start. Keep founding cities while there is good land nearby: your rivals will claim it otherwise.</p>`,
    marker: (t) => t.newCity()?.tile ?? -1,
    enter: (t) => {
      const c = t.newCity();
      if (c) t.host.centerOn(c.tile);
    },
    done: (t) => !!t.newCity()?.build,
  },
  {
    chapter: 'Growing the realm',
    title: 'Resources within your borders',
    body: (t) => {
      const strat = t.strategicNote();
      return `<p><b>Iron</b> and <b>Horses</b> only count inside your borders. Without Horses you can't train mounted units, and without Iron no swordsmen or cannon. The city panel names any unit held back for want of one. ${strat}</p>
       <p>Every <b>kind</b> of luxury you hold adds +${pct(LUXURY_GOLD_PCT)} gold in every city and +${LUXURY_CULTURE} culture in the capital. Variety is what pays: a second vineyard adds only its own tile.</p>
       <p>Later buildings raise what resources yield. A Granary adds food on Wheat and Cattle, a Harbor gold on Fish, and a Market gold on luxuries.</p>`;
    },
    marker: (t) => t.strategicSpot(),
    enter: (t) => {
      const s = t.strategicSpot();
      if (s >= 0) t.host.centerOn(s);
    },
  },
  {
    chapter: 'Growing the realm',
    title: 'The Empire screen',
    body: () =>
      `<p>Open the <b>Empire</b> screen (the button in the top bar${act(`, or ${kbd('E')}`, '')}). It lists every city with its size, food, production, gold and science, and what it is building. ${act('Click', 'Tap')} a row to jump to that city.</p>
       <p>It also shows the luxuries you hold and those still to find. Check it every few turns: it is the quickest way to spot a city sitting idle.</p>`,
    glow: 'btn-empire',
    done: (t) => t.host.isOpen('dlg-empire'),
  },
  {
    chapter: 'Growing the realm',
    title: 'Gold and upkeep',
    body: (t) =>
      `<p>Your income is the gold your cities make, less <b>upkeep</b>. Most buildings cost 1–4 gold a turn. Units are free up to three, plus one for each city (${3 + t.game.citiesOf(t.me.id).length} for you now); each one beyond that costs 1 gold. If the treasury runs dry, a unit deserts.</p>
       <p>Spare gold can hurry production: the <b>Buy</b> button in a city panel finishes the current item at once, at about 2 gold for each point of production still needed. Wonders can't be bought. Buying a defender for a threatened city often saves it.</p>`,
    glow: 'tb-gold',
  },

  // ------------------------------------------------------------- war & peace
  {
    chapter: 'War and peace',
    title: 'How battles are won',
    body: () =>
      `<p>With a unit selected, ${act('hover', 'tap')} an enemy to see the <b>odds</b>: the damage each side should take. ${act('Right-click to attack.', 'Tap it again to attack.')} A unit's attack is set against the defender's defence, and the defender gets:</p>
       <ul>
         <li>its terrain: hills +50%, forest +25%, mountains +75%</li>
         <li>+25% if fortified or in a city, and more for walls</li>
         <li>+25% if a veteran</li>
       </ul>
       <p>Wounded units fight at reduced strength. <b>Archers</b> and <b>siege engines</b> strike from two tiles away and take no damage back. Spearmen and pikemen are strong against horsemen.</p>
       <p>A unit that rests heals: 20 health a turn in a city, 15 on your land, less abroad. Bring the wounded home before they are lost.</p>`,
  },
  {
    chapter: 'War and peace',
    title: 'Diplomacy',
    body: () =>
      `<p>Open the <b>Diplomacy</b> screen${act(` (${kbd('D')})`, '')}. It shows every realm's ruler, faith, army and score, and whether you are at war. From here you can declare war or sue for peace. Peace treaties last at least 10 turns.</p>
       <p>Alongside the great powers live <b>independent states</b>, small realms that defend themselves but never threaten the world. Rivals that lose a war will offer peace, and you decide whether to accept.</p>
       <p>To take a city, destroy every defender, then march a melee or mounted unit in. A captured city is in <b>unrest</b> for a few turns and produces nothing.</p>`,
    glow: 'btn-diplomacy',
    done: (t) => t.host.isOpen('dlg-diplo'),
  },
  {
    chapter: 'War and peace',
    title: 'Faith',
    body: (t) => {
      const rel = t.me.religion ?? 'catholic';
      return `<p>The badge on each city's name shows its faith. ${esc(t.me.adjective)} cities follow ${faithIcon(rel, 13)} <b>${RELIGIONS[rel].name}</b>: ${RELIGIONS[rel].effectText} each. Cities of another faith are in <b>dissent</b> and lose 20% production.</p>
       <p>Cities press their faith on their neighbours, and Temples make them press harder. After <b>Theology</b>, train <b>Missionaries</b> and ${act(`press ${kbd('P')}`, 'tap <b>Preach</b>')} next to a city to convert it. Rome and Tunis are holy cities, and the Reformation comes with <b>Printing Press</b>.</p>`;
    },
    marker: (t) => t.capital()?.tile ?? -1,
  },

  // ----------------------------------------------------------- the long game
  {
    chapter: 'The long game',
    title: 'Wonders and the ages',
    body: () =>
      `<p>Technology carries you through ${ERA_NAMES.length - 1} eras, through the Middle Ages to the Space Age. Each era brings stronger units: replace old ones, or they will lose to modern armies.</p>
       <p><b>Wonders</b> are great works that only one realm in the world can build, and they give a lasting gift. If a rival finishes one first, your production moves to the next item. Build them in your most productive city.</p>
       <p>Later still come the <b>space race</b> and, after Nuclear Fission, the bomb. From turn 20, <b>natural disasters</b> may strike any realm: plague, famine, floods, earthquakes, eruptions and storms at sea. They never destroy a city.</p>`,
  },
  {
    chapter: 'The long game',
    title: 'Paths to victory',
    body: () =>
      `<p>There are four ways to win:</p>
       <ul>
         <li><b>Conquest:</b> outlast every great power.</li>
         <li><b>Domination:</b> hold every original capital.</li>
         <li><b>Space:</b> be the first to land a colony ship on a new world.</li>
         <li><b>Score:</b> lead when the last turn ends, in 2050 AD. Score counts your cities, citizens, techs, wonders and land.</li>
       </ul>
       <p>A good rhythm: expand early, keep every city building something, defend your borders, and research toward what you need next.</p>
       <p>${act(`Press ${kbd('H')} for help and the keyboard shortcuts at any time, and ${kbd('Esc')} for the menu.`, 'Open <b>Help</b> from the top bar at any time, and the <b>Menu</b> to save or load.')} The full game guide is linked from Help. The realm is yours. Good luck!</p>`,
    glow: 'btn-help',
  },
];

/** The tutorial's steps, for tests. */
export const TUTORIAL_STEPS: readonly Step[] = STEPS;

export class Tutorial {
  index = -1;
  scoutStart = -1;
  turnStart = 0;
  focusStart = 'balanced';
  private siteTile = -1;
  private secondCity = -1;
  private completed = false;
  private advanceTimer = 0;
  /** opening a dialog doesn't refresh the interface, so steps are also checked twice a second */
  private poll = 0;
  private glowing: HTMLElement | null = null;
  private el = $('coach');

  constructor(readonly host: TutorialHost) {
    this.el.onclick = (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-tut]')?.dataset.tut;
      if (act === 'next') this.next();
      else if (act === 'back') this.go(this.index - 1);
      else if (act === 'end') this.close(false);
    };
    this.go(0);
    this.poll = window.setInterval(() => this.update(), 500);
  }

  get game(): Game {
    return this.host.game;
  }

  get me() {
    return this.game.player(this.game.humanId);
  }

  capital(): City | undefined {
    return this.game.capitalOf(this.me.id);
  }

  scout() {
    return this.game.unitsOf(this.me.id).find((u) => u.type === 'scout');
  }

  newCity(): City | undefined {
    const c = this.game.city(this.secondCity);
    if (c && c.owner === this.me.id) return c;
    const mine = this.game.citiesOf(this.me.id).filter((x) => !x.isCapital);
    const found = mine.sort((a, b) => b.founded - a.founded || b.id - a.id)[0];
    this.secondCity = found ? found.id : -1;
    return found;
  }

  /** A good city site for the settler, kept while it stays valid. */
  site(): number {
    const g = this.game;
    const settler = g.unitsOf(this.me.id).find((u) => u.type === 'settler');
    if (!settler) return -1;
    if (this.siteTile >= 0 && this.validSite(this.siteTile)) return this.siteTile;
    let best = -1;
    let bestScore = -Infinity;
    for (const t of tilesInRadius(g.map, settler.tile, 5)) {
      if (!this.validSite(t)) continue;
      let s = 0;
      for (const n of tilesInRadius(g.map, t, 2)) {
        const tile = g.map.tiles[n];
        if (tile.owner !== -1 && tile.owner !== this.me.id) continue;
        if (tile.city !== -1 && n !== t) continue;
        const y = tileYield(g, n);
        s += y.food * 1.4 + y.prod + y.gold * 0.6;
      }
      if (g.map.tiles[t].river) s += 3;
      if (isCoastal(g, t)) s += 2;
      s -= distance(g.map, settler.tile, t) * 2;
      if (s > bestScore && findPath(g, settler, t, { maxNodes: 3000 })) {
        bestScore = s;
        best = t;
      }
    }
    this.siteTile = best;
    return best;
  }

  /** France's national gift, as the nation screen words it. */
  traitText(): string {
    return ALL_MAJORS.find((n) => n.id === this.me.nation)?.traitText ?? '';
  }

  /** The nearest resource to the capital, a strategic one if there is one close by. */
  resourceSpot(): number {
    return this.strategicSpot() >= 0 ? this.strategicSpot() : this.nearest((r) => !!r);
  }

  /** The nearest Iron or Horses to the capital that isn't another realm's. */
  strategicSpot(): number {
    return this.nearest((r) => !!r && RESOURCES[r].kind === 'strategic');
  }

  strategicNote(): string {
    const t = this.strategicSpot();
    if (t < 0) return '';
    const tile = this.game.map.tiles[t];
    const name = RESOURCES[tile.res!].name;
    return tile.owner === this.me.id
      ? `The marked ${esc(name)} is already inside your borders.`
      : `The marked ${esc(name)} lies just beyond your borders: let them grow, or found a city near it, to bring it in.`;
  }

  private nearest(want: (r: ResourceId | null) => boolean): number {
    const g = this.game;
    const cap = this.capital();
    if (!cap) return -1;
    let best = -1;
    let bd = Infinity;
    for (const t of tilesInRadius(g.map, cap.tile, 5)) {
      const tile = g.map.tiles[t];
      if (!want(tile.res) || (tile.owner !== -1 && tile.owner !== this.me.id)) continue;
      const d = distance(g.map, cap.tile, t);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  siteNote(): string {
    const t = this.site();
    if (t < 0) return '';
    const notes = [this.game.map.tiles[t].river ? 'a river for gold and quick travel' : '', isCoastal(this.game, t) ? 'the sea for a harbour' : ''].filter(Boolean);
    return notes.length ? `, ${notes.join(' and ')}` : '';
  }

  private validSite(t: number): boolean {
    const g = this.game;
    const tile = g.map.tiles[t];
    if (TERRAIN[tile.t].water || tile.t === 'mountains') return false;
    if (tile.owner !== -1 && tile.owner !== this.me.id) return false;
    if (g.unitsAt(t).some((u) => u.owner !== this.me.id)) return false;
    return g.s.cities.every((c) => distance(g.map, c.tile, t) >= 3);
  }

  /** The tile the current step points at, for the map overlay. */
  get marker(): number {
    const step = STEPS[this.index];
    return step?.marker ? step.marker(this) : -1;
  }

  private go(i: number) {
    if (i < 0 || i >= STEPS.length) return;
    window.clearTimeout(this.advanceTimer);
    this.index = i;
    this.completed = false;
    STEPS[i].enter?.(this);
    this.render();
    this.host.refresh();
  }

  private next() {
    if (this.index >= STEPS.length - 1) return this.close(true);
    this.go(this.index + 1);
  }

  /** Called after every UI refresh: checks whether the task is done. */
  update() {
    const step = STEPS[this.index];
    if (!step || this.completed || !step.done?.(this)) return;
    this.completed = true;
    this.render();
    const at = this.index;
    this.advanceTimer = window.setTimeout(() => {
      if (this.index === at) this.next();
    }, 1100);
  }

  private render() {
    const step = STEPS[this.index];
    this.glowing?.classList.remove('tut-glow');
    this.glowing = step.glow && !this.completed ? document.getElementById(step.glow) : null;
    this.glowing?.classList.add('tut-glow');
    const last = this.index === STEPS.length - 1;
    const task = !!step.done;
    const status = task ? (this.completed ? '<div class="tut-status done">✓ Done</div>' : '<div class="tut-status">Your move</div>') : '';
    this.el.innerHTML = `
      <div class="tut-head"><span class="tut-count">${esc(step.chapter)} · ${this.index + 1} of ${STEPS.length}</span>
        <button class="close" data-tut="end" aria-label="End tutorial" title="End tutorial">✕</button></div>
      <h2>${step.title}</h2>
      <div class="tut-body">${step.body(this)}</div>
      ${status}
      <div class="tut-dots" aria-hidden="true">${STEPS.map((_, k) => `<i class="${k < this.index ? 'past' : k === this.index ? 'now' : ''}"></i>`).join('')}</div>
      <div class="row-end">
        ${this.index > 0 ? '<button data-tut="back">Back</button>' : ''}
        <button data-tut="next" class="${!task || this.completed ? 'primary' : ''}">${last ? 'Finish' : task && !this.completed ? 'Skip step' : 'Next'}</button>
      </div>`;
    this.el.hidden = false;
  }

  /** Hide the coach; `finished` when the player reached the end. */
  close(finished: boolean) {
    window.clearTimeout(this.advanceTimer);
    window.clearInterval(this.poll);
    this.glowing?.classList.remove('tut-glow');
    this.el.hidden = true;
    this.el.innerHTML = '';
    this.el.onclick = null;
    this.index = -1;
    if (finished) this.host.toast('Tutorial complete. The realm is yours!', 4000);
    this.onClose?.();
    this.host.refresh();
  }

  onClose?: () => void;
}
