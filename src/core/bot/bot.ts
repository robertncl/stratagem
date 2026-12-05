// A stand-in for the human player, for testing: it plays the human's realm
// through the same commands the interface gives a person (set research or a
// research goal, choose builds and city focus, buy, move with multi-turn
// orders, attack, found cities, preach, answer peace offers, declare war),
// so a whole game can be played through the paths the AI never takes.
//
// It plays plainly but well enough to last: it expands, builds up, defends
// its cities and goes to war when it is clearly the stronger. It keeps its
// own random numbers, so the game's dice roll as they would for a person.

import { BUILDINGS } from '../data/buildings';
import { TECH_LIST } from '../data/techs';
import { TERRAIN } from '../data/terrain';
import { UNITS, UnitDef, isMilitary, isRanged } from '../data/units';
import type { Game } from '../game';
import { distance, tilesInRadius } from '../hex';
import { Rng } from '../rng';
import { availableBuilds, buyCost, canBuild, computeCityYields, tileYield } from '../rules/cities';
import { bestDefender, previewCombat } from '../rules/combat';
import { findPath } from '../rules/movement';
import { preachTargets } from '../rules/religion';
import type { BuildItem, City, Unit } from '../types';

type Item = Exclude<BuildItem, { kind: 'wealth' }>;

/** What the bot did over a game, for reports and assertions. */
export interface BotStats {
  turns: number;
  citiesFounded: number;
  attacks: number;
  wins: number;
  goals: number;
  bought: number;
  preached: number;
  warsDeclared: number;
  peaceAccepted: number;
  peaceRefused: number;
}

const SPACE = ['apolloProgram', 'spaceport', 'launchBooster', 'orbitalHabitat', 'fusionDrive'];

export class Bot {
  readonly rng: Rng;
  readonly stats: BotStats = { turns: 0, citiesFounded: 0, attacks: 0, wins: 0, goals: 0, bought: 0, preached: 0, warsDeclared: 0, peaceAccepted: 0, peaceRefused: 0 };

  constructor(
    public g: Game,
    readonly pid = g.humanId,
    seed = g.s.seed ^ 0x5eed,
  ) {
    this.rng = new Rng(seed >>> 0 || 1);
  }

  /** Point the bot at a game loaded from a save: it plays on with the same mind. */
  rebind(g: Game) {
    this.g = g;
  }

  private get p() {
    return this.g.player(this.pid);
  }

  /** Everything a person might do before pressing End Turn. */
  playTurn() {
    if (!this.p.alive || this.g.s.winner) return;
    this.stats.turns++;
    this.answerProposals();
    this.diplomacy();
    this.research();
    this.units();
    for (const c of this.g.citiesOf(this.pid)) this.city(c);
    this.spend();
  }

  // ------------------------------------------------------------- diplomacy

  /** Peace offers wait in the game state for the human, as the interface shows them after a turn. */
  answerProposals() {
    const { g, pid } = this;
    for (const prop of [...g.s.proposals]) {
      if (prop.to !== pid) continue;
      g.s.proposals = g.s.proposals.filter((x) => x !== prop);
      if (!g.atWar(prop.from, pid)) continue;
      const weaker = g.militaryStrength(pid) < g.militaryStrength(prop.from) * 1.2;
      if (weaker || this.rng.chance(0.5)) {
        g.makePeace(prop.from, pid);
        this.stats.peaceAccepted++;
      } else this.stats.peaceRefused++;
    }
  }

  private diplomacy() {
    const { g, pid } = this;
    if (g.s.turn < 30 || g.enemiesOf(pid).length || !this.rng.chance(0.06)) return;
    const mine = g.militaryStrength(pid);
    const mineCities = g.citiesOf(pid);
    const rivals = g.s.players.filter(
      (o) =>
        o.alive &&
        o.id !== pid &&
        g.canDeclareWar(pid, o.id) &&
        mine > g.militaryStrength(o.id) * 1.5 &&
        g.citiesOf(o.id).some((c) => mineCities.some((m) => distance(g.map, m.tile, c.tile) <= 8)),
    );
    const soldier = g.unitsOf(pid).find((u) => isMilitary(UNITS[u.type]) && !UNITS[u.type].strike);
    const reachable = rivals.filter((o) => soldier && g.citiesOf(o.id).some((c) => findPath(g, soldier, c.tile, { adjacent: true }) !== null));
    if (reachable.length && g.declareWar(pid, this.rng.pick(reachable).id)) this.stats.warsDeclared++;
  }

  // -------------------------------------------------------------- research

  /** Like a person: now and then aim at a distant tech, otherwise pick what's cheapest. */
  private research() {
    const { g, pid, p } = this;
    if (p.research) return;
    const options = g.availableTechs(pid);
    if (!options.length) return;
    if (!p.researchGoal && this.rng.chance(0.4)) {
      const far = TECH_LIST.filter((t) => !p.techs.includes(t.id) && !options.includes(t.id) && g.inGame(t) && g.techPath(pid, t.id).length <= 5);
      if (far.length) {
        g.setResearchGoal(pid, this.rng.pick(far).id);
        this.stats.goals++;
        if (p.research) return;
      }
    }
    const cheapest = [...options].sort((a, b) => g.techCost(pid, a) - g.techCost(pid, b));
    g.setResearch(pid, cheapest[Math.min(cheapest.length - 1, this.rng.int(0, 1))]);
  }

  // ----------------------------------------------------------------- units

  private units() {
    const { g, pid } = this;
    const mine = g.unitsOf(pid);
    for (const u of mine) {
      if (!g.unit(u.id) || u.moves <= 0) continue;
      if (u.type === 'settler') this.settler(u);
      else if (u.type === 'missionary') this.missionary(u);
      else if (UNITS[u.type].strike) g.fortify(u);
    }
    const military = mine.filter((u) => g.unit(u.id) && isMilitary(UNITS[u.type]) && !UNITS[u.type].strike);
    // keep each city held: the strongest defenders stay at home
    const home = new Set<number>();
    for (const c of g.citiesOf(pid)) {
      const want = g.enemiesOf(pid).length ? 2 : 1;
      const here = military.filter((u) => u.tile === c.tile).sort((a, b) => UNITS[b.type].defense - UNITS[a.type].defense);
      for (const u of here.slice(0, want)) home.add(u.id);
    }
    const target = this.warTarget(military.find((u) => !home.has(u.id)));
    // an army gathers a few tiles out, then storms the city together
    let assault = false;
    if (target) {
      const guards = g.unitsAt(target.tile).filter((o) => isMilitary(UNITS[o.type])).length;
      const near = military.filter((u) => !home.has(u.id) && distance(g.map, u.tile, target.tile) <= 3).length;
      assault = near >= Math.max(3, guards * 2);
    }
    for (const u of military) {
      if (!g.unit(u.id) || u.moves <= 0) continue;
      if (this.strike(u)) continue;
      if (home.has(u.id)) {
        if (!u.fortified) g.fortify(u);
        continue;
      }
      if (u.hp < 50) {
        this.goHome(u);
        continue;
      }
      if (target) {
        this.advance(u, target, assault);
        continue;
      }
      // in peacetime: man a city short of defenders, or rest in one
      const short = g.citiesOf(pid).find((c) => !military.some((m) => m.tile === c.tile || m.goto === c.tile));
      if (short) g.moveUnit(u, short.tile);
      else if (g.cityAt(u.tile)?.owner === pid) {
        if (!u.sleeping) g.sleep(u);
      } else this.goHome(u);
    }
  }

  /** Attack whatever is in reach with good odds; true if the unit acted. */
  private strike(u: Unit): boolean {
    const { g } = this;
    const def = UNITS[u.type];
    const ranged = isRanged(def);
    let best: { tile: number; score: number } | null = null;
    for (const t of tilesInRadius(g.map, u.tile, ranged ? def.range ?? 1 : 1)) {
      if (t === u.tile || !g.canAttack(u, t)) continue;
      const foe = bestDefender(g, t, u);
      if (!foe) continue;
      const pr = previewCombat(g, u, foe, ranged);
      const kills = pr.toDefender >= foe.hp;
      const score = ranged ? pr.toDefender : kills || (pr.toDefender > pr.toAttacker * 1.2 && pr.toAttacker < u.hp * 0.6) ? pr.toDefender - pr.toAttacker + (kills ? 20 : 0) : -1;
      if (score > 0 && (!best || score > best.score)) best = { tile: t, score };
    }
    if (!best) return false;
    const r = g.attack(u, best.tile);
    this.stats.attacks++;
    if (r && !g.unit(u.id)) return true;
    if (r && !g.unitsAt(best.tile).some((o) => o.owner !== this.pid && isMilitary(UNITS[o.type]))) this.stats.wins++;
    return true;
  }

  /** The nearest enemy city the army can march to (not one across the sea). */
  private warTarget(scout: Unit | undefined): City | undefined {
    const { g, pid } = this;
    const cap = g.capitalOf(pid);
    if (!cap || !scout) return undefined;
    const near = g
      .enemiesOf(pid)
      .flatMap((e) => g.citiesOf(e))
      .filter((c) => distance(g.map, cap.tile, c.tile) <= 14)
      .sort((a, b) => distance(g.map, cap.tile, a.tile) - distance(g.map, cap.tile, b.tile));
    return near.slice(0, 3).find((c) => findPath(g, scout, c.tile, { adjacent: true }) !== null);
  }

  /** March on a city with a multi-turn order; take it when it lies open. */
  private advance(u: Unit, target: City, assault: boolean) {
    const { g, pid } = this;
    if (!assault && distance(g.map, u.tile, target.tile) <= 3) {
      if (!u.fortified) g.fortify(u);
      return;
    }
    const def = UNITS[u.type];
    if (isRanged(def)) {
      // archers and siege close to range and shoot (see strike); they can't take a city
      const spots = tilesInRadius(g.map, target.tile, def.range ?? 1).filter((t) => t !== target.tile && !TERRAIN[g.map.tiles[t].t].water && !g.unitsAt(t).some((o) => o.owner !== pid));
      const spot = spots.sort((a, b) => distance(g.map, u.tile, a) - distance(g.map, u.tile, b))[0];
      if (spot !== undefined && spot !== u.tile) g.moveUnit(u, spot);
      if (g.unit(u.id) && u.moves > 0 && !this.strike(u) && !u.fortified) g.fortify(u);
      return;
    }
    // at the walls: storm them while the odds allow (an empty city is simply walked into)
    if (distance(g.map, u.tile, target.tile) === 1 && g.canAttack(u, target.tile)) {
      const foe = bestDefender(g, target.tile, u)!;
      const pr = previewCombat(g, u, foe, false);
      if (pr.toAttacker < u.hp || pr.toDefender >= foe.hp) {
        g.attack(u, target.tile);
        this.stats.attacks++;
      } else if (!u.fortified) g.fortify(u);
      return;
    }
    const before = g.citiesOf(pid).length;
    const out = g.moveUnit(u, target.tile);
    if (out.combat) this.stats.attacks++;
    if (g.unit(u.id) && u.moves > 0 && !out.moved && !out.combat && g.citiesOf(pid).length === before) g.fortify(u);
  }

  private goHome(u: Unit) {
    const { g, pid } = this;
    let best: City | undefined;
    let bd = Infinity;
    for (const c of g.citiesOf(pid)) {
      const d = distance(g.map, u.tile, c.tile);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    if (!best || best.tile === u.tile) g.fortify(u);
    else if (!g.moveUnit(u, best.tile).moved && g.unit(u.id)) g.fortify(u);
  }

  // -------------------------------------------------------------- settlers

  private settler(u: Unit) {
    const { g } = this;
    // already on the way: let the order carry it, and found on arrival
    if (u.goto !== null && this.goodSite(u.goto)) {
      g.moveUnit(u, u.goto);
      if (g.unit(u.id) && u.tile === u.goto) u.goto = null;
    }
    if (!g.unit(u.id)) return;
    if (u.goto === null && this.goodSite(u.tile) && !g.canFoundCity(u)) {
      if (g.foundCity(u)) this.stats.citiesFounded++;
      return;
    }
    if (u.goto !== null) return;
    const site = this.bestSite(u);
    if (site < 0) {
      if (!g.canFoundCity(u) && g.foundCity(u)) this.stats.citiesFounded++;
      else if (!u.sleeping) g.sleep(u);
      return;
    }
    g.moveUnit(u, site);
    if (g.unit(u.id) && u.tile === site && !g.canFoundCity(u) && g.foundCity(u)) this.stats.citiesFounded++;
  }

  private goodSite(t: number): boolean {
    const { g, pid } = this;
    const tile = g.map.tiles[t];
    if (TERRAIN[tile.t].water || tile.t === 'mountains' || (tile.owner !== -1 && tile.owner !== pid)) return false;
    for (const n of tilesInRadius(g.map, t, 2)) if (g.cityAt(n)) return false;
    return !g.unitsAt(t).some((o) => o.owner !== pid);
  }

  private bestSite(u: Unit): number {
    const { g, pid } = this;
    const others = g
      .unitsOf(pid)
      .filter((o) => o.type === 'settler' && o.id !== u.id && o.goto !== null)
      .map((o) => o.goto!);
    let best = -1;
    let bestScore = -Infinity;
    for (const t of tilesInRadius(g.map, u.tile, 7)) {
      if (!this.goodSite(t) || others.some((o) => distance(g.map, o, t) < 3)) continue;
      let s = 0;
      for (const n of tilesInRadius(g.map, t, 2)) {
        const tile = g.map.tiles[n];
        if (tile.owner !== -1 && tile.owner !== pid) continue;
        const y = tileYield(g, n);
        s += y.food * 1.2 + y.prod + y.gold * 0.5;
      }
      s -= distance(g.map, u.tile, t) * 2;
      if (s > bestScore) {
        bestScore = s;
        best = t;
      }
    }
    return best;
  }

  // ----------------------------------------------------------- missionaries

  private missionary(u: Unit) {
    const { g, pid } = this;
    const here = preachTargets(this.g, u).sort((a, b) => Number(b.owner === pid) - Number(a.owner === pid))[0];
    if (here && g.preach(u, here)) {
      this.stats.preached++;
      return;
    }
    const target = g.s.cities
      .filter((c) => c.religion !== u.religion && !g.atWar(pid, c.owner))
      .sort((a, b) => distance(g.map, u.tile, a.tile) - (b.owner === pid ? 6 : 0) - (distance(g.map, u.tile, b.tile) - (a.owner === pid ? 6 : 0)))[0];
    if (!target) {
      g.disband(u);
      return;
    }
    // stop next to it: a missionary preaches from beside the walls
    const beside = tilesInRadius(g.map, target.tile, 1).filter((t) => t !== target.tile && !TERRAIN[g.map.tiles[t].t].water && !g.unitsAt(t).some((o) => o.owner !== pid));
    const to = beside.sort((a, b) => distance(g.map, u.tile, a) - distance(g.map, u.tile, b))[0];
    if (to === undefined || !g.moveUnit(u, to).moved) {
      if (g.unit(u.id)) g.disband(u);
      return;
    }
    const now = g.unit(u.id) && preachTargets(g, u).find((c) => c.id === target.id);
    if (now && g.preach(u, now)) this.stats.preached++;
  }

  // ---------------------------------------------------------------- cities

  private city(c: City) {
    const { g } = this;
    if (c.build && c.build.kind !== 'wealth' && !canBuild(g, c, c.build)) g.setBuild(c, null);
    // try each focus now and then, as a curious player would
    if (this.rng.chance(0.02)) g.setFocus(c, this.rng.pick(['balanced', 'food', 'production', 'gold'] as const));
    if (c.build && c.build.kind !== 'wealth') return;
    const item = this.chooseBuild(c);
    if (item && (item.kind !== 'wealth' || !c.build)) g.setBuild(c, item);
  }

  private chooseBuild(c: City): BuildItem {
    const { g, pid } = this;
    const options = availableBuilds(g, c).filter((o): o is Item => o.kind !== 'wealth');
    const units = g.unitsOf(pid);
    const cities = g.citiesOf(pid);
    const defenders = units.filter((u) => u.tile === c.tile && isMilitary(UNITS[u.type])).length;
    const military = units.filter((u) => isMilitary(UNITS[u.type])).length;
    const atWar = g.enemiesOf(pid).length > 0;
    const unitsOf = (f: (d: UnitDef) => boolean) => options.filter((o) => o.kind === 'unit' && f(UNITS[o.id]));
    const best = (items: Item[], score: (d: UnitDef) => number) => items.sort((a, b) => score(UNITS[b.id]) - score(UNITS[a.id]))[0];
    const melee = unitsOf((d) => d.cls === 'melee');
    if (defenders < 1 && melee.length) return best(melee, (d) => d.defense);
    const settlers = units.filter((u) => u.type === 'settler').length + cities.filter((x) => x.build?.kind === 'unit' && x.build.id === 'settler').length;
    if (c.pop >= 2 && cities.length + settlers < 10 && settlers < 2 && g.s.turn < 180 && this.bestSiteFrom(c.tile)) return { kind: 'unit', id: 'settler' };
    const preaching = units.some((u) => u.type === 'missionary') || cities.some((x) => x.build?.kind === 'unit' && x.build.id === 'missionary');
    if (c.religion && !preaching && options.some((o) => o.kind === 'unit' && o.id === 'missionary') && this.rng.chance(0.05)) return { kind: 'unit', id: 'missionary' };
    if (atWar && military < cities.length * 2.5) {
      // two that can take a city for every one that batters it
      const takers = units.filter((u) => ['melee', 'mounted'].includes(UNITS[u.type].cls)).length;
      const siege = unitsOf((d) => d.cls === 'siege');
      if (siege.length && takers >= 2 * (military - takers)) return best(siege, (d) => (d.ranged ?? 0) * (d.vsCity ?? 1));
      const assault = unitsOf((d) => d.cls === 'melee' || d.cls === 'mounted');
      if (assault.length) return best(assault, (d) => d.attack * (d.vsCity ?? 1) + d.defense * 0.3);
    }
    // the space race, once it opens
    for (const id of SPACE) {
      const item = options.find((o) => o.kind === 'building' && o.id === id);
      if (item && !cities.some((x) => x !== c && x.build?.kind === 'building' && x.build.id === id)) return item;
    }
    const buildings = options.filter((o) => o.kind === 'building' && !BUILDINGS[o.id].project && (!BUILDINGS[o.id].wonder || !cities.some((x) => x !== c && x.build?.kind === 'building' && x.build.id === o.id)));
    if (buildings.length) {
      // cheapest first, with a wonder now and then in a good city
      const wonders = buildings.filter((b) => BUILDINGS[b.id].wonder);
      if (wonders.length && computeCityYields(g, c).prod >= 8 && this.rng.chance(0.25)) return this.rng.pick(wonders);
      const plain = buildings.filter((b) => !BUILDINGS[b.id].wonder);
      if (plain.length) return plain.sort((a, b) => BUILDINGS[a.id].cost - BUILDINGS[b.id].cost)[0];
    }
    if (military < cities.length * 1.5 && melee.length) return best(melee, (d) => d.defense + d.attack);
    return { kind: 'wealth' };
  }

  private bestSiteFrom(tile: number): boolean {
    for (const t of tilesInRadius(this.g.map, tile, 6)) if (this.goodSite(t) && this.g.map.tiles[t].owner === -1) return true;
    return false;
  }

  /** Hurry a defender in a threatened city, or anything when rich. */
  private spend() {
    const { g, p, pid } = this;
    for (const c of g.citiesOf(pid)) {
      const cost = buyCost(g, c);
      if (cost === null || !c.build) continue;
      const threatened = c.build.kind === 'unit' && g.enemiesOf(pid).length > 0 && tilesInRadius(g.map, c.tile, 3).some((t) => g.unitsAt(t).some((o) => g.atWar(pid, o.owner)));
      if (p.gold - cost >= (threatened ? 0 : 400) && g.buy(c)) this.stats.bought++;
    }
  }
}
