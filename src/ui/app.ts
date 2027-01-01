// UI controller: input, selection, HUD panels and the turn flow.

import { Bot } from '../core/bot/bot';
import { invariantProblems } from '../core/bot/invariants';
import { runAI } from '../core/ai/ai';
import { BUILDINGS, buildingText } from '../core/data/buildings';
import { TECHS } from '../core/data/techs';
import { RESOURCES, ResourceId, TERRAIN } from '../core/data/terrain';
import { UNITS, UNIT_LIST, isMilitary, isRanged } from '../core/data/units';
import type { Game } from '../core/game';
import { formatYear, shortYear, StartEra } from '../core/era';
import { distance } from '../core/hex';
import {
  availableBuilds,
  buildCost,
  buildName,
  buyCost,
  CITY_FOCUSES,
  computeCityYields,
  effectiveProd,
  growthThreshold,
  tileYield,
} from '../core/rules/cities';
import { bestDefender, previewCombat } from '../core/rules/combat';
import { findPath, isWaterTile, reachableThisTurn, PathStep } from '../core/rules/movement';
import { DISSENT_PROD_PCT, RELIGIONS } from '../core/data/religions';
import { faithShares, faithYields, holyReligion, preachTargets } from '../core/rules/religion';
import { faithIcon } from './render/faith';
import { spaceStatus } from '../core/rules/space';
import { LUXURY_CULTURE, LUXURY_GOLD_PCT, lockedUnits, luxuryKinds } from '../core/rules/resources';
import { cannotStrike, FALLOUT_TURNS, SHIELD_CHANCE, strikePreview } from '../core/rules/nuclear';
import { isSeismic, volcanoTile } from '../core/rules/disasters';
import { VOLCANOES } from '../core/data/disasters';
import type { BuildItem, City, CityFocus, LogEntry, Unit } from '../core/types';
import {
  $,
  closeDialog,
  confirmDialog,
  esc,
  peaceWouldBeAccepted,
  SAVE_REFUSED,
  showDiplomacy,
  showEmpire,
  showGameOver,
  showHelp,
  showMainMenu,
  showTech,
} from './dialogs';
import { CityTileInfo, Renderer, START_ZOOM, textColorFor } from './renderer';
import { attackSound, disasterSound, moveSound, SfxId, turnCues } from './sfx/cues';
import { sfx } from './sfx/synth';
import { music } from './music/player';
import { styleForEra } from './music/score';
import { cultureOf } from './music/cultures';
import { updateAudioRest } from './audio-rest';
import { Move, Steering } from './steering';
import * as storage from './storage';
import { Tutorial } from './tutorial';
import { fill } from './hud/fill';
import { ico } from './hud/icons';
import { act, onInputModeChange, touchUI, usingTab } from './input-mode';

/** "Horseman, Knight and Cavalry": the units that need a resource. */
function unitsNeeding(g: Game, res: ResourceId): string {
  const names = UNIT_LIST.filter((u) => u.needs === res && g.inGame(u)).map((u) => u.name);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
}

/** Glyph on a notification, by the kind of event. */
const NOTE_GLYPH: Record<LogEntry['kind'], string> = {
  info: '✉',
  combat: '⚔',
  war: '⚑',
  peace: '🕊',
  city: '♜',
  tech: '⚗',
  wonder: '★',
  victory: '♛',
  religion: '☩',
  disaster: '⚠',
};
/** A finger held this long on the map inspects the tile. */
const HOLD_MS = 450;
/** Two taps on one tile within this time are a double tap. */
const DOUBLE_TAP_MS = 350;
/** The pause before the next unit is chosen, and after a fight, to see what it cost. */
const NEXT_UNIT_MS = 250;
const NEXT_UNIT_AFTER_FIGHT_MS = 900;
/** At most this many notifications are shown. */
const MAX_NOTES = 8;

const FOCUS_LABEL: Record<CityFocus, string> = { balanced: 'Balanced', food: 'Food', production: 'Production', gold: 'Gold' };

export class App {
  game!: Game;
  renderer!: Renderer;
  private canvas = $('map') as HTMLCanvasElement;
  private minimap = $('minimap') as HTMLCanvasElement;
  private selUnit: number | null = null;
  private selTile = -1;
  private cityPanel: number | null = null;
  private hover = -1;
  /** the tile the tooltip shows, and its size: while the pointer stays on it, the tooltip only follows (-1: build it afresh) */
  private tipTile = -1;
  private tipSize = { w: 0, h: 0 };
  private hoverPath: PathStep[] | null = null;
  /** touch: the tile whose order (move, attack or launch) is previewed, waiting for a second tap */
  private pending = -1;
  private lastTap = { tile: -1, time: 0 };
  private reach: Map<number, number> | null = null;
  private attackable = new Set<number>();
  private frame = 0;
  /** camera keys held down */
  private steering = new Steering();
  private busy = false;
  /** a bot playing the human's realm, for testing (see autoplay) */
  private autopilot: Bot | null = null;
  private turnDone: (() => void) | null = null;
  /** the end-of-turn autosave, waiting for the browser to be idle */
  private autosave: (() => void) | null = null;
  /** the last autosave failed, and the player has been told */
  private autosaveFailed = false;
  /** the log entries the event log is showing */
  private logShown: LogEntry[] = [];
  private unsubscribe: (() => void) | null = null;
  private toastTimer = 0;
  private researchPrompted = -1;
  private bound = false;
  private tutorial: Tutorial | null = null;
  /** super weapon being aimed (unit id): always the selected unit */
  private aiming: number | null = null;
  /** log entries made during the other realms' turns, for their sounds */
  private turnEvents: LogEntry[] = [];
  /** the victory or defeat fanfare has played for this game */
  private endPlayed = false;
  /** volcano tiles on this map, with their names */
  private volcanoes = new Map<number, string>();
  /** events of the other realms' last turns, shown as notifications down the right edge */
  private notes: LogEntry[] = [];

  // ------------------------------------------------------------ lifecycle

  start(game: Game, opts: { tutorial?: boolean } = {}) {
    this.flushAutosave();
    this.tutorial?.close(false);
    this.unsubscribe?.();
    this.game = game;
    this.endPlayed = !!game.s.winner;
    this.volcanoes = new Map(VOLCANOES.map((v) => [volcanoTile(game, v), v.name]));
    game.ai = runAI;
    if (!this.renderer) {
      this.renderer = new Renderer(this.canvas, game);
      this.renderer.onNeedsRedraw = () => this.requestRender();
      this.renderer.onModelsReady = () => this.refresh();
    } else this.renderer.setGame(game);
    for (const id of ['topbar', 'tb-research', 'notes', 'log', 'corner']) $(id).hidden = false;
    this.notes = [];
    this.renderer.resize();
    this.unsubscribe = game.onLog((e) => this.onLogEntry(e));
    if (!this.bound) this.bindInput();
    this.bound = true;
    // nothing of the last game may carry over: its unit ids and tiles mean something else here
    this.deselect();
    this.hover = -1;
    this.hideTooltip();
    this.researchPrompted = -1;
    this.closeCityPanel();
    const cap = game.capitalOf(game.humanId);
    this.renderer.camera.zoom = START_ZOOM;
    if (cap) this.renderer.centerOn(cap.tile);
    this.renderLog();
    this.nextUnit(false);
    this.refresh();
    if (opts.tutorial) this.startTutorial();
    else if (game.s.turn === 1) {
      this.toast(`${game.player(game.humanId).ruler} rules ${game.player(game.humanId).name}. Choose a research path and expand your realm.`, 6000);
    }
    if (game.s.winner) this.gameOver();
  }

  private startTutorial() {
    const t = new Tutorial({
      game: this.game,
      openCity: () => this.cityPanel,
      centerOn: (tile) => this.renderer.centerOn(tile),
      refresh: () => this.refresh(),
      toast: (text, ms) => this.toast(text, ms),
      isOpen: (id) => (document.getElementById(id) as HTMLDialogElement | null)?.open ?? false,
    });
    t.onClose = () => {
      if (this.tutorial === t) this.tutorial = null;
    };
    this.tutorial = t;
    this.refresh();
  }

  private get me() {
    return this.game.humanId;
  }

  menu() {
    // the menu offers to continue from the autosave, so it must be written
    this.flushAutosave();
    showMainMenu(
      {
        newGame: (nation, difficulty, seed, reveal, era) => this.onNewGame?.(nation, difficulty, seed, reveal, era),
        tutorial: () => this.onTutorial?.(),
        load: (key) => {
          const g = storage.load(key);
          if (!g) return false;
          closeDialog('dlg-menu');
          this.start(g);
          return true;
        },
        save: (key) => {
          const saved = !!this.game && storage.save(this.game, key);
          if (saved) this.toast('Game saved.');
          return saved;
        },
        resume: () => this.refresh(),
        audio: () => this.audioChanged(),
      },
      !!this.game && !this.game.s.winner,
    );
  }

  onNewGame?: (nation: string, difficulty: 'easy' | 'normal' | 'hard', seed: number | undefined, reveal: boolean, era: StartEra) => void;
  onTutorial?: () => void;

  // ---------------------------------------------------------------- input

  private bindInput() {
    const c = this.canvas;
    const pointers = new Map<number, { x: number; y: number }>();
    /** the press in progress: where it began, and whether it has become a drag or a long press */
    let down: { x: number; y: number; cx: number; cy: number; button: number; touch: boolean; moved: boolean; held: boolean } | null = null;
    /** two fingers: their distance and midpoint at the last move */
    let pinch = 0;
    let mid = { x: 0, y: 0 };
    let holdTimer = 0;

    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      window.clearTimeout(holdTimer);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
        mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        down = null;
        return;
      }
      if (pointers.size > 2) return;
      const touch = e.pointerType === 'touch';
      down = { x: e.offsetX, y: e.offsetY, cx: e.clientX, cy: e.clientY, button: e.button, touch, moved: false, held: false };
      if (touch) {
        // a finger that rests on a tile inspects it (or, with a unit selected, previews an order there)
        const press = down;
        holdTimer = window.setTimeout(() => {
          if (down !== press || press.moved || pointers.size !== 1 || this.busy) return;
          press.held = true;
          this.hold(this.renderer.tileAtScreen(press.x, press.y), press.cx, press.cy);
        }, HOLD_MS);
      }
    });
    c.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (prev) pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (pointers.size === 2 && prev) {
        // two fingers zoom about their midpoint and pan as it moves
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (pinch > 0) this.renderer.zoomAt(d / pinch, m.x, m.y);
        this.renderer.pan(m.x - mid.x, m.y - mid.y);
        pinch = d;
        mid = m;
        this.hideTooltip();
        this.requestRender();
        return;
      }
      if (down && prev) {
        // a finger wobbles more than a mouse
        if (!down.moved && Math.hypot(e.offsetX - down.x, e.offsetY - down.y) > (down.touch ? 10 : 5)) {
          down.moved = true;
          window.clearTimeout(holdTimer);
          c.classList.add('dragging');
        }
        if (down.moved) {
          this.renderer.pan(e.offsetX - prev.x, e.offsetY - prev.y);
          this.hideTooltip();
          this.requestRender();
          return;
        }
      }
      // fingers don't hover: a touch only shows a tile when tapped or held
      if (e.pointerType !== 'touch') this.setHover(this.renderer.tileAtScreen(e.offsetX, e.offsetY), e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      window.clearTimeout(holdTimer);
      c.classList.remove('dragging');
      if (pointers.size < 2) pinch = 0;
      if (pointers.size === 1) {
        // the finger left after a pinch pans on, and is never a tap
        const [p] = [...pointers.values()];
        down = { x: p.x, y: p.y, cx: 0, cy: 0, button: 0, touch: true, moved: true, held: false };
        return;
      }
      if (!down || down.moved || down.held || this.busy) {
        down = null;
        return;
      }
      const tile = this.renderer.tileAtScreen(e.offsetX, e.offsetY);
      const { button, touch } = down;
      down = null;
      if (tile < 0) return;
      if (touch) this.tap(tile, e.clientX, e.clientY);
      else if (button === 2) this.order(tile);
      else if (button === 0) this.leftClick(tile, e.detail >= 2);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', (e) => {
      pointers.delete(e.pointerId);
      window.clearTimeout(holdTimer);
      if (pointers.size < 2) pinch = 0;
      down = null;
      c.classList.remove('dragging');
    });
    c.addEventListener('pointerleave', (e) => {
      // a lifted finger "leaves" too, but its preview should stay up
      if (e.pointerType === 'touch') return;
      this.hover = -1;
      this.hoverPath = null;
      this.hideTooltip();
      this.requestRender();
    });
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.renderer.zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
        this.hideTooltip();
        this.requestRender();
      },
      { passive: false },
    );

    // minimap navigation
    let miniDown = false;
    const miniJump = (e: PointerEvent) => {
      const scale = this.minimap.clientWidth / this.renderer.worldWidth;
      const wx = e.offsetX / scale;
      const wy = e.offsetY / scale;
      const { w, h } = this.renderer.viewSize;
      this.renderer.camera.x = wx - w / 2 / this.renderer.camera.zoom;
      this.renderer.camera.y = wy - h / 2 / this.renderer.camera.zoom;
      this.renderer.pan(0, 0);
      this.requestRender();
    };
    this.minimap.addEventListener('pointerdown', (e) => {
      miniDown = true;
      this.minimap.setPointerCapture(e.pointerId);
      miniJump(e);
    });
    this.minimap.addEventListener('pointermove', (e) => miniDown && miniJump(e));
    this.minimap.addEventListener('pointerup', () => (miniDown = false));

    window.addEventListener('resize', () => {
      this.renderer.resize();
      this.requestRender();
    });
    window.addEventListener('keydown', (e) => {
      // while ⌘ is down macOS doesn't say when another key is let go
      if (e.metaKey) this.steering.stop();
      this.onKey(e);
    });
    window.addEventListener('keyup', (e) => this.steering.release(e.code));
    window.addEventListener('blur', () => this.steering.stop());
    // switching between mouse and finger rewords the hints ("right-click" or "tap")
    onInputModeChange(() => this.game && this.refresh());
    // every button clicks
    document.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button:not(:disabled)')) sfx.play('click');
    });
    $('btn-sound').addEventListener('click', () => this.toggleSound());
    $('btn-music').addEventListener('click', () => this.toggleMusic());
    this.renderSoundButton();

    $('btn-endturn').addEventListener('click', () => this.endTurnButton());
    $('tb-research').addEventListener('click', () => this.openTech());
    $('btn-tech').addEventListener('click', () => this.openTech());
    // small screens: the screens fold into a menu, and the Chronicle and minimap open on demand
    const topbar = $('topbar');
    const setMenu = (open: boolean) => {
      topbar.classList.toggle('menu-open', open);
      $('btn-more').setAttribute('aria-expanded', String(open));
    };
    $('btn-more').addEventListener('click', () => setMenu(!topbar.classList.contains('menu-open')));
    // a choice from the menu, or a touch anywhere else, folds it away
    $('tb-menu').addEventListener('click', (e) => (e.target as HTMLElement).closest('button') && setMenu(false));
    document.addEventListener('pointerdown', (e) => {
      if (topbar.classList.contains('menu-open') && !topbar.contains(e.target as Node)) setMenu(false);
    });
    const setLog = (open: boolean) => {
      document.body.classList.toggle('log-open', open);
      $('btn-log').setAttribute('aria-expanded', String(open));
      if (open) {
        $('log').classList.remove('collapsed');
        $('log-toggle').setAttribute('aria-expanded', 'true');
        this.renderLog();
      }
    };
    $('btn-log').addEventListener('click', () => setLog(!document.body.classList.contains('log-open')));
    $('btn-minimap').innerHTML = ico('map');
    $('btn-minimap').addEventListener('click', () => {
      const open = document.body.classList.toggle('minimap-open');
      $('btn-minimap').setAttribute('aria-expanded', String(open));
      this.requestRender();
    });
    $('log-toggle').addEventListener('click', () => {
      // opened from the menu on a small screen, the Chronicle's head closes it
      if (document.body.classList.contains('log-open')) return setLog(false);
      const collapsed = $('log').classList.toggle('collapsed');
      $('log-toggle').setAttribute('aria-expanded', String(!collapsed));
      if (!collapsed) this.renderLog();
    });
    $('notes').addEventListener('click', (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-note]')?.dataset.note;
      if (i === undefined) return;
      const note = this.notes[Number(i)];
      if (note?.tile !== undefined) this.renderer.centerOn(note.tile);
      this.dismissNote(note);
    });
    $('notes').addEventListener('contextmenu', (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-note]')?.dataset.note;
      if (i === undefined) return;
      e.preventDefault();
      this.dismissNote(this.notes[Number(i)]);
    });
    $('btn-diplomacy').addEventListener('click', () => this.openDiplomacy());
    $('btn-empire').addEventListener('click', () => this.openEmpire());
    $('btn-help').addEventListener('click', () => showHelp(this.game));
    $('btn-menu').addEventListener('click', () => this.menu());
    $('log-list').addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tile]')?.dataset.tile;
      if (t !== undefined) {
        this.renderer.centerOn(Number(t));
        this.requestRender();
      }
    });
    $('selection').addEventListener('click', (e) => this.onSelectionClick(e));
    $('city-panel').addEventListener('click', (e) => this.onCityClick(e));
  }

  private onKey(e: KeyboardEvent) {
    if (!this.game || this.busy) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const u = this.selectedUnit();
    const k = e.key;
    // on a button reached with Tab these press it, rather than end the turn or go to the next unit
    if (tag === 'BUTTON' && usingTab() && (k === 'Enter' || k === ' ')) return;
    const pan = 80;
    switch (k) {
      case 'ArrowLeft':
      case 'a':
        return this.steer(e, pan, 0);
      case 'ArrowRight':
        return this.steer(e, -pan, 0);
      case 'ArrowUp':
      case 'w':
        return this.steer(e, 0, pan);
      case 'ArrowDown':
        return this.steer(e, 0, -pan);
      case 'd':
        if (e.ctrlKey || e.metaKey) return;
        this.openDiplomacy();
        break;
      case '+':
      case '=':
        return this.steer(e, 0, 0, 1.2);
      case '-':
      case '_':
        return this.steer(e, 0, 0, 1 / 1.2);
      case 'Enter':
        this.endTurn();
        break;
      case ' ':
      case 'n':
        if (u) u.goto = null;
        this.nextUnit(true, true);
        if (this.selUnit !== null) sfx.play('select');
        break;
      case 'f':
        if (u) this.unitAction('fortify');
        break;
      case 's':
        if (e.ctrlKey || e.metaKey) return;
        if (!u) return this.steer(e, 0, -pan);
        this.unitAction('sleep');
        break;
      case 'b':
        if (u) this.unitAction('found');
        break;
      case 'p':
        if (u) this.unitAction('preach');
        break;
      case 'l':
        if (u) this.unitAction('aim');
        break;
      case 'c':
        if (u) this.renderer.centerOn(u.tile);
        break;
      case 'Delete':
      case 'Backspace':
        if (u) this.unitAction('disband');
        break;
      case 't':
        this.openTech();
        break;
      case 'e':
        this.openEmpire();
        break;
      case 'h':
      case '?':
        showHelp(this.game);
        break;
      case 'm':
        this.toggleSound();
        break;
      case 'M':
        this.toggleMusic();
        break;
      case 'Escape':
        if (this.aiming !== null) {
          this.aiming = null;
          this.pending = -1;
        } else if (this.cityPanel !== null) this.closeCityPanel();
        else if (this.selUnit !== null || this.selTile >= 0) this.deselect();
        else this.menu();
        break;
      default:
        return;
    }
    e.preventDefault();
    this.refresh();
  }

  /** A camera key went down: a tap moves the map by this much, and holding it goes on. */
  private steer(e: KeyboardEvent, dx: number, dy: number, zoom = 1) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // the browser's: zoom the page, go back
    e.preventDefault();
    this.hideTooltip();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.moveView({ dx, dy, zoom });
    else this.steering.press(e.code, { dx, dy, zoom }, performance.now());
    this.requestRender();
  }

  private moveView({ dx, dy, zoom }: Move) {
    this.renderer.pan(dx, dy);
    const { w, h } = this.renderer.viewSize;
    if (zoom !== 1) this.renderer.zoomAt(zoom, w / 2, h / 2);
  }

  // ------------------------------------------------------------ selection

  selectedUnit(): Unit | null {
    if (this.selUnit === null) return null;
    const u = this.game.unit(this.selUnit);
    if (!u || u.owner !== this.me) {
      this.selUnit = null;
      return null;
    }
    return u;
  }

  private deselect() {
    this.aiming = null;
    this.selUnit = null;
    this.selTile = -1;
    this.reach = null;
    this.attackable.clear();
    this.hoverPath = null;
    this.pending = -1;
  }

  private selectUnit(u: Unit, center = false) {
    if (this.aiming !== u.id) this.aiming = null;
    this.selUnit = u.id;
    this.selTile = u.tile;
    this.hoverPath = null;
    this.pending = -1;
    this.computeReach();
    if (center && !this.renderer.isOnScreen(u.tile, 120)) this.renderer.centerOn(u.tile);
  }

  private computeReach() {
    const u = this.selectedUnit();
    this.attackable.clear();
    if (!u) {
      this.reach = null;
      return;
    }
    this.reach = reachableThisTurn(this.game, u);
    for (const [t, left] of this.reach) if (left < 0 && this.game.canAttack(u, t)) this.attackable.add(t);
    if (isRanged(UNITS[u.type]) && u.moves > 0) {
      for (const other of this.game.s.units) {
        if (other.owner === this.me || !this.game.visible[other.tile]) continue;
        if (this.game.canAttack(u, other.tile)) this.attackable.add(other.tile);
      }
    }
  }

  private leftClick(tile: number, double: boolean) {
    if (this.aiming !== null) return void this.tryLaunch(tile);
    const g = this.game;
    const u = this.selectedUnit();
    const own = g.unitsAt(tile).filter((x) => x.owner === this.me);
    const city = g.cityAt(tile);
    const ownCity = city && city.owner === this.me ? city : undefined;
    // click on empty/enemy ground with a unit selected → move there
    if (this.clickOrders(tile)) {
      this.order(tile);
      return;
    }
    if (ownCity && (double || (u && u.tile === tile) || own.every((x) => x.moves <= 0 || x.fortified || x.sleeping))) {
      this.deselect();
      this.selTile = tile;
      this.openCityPanel(ownCity.id);
      this.refresh();
      return;
    }
    if (own.length) {
      // cycle through the stack
      const idx = u ? own.findIndex((x) => x.id === u.id) : -1;
      const ready = own.filter((x) => x.moves > 0);
      const next = idx >= 0 ? own[(idx + 1) % own.length] : (ready[0] ?? own[0]);
      this.selectUnit(next);
      sfx.play('select');
      this.closeCityPanel();
      this.refresh();
      return;
    }
    this.deselect();
    this.selTile = g.isExplored(tile) ? tile : -1;
    if (city && g.isExplored(tile)) this.openCityPanel(city.id);
    else this.closeCityPanel();
    this.refresh();
  }

  /** Whether a click (or tap) on a tile orders the selected unit there: empty or foreign ground. */
  private clickOrders(tile: number): boolean {
    const u = this.selectedUnit();
    if (!u || tile === u.tile) return false;
    const city = this.game.cityAt(tile);
    return !this.game.unitsAt(tile).some((x) => x.owner === this.me) && !(city && city.owner === this.me);
  }

  /**
   * A tap. Orders need two taps, so a finger never sends an army by mistake: the
   * first shows the path, odds or blast and the second, on the same tile, gives
   * the order. Anything else is a click, and two quick taps on a city open it.
   */
  private tap(tile: number, cx: number, cy: number) {
    const now = performance.now();
    const double = tile === this.lastTap.tile && now - this.lastTap.time < DOUBLE_TAP_MS;
    this.lastTap = { tile, time: now };
    if (tile === this.pending) {
      this.pending = -1;
      this.hideTooltip();
      if (this.aiming !== null) void this.tryLaunch(tile);
      else void this.order(tile);
      return;
    }
    if (this.aiming !== null || this.clickOrders(tile)) return this.preview(tile, cx, cy);
    this.pending = -1;
    this.hover = -1;
    this.hoverPath = null;
    this.hideTooltip();
    this.leftClick(tile, double);
  }

  /** A held finger: with a unit selected, preview an order there (even onto your own units); otherwise show what the tile holds. */
  private hold(tile: number, cx: number, cy: number) {
    if (tile < 0) return;
    navigator.vibrate?.(12);
    const u = this.selectedUnit();
    if (this.aiming !== null || (u && tile !== u.tile)) return this.preview(tile, cx, cy);
    this.pending = -1;
    this.hover = -1;
    this.setHover(tile, cx, cy);
  }

  /** Show where a tap would send the selected unit (or the bomb), and wait for a second tap to confirm. */
  private preview(tile: number, cx: number, cy: number) {
    this.pending = tile;
    // recompute the path and the tooltip even if the tile was shown before
    this.hover = -1;
    this.tipTile = -1;
    this.setHover(tile, cx, cy);
  }

  /** Move / attack order toward a tile. */
  private async order(tile: number) {
    if (this.aiming !== null) return this.tryLaunch(tile);
    const g = this.game;
    const u = this.selectedUnit();
    if (!u || tile === u.tile) return;
    if (u.moves <= 0) {
      u.goto = tile;
      this.toast('No moves left this turn — the order will continue next turn.');
      this.refresh();
      return;
    }
    // Who is there?
    const foreignUnits = g.unitsAt(tile).filter((x) => x.owner !== this.me);
    const city = g.cityAt(tile);
    const occupant = foreignUnits[0]?.owner ?? (city && city.owner !== this.me ? city.owner : -1);
    if (occupant >= 0 && !g.atWar(this.me, occupant) && distance(g.map, u.tile, tile) <= Math.max(1, UNITS[u.type].range ?? 1)) {
      if (!isMilitary(UNITS[u.type])) return this.toast('Civilians cannot attack.', 3200, true);
      if (!g.canDeclareWar(this.me, occupant)) return this.toast(`A peace treaty with ${g.player(occupant).name} is still in force.`, 3200, true);
      const ok = await confirmDialog(`Declare war on ${g.player(occupant).name}?`, 'Attacking breaks the peace. Every one of their units and cities becomes hostile.', 'Declare war');
      if (!ok) return;
      g.declareWar(this.me, occupant);
      sfx.play('war');
    }
    const type = u.type;
    if ((isRanged(UNITS[u.type]) || distance(g.map, u.tile, tile) === 1) && g.canAttack(u, tile)) {
      this.combatSound(type, g.attack(u, tile));
    } else {
      const from = u.tile;
      const path = findPath(g, u, tile) ?? [];
      const res = g.moveUnit(u, tile);
      if (res.moved && g.unit(u.id)) {
        const steps = path.findIndex((p) => p.tile === u.tile) + 1;
        if (steps) this.renderer.glide(u.id, [from, ...path.slice(0, steps).map((p) => p.tile)]);
      }
      if (res.combat) this.combatSound(type, res.combat);
      else if (res.capturedCity) sfx.play('capture');
      else if (res.moved) {
        const moved = g.unit(u.id);
        sfx.play(moveSound(type, !!moved && isWaterTile(g, moved.tile)));
      }
      if (!res.moved && !res.combat && u.tile !== tile && u.goto === null) this.toast('That tile cannot be reached.', 3200, true);
    }
    this.afterAction(this.showBattles());
  }

  /** The clash of an attack, then a sting for the unit that fell. */
  private combatSound(attackerType: string, res: { defenderDied: boolean; attackerDied: boolean } | null | undefined) {
    if (!res) return;
    const weapon = attackSound(attackerType);
    sfx.play(weapon);
    const after = weapon === 'sword' || weapon === 'musket' ? 0.45 : 0.75;
    if (res.attackerDied) sfx.play('lost', after);
    else if (res.defenderDied) sfx.play('kill', after);
  }

  /** Show over the map what the player's latest fights cost each side. Returns whether there were any. */
  private showBattles(): boolean {
    const g = this.game;
    const { battles } = g;
    g.battles = [];
    const loss = (tile: number, owner: number, damage: number, died: boolean) => {
      // an enemy that strikes from out of sight stays there
      if (damage <= 0 || (owner !== this.me && !g.visible[tile])) return;
      this.renderer.showLoss(tile, died ? 'Destroyed' : `−${damage}`, owner === this.me);
    };
    for (const b of battles) {
      loss(b.tile, b.defender, b.dmgToDefender, b.defenderDied);
      loss(b.from, b.attacker, b.dmgToAttacker, b.attackerDied);
    }
    return battles.length > 0;
  }

  private afterAction(fought = false) {
    const u = this.selectedUnit();
    if (u) {
      this.selTile = u.tile;
      this.computeReach();
      if (u.moves <= 0 || u.goto !== null) {
        window.setTimeout(() => {
          if (this.selUnit === u.id) this.nextUnit(true);
          this.refresh();
        }, fought ? NEXT_UNIT_AFTER_FIGHT_MS : NEXT_UNIT_MS);
      }
    } else if (fought) {
      // the unit fell: stay a moment, unless the player has moved on
      const at = this.selTile;
      window.setTimeout(() => {
        if (this.selUnit !== null || this.selTile !== at || this.cityPanel !== null || this.busy) return;
        this.nextUnit(true);
        this.refresh();
      }, NEXT_UNIT_AFTER_FIGHT_MS);
    } else this.nextUnit(true);
    this.hoverPath = null;
    this.pending = -1;
    this.checkWinner();
    this.refresh();
  }

  private idleUnits(): Unit[] {
    return this.game.unitsOf(this.me).filter((u) => u.moves > 0 && !u.fortified && !u.sleeping && u.goto === null);
  }

  private nextUnit(center: boolean, skipCurrent = false) {
    const idle = this.idleUnits();
    if (!idle.length) {
      this.deselect();
      return;
    }
    const cur = this.selUnit;
    let next = idle[0];
    if (cur !== null) {
      const sorted = idle.sort((a, b) => a.id - b.id);
      next = sorted.find((x) => x.id > cur) ?? sorted[0];
      if (!skipCurrent && sorted.some((x) => x.id === cur)) next = sorted.find((x) => x.id === cur)!;
    }
    this.selectUnit(next, center);
    this.closeCityPanel();
  }

  private unitAction(act: string, cityId?: number) {
    const g = this.game;
    const u = this.selectedUnit();
    if (!u) return;
    switch (act) {
      case 'aim':
        if (!UNITS[u.type].strike) return;
        this.aiming = this.aiming === u.id ? null : u.id;
        // a move previewed before, or a target after, must not fire on the next tap
        this.pending = -1;
        if (this.aiming !== null) this.toast(`Choose a target within ${UNITS[u.type].strike!.range} tiles. ${touchUI() ? 'Tap it twice to launch, or Cancel launch to stop.' : 'Esc cancels.'}`);
        this.refresh();
        return;
      case 'preach': {
        if (u.type !== 'missionary') return;
        const targets = preachTargets(g, u);
        const city = targets.find((c) => c.id === cityId) ?? targets[0];
        if (!city) return this.toast('Move next to a city of another faith to preach there.', 3200, true);
        if (g.preach(u, city)) sfx.play('religion');
        this.renderLog();
        this.nextUnit(true);
        this.refresh();
        return;
      }
      case 'fortify':
        g.fortify(u);
        sfx.play('fortify');
        break;
      case 'sleep':
        g.sleep(u);
        sfx.play('sleep');
        break;
      case 'wake':
        g.wake(u);
        break;
      case 'skip':
        this.nextUnit(true, true);
        return;
      case 'cancel':
        u.goto = null;
        break;
      case 'found': {
        const why = g.canFoundCity(u);
        if (why) return this.toast(why, 3200, true);
        const city = g.foundCity(u);
        if (city) {
          sfx.play('found');
          this.selUnit = null;
          this.selTile = city.tile;
          this.openCityPanel(city.id);
          this.refresh();
          return;
        }
        break;
      }
      case 'disband':
        void confirmDialog(`Disband this ${UNITS[u.type].name}?`, 'The unit will be removed permanently.', 'Disband').then((ok) => {
          if (ok) {
            g.disband(u);
            this.nextUnit(true);
            this.refresh();
          }
        });
        return;
    }
    if (act !== 'wake') this.nextUnit(true, true);
    this.refresh();
  }

  private setHover(tile: number, cx: number, cy: number) {
    if (tile !== this.hover) {
      this.hover = tile;
      const u = this.selectedUnit();
      this.hoverPath = u && tile >= 0 && tile !== u.tile && this.game.isExplored(tile) ? findPath(this.game, u, tile, { maxNodes: 6000 }) : null;
      this.requestRender();
    }
    this.showTooltip(tile, cx, cy);
  }

  // ------------------------------------------------------------- tooltip

  private showTooltip(tile: number, cx: number, cy: number) {
    const g = this.game;
    const tip = $('tooltip');
    if (tile < 0 || !g.isExplored(tile)) return this.hideTooltip();
    if (tile === this.tipTile && !tip.hidden) return this.placeTooltip(cx, cy);
    const t = g.map.tiles[tile];
    // what the tile yields to the city that claims it, buildings and all
    const y = tileYield(g, tile, t.city >= 0 ? g.city(t.city) : undefined);
    const parts: string[] = [];
    parts.push(`<h4>${TERRAIN[t.t].name}${t.river ? ' · River' : ''}${t.res ? ` · ${RESOURCES[t.res].name}` : ''}</h4>`);
    if (t.res && RESOURCES[t.res].kind === 'luxury') {
      const kinds = luxuryKinds(g, this.me);
      parts.push(`<div class="muted">Luxury: each kind in your borders adds +${Math.round(LUXURY_GOLD_PCT * 100)}% gold in every city and +${LUXURY_CULTURE} culture in your capital${kinds.includes(t.res) ? ` (you have ${RESOURCES[t.res].name})` : ''}.</div>`);
    }
    if (t.res && RESOURCES[t.res].kind === 'strategic') parts.push(`<div class="muted">Strategic: ${RESOURCES[t.res].name} in your borders lets you train ${unitsNeeding(g, t.res)}.</div>`);
    parts.push(`<div><span class="ico food"></span> ${y.food} &nbsp;<span class="ico prod"></span> ${y.prod} &nbsp;<span class="ico gold"></span> ${y.gold}${TERRAIN[t.t].defense ? ` &nbsp;· defence ${TERRAIN[t.t].defense > 0 ? '+' : ''}${Math.round(TERRAIN[t.t].defense * 100)}%` : ''}</div>`);
    if (t.fallout) parts.push(`<div class="neg">☢ Fallout: no yields for ${t.fallout} more turn${t.fallout > 1 ? 's' : ''}</div>`);
    if (t.hazard) {
      const n = `${t.hazard.turns} more turn${t.hazard.turns > 1 ? 's' : ''}`;
      parts.push(`<div class="neg">${t.hazard.kind === 'flood' ? `🌊 Flooded: no food for ${n}` : `🌋 Ash: no yields for ${n}`}</div>`);
    }
    const volcano = this.volcanoes.get(tile);
    if (volcano) parts.push(`<div class="neg">🌋 ${volcano}, an active volcano</div>`);
    else if (!TERRAIN[t.t].water && isSeismic(g, tile)) parts.push(`<div class="muted">Earthquake country</div>`);
    if (t.owner >= 0) parts.push(`<div class="muted">${esc(g.player(t.owner).name)}</div>`);
    const city = g.cityAt(tile);
    if (city) parts.push(`<div><b>${esc(city.name)}</b> (size ${city.pop})${city.religion ? ` · ${faithIcon(city.religion, 12)} ${RELIGIONS[city.religion].adjective}` : ''}</div>`);
    if (g.visible[tile] || g.humanId < 0) {
      const units = g.unitsAt(tile);
      if (units.length) {
        parts.push(
          `<div>${units
            .slice(0, 6)
            .map((u) => `${esc(g.player(u.owner).adjective)} ${UNITS[u.type].name} <span class="muted">${u.hp}hp</span>`)
            .join('<br>')}${units.length > 6 ? `<br>+${units.length - 6} more` : ''}</div>`,
        );
      }
    }
    const sel = this.selectedUnit();
    const aimed = this.aiming !== null ? g.unit(this.aiming) : undefined;
    if (aimed) parts.push(`<div class="odds">${this.strikeSummary(aimed, tile)}</div>`);
    else if (sel && this.attackable.has(tile)) {
      const def = bestDefender(g, tile, sel);
      if (def) {
        const ranged = isRanged(UNITS[sel.type]);
        const p = previewCombat(g, sel, def, ranged);
        const kill = p.toDefender >= def.hp;
        const die = p.toAttacker >= sel.hp;
        parts.push(
          `<div class="odds"><b>Attack</b> ${p.attack.toFixed(1)} vs ${p.defense.toFixed(1)}<br>` +
            `Enemy loses ~${Math.round(Math.min(def.hp, p.toDefender))} HP${kill ? ' <span class="pos">(likely destroyed)</span>' : ''}<br>` +
            (ranged ? 'No retaliation' : `You lose ~${Math.round(Math.min(sel.hp, p.toAttacker))} HP${die ? ' <span class="neg">(likely destroyed)</span>' : ''}`) +
            `</div>`,
        );
      }
    } else if (sel && this.hoverPath && this.hoverPath.length) {
      const turns = this.hoverPath[this.hoverPath.length - 1].turn + 1;
      parts.push(`<div class="odds">${turns === 1 ? 'Reachable this turn' : `${turns} turns away`}</div>`);
    }
    if (tile === this.pending) {
      const what = aimed ? 'launch' : sel && this.attackable.has(tile) ? 'attack' : 'move here';
      parts.push(`<div class="tap-again">Tap again to ${what}</div>`);
    }
    tip.innerHTML = parts.join('');
    tip.hidden = false;
    // measured once per content, not on every pointer move (reading it forces a layout)
    const r = tip.getBoundingClientRect();
    this.tipTile = tile;
    this.tipSize = { w: r.width, h: r.height };
    this.placeTooltip(cx, cy);
  }

  private placeTooltip(cx: number, cy: number) {
    const tip = $('tooltip');
    const { w, h } = this.tipSize;
    if (touchUI()) {
      // above the finger, which would hide it, or below when there is no room
      tip.style.left = `${Math.max(8, Math.min(cx - w / 2, window.innerWidth - w - 8))}px`;
      tip.style.top = `${cy - h - 36 >= 48 ? cy - h - 36 : Math.min(cy + 36, window.innerHeight - h - 8)}px`;
      return;
    }
    tip.style.left = `${Math.min(cx + 16, window.innerWidth - w - 8)}px`;
    tip.style.top = `${Math.min(cy + 16, window.innerHeight - h - 8)}px`;
  }

  private hideTooltip() {
    this.tipTile = -1;
    $('tooltip').hidden = true;
  }

  // ----------------------------------------------------------------- HUD

  refresh() {
    if (!this.game) return;
    // the game or the selection may have changed what the tooltip says
    this.tipTile = -1;
    this.renderer.invalidate();
    this.renderTopbar();
    this.renderNotes();
    this.renderSelection();
    this.renderCityPanel();
    this.renderEndTurn();
    this.requestRender();
    this.tutorial?.update();
    this.updateMusic();
  }

  /** The soundtrack follows the player's era in the manner of their people, and turns darker at war. */
  private updateMusic() {
    const g = this.game;
    const p = g.player(this.me);
    const culture = cultureOf(p.nation);
    if (g.s.winner) return music.setScene({ kind: 'menu', culture });
    // a game that opens in 1400 is already in the Middle Ages, whatever its oldest techs
    const era = p.techs.reduce((m, t) => Math.max(m, TECHS[t]?.era ?? 0), g.startEra === 'medieval' ? 3 : 1);
    const war = g.s.players.some((o) => o.alive && o.id !== this.me && g.atWar(this.me, o.id));
    music.setScene({ kind: 'game', style: styleForEra(era), mood: war ? 'war' : 'peace', culture });
  }

  /** Tiles of the open city (if it is ours), for the worked-tile overlay. */
  private openCityTiles(): CityTileInfo[] | null {
    if (this.cityPanel === null) return null;
    const city = this.game.city(this.cityPanel);
    if (!city || city.owner !== this.me) return null;
    const y = computeCityYields(this.game, city);
    const worked = new Set(y.worked);
    return y.tiles.map(({ t, y: ty }) => ({ tile: t, worked: worked.has(t), ...ty }));
  }

  requestRender() {
    if (this.frame) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0;
      const move = this.steering.step(now);
      if (move) {
        this.moveView(move);
        this.requestRender();
      }
      this.renderer.draw({
        selectedUnit: this.selectedUnit(),
        selectedTile: this.selTile,
        hoverTile: this.hover,
        reachable: this.reach,
        attackable: this.attackable,
        path: this.hoverPath,
        cityTiles: this.openCityTiles(),
        marker: this.tutorial?.marker,
        strike: this.strikeOverlay(),
      });
      this.renderer.drawMinimap(this.minimap);
    });
  }

  private empireTotals() {
    const g = this.game;
    let gold = 0;
    let sci = 0;
    let culture = 0;
    let pop = 0;
    let upkeep = 0;
    for (const c of g.citiesOf(this.me)) {
      const y = computeCityYields(g, c);
      gold += y.gold;
      sci += y.sci;
      culture += y.culture;
      pop += c.pop;
      upkeep += c.buildings.reduce((s, b) => s + BUILDINGS[b].upkeep, 0);
    }
    const units = g.unitsOf(this.me).length;
    const unitUpkeep = Math.max(0, units - (3 + g.citiesOf(this.me).length));
    return { gold, sci, culture, pop, upkeep: upkeep + unitUpkeep, net: gold - upkeep - unitUpkeep };
  }

  private renderTopbar() {
    const g = this.game;
    const p = g.player(this.me);
    ($('tb-swatch') as HTMLElement).style.background = p.color;
    $('tb-nation').textContent = p.name;
    fill($('tb-faith'), p.religion ? `${faithIcon(p.religion, 16)} <span class="tb-faith-name">${RELIGIONS[p.religion].name}</span>` : '');
    $('tb-faith').title = p.religion ? `State religion: ${RELIGIONS[p.religion].name}` : '';
    const t = this.empireTotals();
    $('tb-sci').textContent = `+${t.sci}`;
    fill($('tb-gold'), `${p.gold} <span class="delta ${t.net >= 0 ? 'pos' : 'neg'}">(${t.net >= 0 ? '+' : ''}${t.net})</span>`);
    $('tb-cult').textContent = `+${t.culture}`;
    const cities = g.citiesOf(this.me).length;
    $('tb-pop').textContent = `${cities} ${cities === 1 ? 'city' : 'cities'} · ${t.pop}`;
    fill($('tb-turn'), `Turn ${g.s.turn}<span class="tb-max">/${g.s.maxTurns}</span> · <b>${formatYear(g.year())}</b>`);
    this.renderResearchMeter(t.sci);
  }

  /** The ring in the top-left: what is being studied, and how far along. */
  private renderResearchMeter(sci: number) {
    const g = this.game;
    const p = g.player(this.me);
    const meter = $('tb-research');
    const r = p.research ? TECHS[p.research] : null;
    const needed = !r && g.availableTechs(this.me).length > 0;
    let pct = 0;
    let text: string;
    if (r) {
      const cost = g.techCost(this.me, r.id);
      const done = Math.min(p.researchProgress, cost);
      pct = (done / cost) * 100;
      const turns = sci > 0 ? Math.max(1, Math.ceil((cost - p.researchProgress) / sci)) : null;
      const goal = p.researchGoal && p.researchGoal !== p.research ? ` · → ${esc(TECHS[p.researchGoal].name)}` : '';
      text = `<b>${esc(r.name)}</b><small>${turns === null ? 'No science' : `${turns} turn${turns === 1 ? '' : 's'}`} · ${done}/${cost}${goal}</small>`;
    } else if (needed) text = `<b>Choose research</b><small>+${sci} science per turn</small>`;
    else text = `<b>All knowledge attained</b><small>+${sci} science per turn</small>`;
    fill(meter, `<span class="rm-ring" style="--p:${pct.toFixed(1)}%">${ico('sci')}</span><span class="rm-text">${text}</span>`);
    meter.classList.toggle('needed', needed);
  }

  // ------------------------------------------------------- notifications

  private renderNotes() {
    const notes = this.notes
      .map((e, i) => `<button class="note ${e.kind}" data-note="${i}" data-key="${e.turn} ${esc(e.text)}" title="${esc(e.text)}${e.tile !== undefined ? act(' (click to go there, right-click to dismiss)', ' (tap to go there)') : act(' (click to dismiss)', ' (tap to dismiss)')}" aria-label="${esc(e.text)}">${NOTE_GLYPH[e.kind]}</button>`)
      .join('');
    fill($('notes'), notes);
  }

  private dismissNote(note: LogEntry | undefined) {
    this.notes = this.notes.filter((n) => n !== note);
    this.hideTooltip();
    this.refresh();
  }

  private renderSelection() {
    const g = this.game;
    const el = $('selection');
    const u = this.selectedUnit();
    if (!u) {
      if (this.selTile >= 0 && this.cityPanel === null && g.isExplored(this.selTile)) {
        const t = g.map.tiles[this.selTile];
        const y = tileYield(g, this.selTile);
        const notes = [t.res ? RESOURCES[t.res].name : '', t.river ? 'River' : '', t.owner >= 0 ? esc(g.player(t.owner).name) : 'Unclaimed'].filter(Boolean).join(' · ');
        fill(el, `<div class="up-card"><div class="up-body tile">
          <div class="up-name">${TERRAIN[t.t].name}</div>
          <div class="up-stats"><span title="Food">${ico('food')} ${y.food}</span><span title="Production">${ico('prod')} ${y.prod}</span><span title="Gold">${ico('gold')} ${y.gold}</span></div>
          <div class="up-desc">${notes}</div></div></div>`);
        el.hidden = false;
      } else el.hidden = true;
      return;
    }
    const def = UNITS[u.type];
    const p = g.player(u.owner);
    const status = u.goto !== null ? 'Marching' : u.fortified ? 'Fortified' : u.sleeping ? 'Sleeping' : TERRAIN[g.map.tiles[u.tile].t].water ? 'Embarked' : '';
    const stack = g.unitsAt(u.tile).filter((x) => x.owner === this.me);
    const city = g.cityAt(u.tile);
    const actions: string[] = [];
    if (u.type === 'settler') actions.push(`<button class="primary" data-act="found" ${g.canFoundCity(u) ? `title="${esc(g.canFoundCity(u)!)}"` : ''}>Found city <kbd>B</kbd></button>`);
    if (def.strike) {
      actions.push(
        this.aiming === u.id
          ? `<button class="danger" data-act="aim">Cancel launch <kbd>Esc</kbd></button>`
          : `<button class="danger" data-act="aim">☢ Launch <kbd>L</kbd></button>`,
      );
    }
    if (u.type === 'missionary') {
      for (const c of preachTargets(g, u)) actions.push(`<button class="primary" data-act="preach" data-city="${c.id}">Preach in ${esc(c.name)} <kbd>P</kbd></button>`);
    }
    if (isMilitary(def)) actions.push(`<button data-act="fortify">Fortify <kbd>F</kbd></button>`);
    actions.push(`<button data-act="sleep">Sleep <kbd>S</kbd></button>`);
    if (u.fortified || u.sleeping) actions.push(`<button data-act="wake">Wake</button>`);
    if (u.goto !== null) actions.push(`<button data-act="cancel">Cancel march</button>`);
    actions.push(`<button data-act="skip">Skip <kbd>Space</kbd></button>`);
    actions.push(`<button data-act="disband">Disband <kbd>Del</kbd></button>`);
    if (city && city.owner === this.me) actions.push(`<button data-act="city">${esc(city.name)} →</button>`);
    const img = this.renderer.unitPortrait(u.type, p.color);
    const portrait = img ? `<img src="${img}" alt="">` : `<div class="token" style="background:${p.color};color:${textColorFor(p.color)}">${def.abbr}</div>`;
    const hpColor = u.hp > 60 ? 'var(--good)' : u.hp > 30 ? '#e0b84a' : 'var(--bad)';
    const stats = [
      `<span title="Moves left">${ico('mov')} ${u.moves}<small>/${def.moves}</small></span>`,
      def.cls !== 'civilian' ? `<span title="Attack strength">${ico('atk')} ${def.attack}</span><span title="Defence strength">${ico('def')} ${def.defense}</span>` : '',
      def.ranged ? `<span title="Ranged strength, range ${def.range}">${ico('rng')} ${def.ranged} <small>range ${def.range}</small></span>` : '',
    ].join('');
    const hint = def.strike
      ? this.aiming === u.id
        ? `<b class="neg">Aiming:</b> ${act('click', 'tap')} a tile within ${def.strike.range} tiles. Everything within ${def.strike.blast} tile${def.strike.blast > 1 ? 's' : ''} of it is destroyed.`
        : `Waits in its city until launched, up to ${def.strike.range} tiles away.`
      : u.type === 'missionary'
        ? `${act('Right-click to move.', 'Tap a tile to see the path, then tap again to move.')} Stand next to or inside a city of another faith, then preach.`
        : `${act('Right-click to move or attack.', 'Tap a tile to see the path or the odds, then tap again to go. Hold a tile to inspect it, or to move onto your own units.')}${isRanged(def) ? ' Ranged units strike from two tiles away.' : ''}`;
    fill(el, `
      <div class="up-actions">${actions.join('')}</div>
      <div class="up-card">
        <div class="up-portrait" style="--team:${p.color}">${portrait}</div>
        <div class="up-body">
          <div class="up-name">${def.name}${u.veteran ? ' <span title="Veteran">★</span>' : ''}${u.religion ? ` ${faithIcon(u.religion, 16)}` : ''}${status ? `<span class="status">${status}</span>` : ''}</div>
          <div class="up-stats">${stats}</div>
          <div class="up-hp" title="Health">${ico('hp')}<span class="hpbar"><i style="width:${u.hp}%;background:${hpColor}"></i></span><b>${u.hp}</b></div>
          <div class="up-desc">${u.religion ? `Preaches ${RELIGIONS[u.religion].name}. ` : ''}${esc(def.description)}</div>
          ${stack.length > 1 ? `<div class="stack">${stack.map((x) => `<button data-unit="${x.id}" class="${x.id === u.id ? 'on' : ''}">${UNITS[x.type].abbr} ${x.hp < 100 ? x.hp : ''}${x.moves > 0 ? '' : ' ·'}</button>`).join('')}</div>` : ''}
          <div class="hint">${hint}</div>
        </div>
      </div>`);
    el.hidden = false;
  }

  private onSelectionClick(e: MouseEvent) {
    const el = e.target as HTMLElement;
    const act = el.closest<HTMLElement>('[data-act]')?.dataset.act;
    const unit = el.closest<HTMLElement>('[data-unit]')?.dataset.unit;
    if (unit) {
      const u = this.game.unit(Number(unit));
      if (u) {
        this.selectUnit(u);
        sfx.play('select');
      }
      this.refresh();
      return;
    }
    if (act === 'city') {
      const u = this.selectedUnit();
      const c = u && this.game.cityAt(u.tile);
      if (c) {
        this.deselect();
        this.selTile = c.tile;
        this.openCityPanel(c.id);
        this.refresh();
      }
      return;
    }
    const city = el.closest<HTMLElement>('[data-city]')?.dataset.city;
    if (act) this.unitAction(act, city !== undefined ? Number(city) : undefined);
  }

  // ---------------------------------------------------------- city panel

  private openCityPanel(id: number) {
    // another city's panel starts at the top
    if (id !== this.cityPanel) fill($('city-panel'), '');
    this.cityPanel = id;
    document.body.classList.add('city-open');
    this.renderCityPanel();
    this.keepCityInView(id);
  }

  /** On a phone the city panel is a sheet over the lower map: bring the city up into the strip above it. */
  private keepCityInView(id: number) {
    const city = this.game.city(id);
    const panel = $('city-panel');
    if (!city || panel.hidden) return;
    const sheet = panel.getBoundingClientRect();
    // only when the panel spans the screen (a sheet), not when it stands at the side
    if (sheet.width < window.innerWidth - 2) return;
    const [, y] = this.renderer.tileScreenPos(city.tile);
    const top = $('topbar').getBoundingClientRect().bottom;
    if (y > top + 40 && y < sheet.top - 40) return;
    this.renderer.pan(0, (top + sheet.top) / 2 - y);
    this.requestRender();
  }

  private closeCityPanel() {
    this.cityPanel = null;
    $('city-panel').hidden = true;
    document.body.classList.remove('city-open');
  }

  private renderCityPanel() {
    const el = $('city-panel');
    if (this.cityPanel === null) return void (el.hidden = true);
    const g = this.game;
    const city = g.city(this.cityPanel);
    if (!city) return this.closeCityPanel();
    const owner = g.player(city.owner);
    if (city.owner !== this.me) {
      const defenders = g.visible[city.tile] ? g.unitsAt(city.tile).length : '?';
      fill(el, `
        <div class="cp-head"><span class="cp-pop" title="Population">${city.pop}</span><h2>${esc(city.name)}<div class="sub"><span class="swatch" style="background:${owner.color}"></span> ${esc(owner.name)}</div></h2>
        <button class="close" data-act="close" aria-label="Close">✕</button></div>
        <div class="cp-body">
          <p>Size <b>${city.pop}</b>${city.isCapital ? ' · Capital' : ''} · defenders: <b>${defenders}</b></p>
          <p>Relation: ${g.atWar(this.me, city.owner) ? '<span class="status-war">At war</span>' : '<span class="status-peace">Peace</span>'}</p>
          ${this.faithBlock(city)}
          ${city.buildings.length ? `<h3>Known buildings</h3><div class="chips">${city.buildings.map((b) => `<span class="chip ${BUILDINGS[b].wonder ? 'wonder' : ''}">${BUILDINGS[b].name}</span>`).join('')}</div>` : ''}
        </div>`);
      el.hidden = false;
      return;
    }
    const y = computeCityYields(g, city);
    const need = growthThreshold(city.pop);
    const growTurns = y.surplus > 0 ? Math.ceil((need - city.food) / y.surplus) : null;
    const cost = city.build ? buildCost(city.build) : 0;
    const prod = effectiveProd(g, city, city.build, y.prod);
    const turns = city.build && city.build.kind !== 'wealth' && prod > 0 ? Math.max(1, Math.ceil((cost - city.prod) / prod)) : null;
    const buy = buyCost(g, city);
    const items = availableBuilds(g, city);
    const itemRow = (b: BuildItem) => {
      const c = buildCost(b);
      const pr = effectiveProd(g, city, b, y.prod);
      const t = b.kind === 'wealth' ? '' : pr > 0 ? `${Math.max(1, Math.ceil(Math.max(0, c - (city.build && sameItem(city.build, b) ? city.prod : 0)) / pr))} turns` : '—';
      const desc = b.kind === 'unit' ? UNITS[b.id].description : b.kind === 'building' ? buildingText(BUILDINGS[b.id]) + resourcesHere(b.id) : 'Convert production into gold.';
      const stats = b.kind === 'unit' && UNITS[b.id].cls !== 'civilian' ? ` · ${UNITS[b.id].attack}/${UNITS[b.id].defense}${UNITS[b.id].ranged ? ` R${UNITS[b.id].ranged}` : ''}` : '';
      const on = city.build && sameItem(city.build, b);
      const key = b.kind === 'wealth' ? 'wealth:' : `${b.kind}:${b.id}`;
      return `<button data-build="${key}" class="${on ? 'on' : ''}"><span class="bname">${buildName(b)}${b.kind === 'building' && BUILDINGS[b.id].wonder ? ' ★' : ''}</span><span class="bturns">${b.kind === 'wealth' ? '' : `${c} · ${t}`}</span><span class="bdesc">${esc(desc)}${stats}</span></button>`;
    };
    // how many of a building's resources this city has to work
    const resourcesHere = (id: string) => {
      const on = BUILDINGS[id].effects.resources?.on;
      if (!on) return '';
      const n = y.tiles.filter((c) => on.includes(g.map.tiles[c.t].res!)).length;
      return n ? ` (${n} here)` : ' (none here)';
    };
    const units = items.filter((b) => b.kind === 'unit');
    const buildings = items.filter((b) => b.kind === 'building' && !BUILDINGS[b.id].wonder && !BUILDINGS[b.id].project);
    const wonders = items.filter((b) => b.kind === 'building' && BUILDINGS[b.id].wonder);
    const projects = items.filter((b) => b.kind === 'building' && BUILDINGS[b.id].project);
    const wealth = items.filter((b) => b.kind === 'wealth');
    fill(el, `
      <div class="cp-head"><span class="cp-pop" title="Population">${city.pop}</span><h2>${city.isCapital ? '★ ' : ''}${esc(city.name)}<div class="sub">Size ${city.pop} · founded ${formatYear(g.year(city.founded))}${city.unrest ? ` · <span class="neg">unrest ${city.unrest} turns</span>` : ''}</div></h2>
      <button class="close" data-act="close" aria-label="Close">✕</button></div>
      <div class="cp-body">
        <div class="yields">
          <div><span class="ico food"></span><b class="${y.surplus >= 0 ? 'pos' : 'neg'}">${y.surplus >= 0 ? '+' : ''}${y.surplus}</b>food</div>
          <div><span class="ico prod"></span><b>${y.prod}</b>prod</div>
          <div><span class="ico gold"></span><b>${y.gold}</b>gold</div>
          <div><span class="ico sci"></span><b>${y.sci}</b>sci</div>
          <div><span class="ico cult"></span><b>${y.culture}</b>culture</div>
        </div>
        <div style="margin-top:8px;font-size:12px">Growth ${city.food}/${need} ${growTurns ? `· ${growTurns} turns` : y.surplus < 0 ? '· <span class="neg">starving</span>' : '· stagnant'}</div>
        <div class="bar food"><i style="width:${Math.min(100, (city.food / need) * 100)}%"></i></div>
        <h3>Citizens</h3>
        <div class="focus" role="group" aria-label="City focus">${CITY_FOCUSES.map((f) => `<button data-focus="${f}" class="${(city.focus ?? 'balanced') === f ? 'on' : ''}" aria-pressed="${(city.focus ?? 'balanced') === f}">${FOCUS_LABEL[f]}</button>`).join('')}</div>
        <div class="hint">Working ${y.worked.length} of ${y.tiles.length} tiles${y.idle ? ` · <span class="neg">${y.idle} idle: the city has outgrown its land</span>` : ''}. Worked tiles are outlined on the map.</div>
        <h3>Faith</h3>
        ${this.faithBlock(city)}
        <h3>Production</h3>
        <div class="build-current">
          ${city.build ? `<b>${buildName(city.build)}</b> <span class="muted">${city.build.kind === 'wealth' ? `+${Math.floor(y.prod / 2)} gold/turn` : `${Math.min(city.prod, cost)}/${cost} · ${turns ?? '∞'} turns`}</span>` : '<span class="neg">Nothing — choose below</span>'}
          ${city.build && city.build.kind !== 'wealth' ? `<div class="bar prod"><i style="width:${Math.min(100, (city.prod / Math.max(1, cost)) * 100)}%"></i></div>` : ''}
          ${buy !== null ? `<button data-act="buy" ${g.player(this.me).gold < buy ? 'disabled' : ''} style="margin-top:6px">Buy for ${buy} gold</button>` : ''}
          ${city.build?.kind === 'unit' && city.build.id === 'settler' && city.pop < 2 ? '<div class="hint">Settlers need the city to reach size 2.</div>' : ''}
        </div>
        <h3>Units</h3><div class="build-list">${units.map(itemRow).join('')}</div>
        ${this.lockedHint(city)}
        ${buildings.length ? `<h3>Buildings</h3><div class="build-list">${buildings.map(itemRow).join('')}</div>` : ''}
        ${wonders.length ? `<h3>World wonders</h3><div class="build-list">${wonders.map(itemRow).join('')}</div>` : ''}
        ${projects.length || spaceStatus(g, this.me) ? `<h3>National projects</h3>${spaceStatus(g, this.me) ? `<div class="hint space">${spaceStatus(g, this.me)}</div>` : ''}<div class="build-list">${projects.map(itemRow).join('')}</div>` : ''}
        <h3>Other</h3><div class="build-list">${wealth.map(itemRow).join('')}</div>
        ${city.buildings.length ? `<h3>Built</h3><div class="chips">${city.buildings.map((b) => `<span class="chip ${BUILDINGS[b].wonder ? 'wonder' : ''}" title="${esc(buildingText(BUILDINGS[b]))}">${BUILDINGS[b].name}</span>`).join('')}</div>` : ''}
      </div>`);
    el.hidden = false;
  }

  /** Faith of a city: what it follows, what that gives, and how its people are split. */
  private faithBlock(city: City): string {
    const g = this.game;
    if (!city.religion) return '';
    const rel = RELIGIONS[city.religion];
    const holy = holyReligion(g, city);
    const mine = city.owner === this.me;
    const fy = faithYields(g, city);
    const gains = [fy.culture && `+${fy.culture} culture`, fy.sci && `+${fy.sci} science`, fy.gold && `+${fy.gold} gold`].filter(Boolean).join(', ');
    const shares = faithShares(city).filter((x) => x.share >= 0.02);
    const state = g.player(city.owner).religion;
    const dissent = state && state !== city.religion;
    return `<div class="faith">
        <div>${faithIcon(city.religion, 16)} <b>${rel.name}</b>${holy ? ` · <span class="holy">holy city of ${RELIGIONS[holy].name}</span>` : ''}${mine && gains ? ` <span class="muted">· ${gains}</span>` : ''}</div>
        ${shares.length > 1 ? `<div class="faith-bar" aria-label="Followers">${shares.map((x) => `<i style="width:${(x.share * 100).toFixed(1)}%;background:${RELIGIONS[x.religion].color}" title="${RELIGIONS[x.religion].name} ${Math.round(x.share * 100)}%"></i>`).join('')}</div>
        <div class="faith-legend">${shares.map((x) => `<span>${faithIcon(x.religion, 11)} ${RELIGIONS[x.religion].adjective} ${Math.round(x.share * 100)}%</span>`).join('')}</div>` : ''}
        ${dissent && mine ? `<div class="neg" style="font-size:12px">Dissent: your state religion is ${RELIGIONS[state].name}. −${Math.round(DISSENT_PROD_PCT * 100)}% production until a Missionary converts the city.</div>` : ''}
      </div>`;
  }

  private onCityClick(e: MouseEvent) {
    const el = e.target as HTMLElement;
    const act = el.closest<HTMLElement>('[data-act]')?.dataset.act;
    const build = el.closest<HTMLElement>('[data-build]')?.dataset.build;
    const city = this.cityPanel !== null ? this.game.city(this.cityPanel) : undefined;
    if (act === 'close') {
      this.closeCityPanel();
      this.selTile = -1;
      this.refresh();
      return;
    }
    if (!city || city.owner !== this.me) return;
    const focus = el.closest<HTMLElement>('[data-focus]')?.dataset.focus as CityFocus | undefined;
    if (focus) this.game.setFocus(city, focus);
    if (act === 'buy') {
      if (this.game.buy(city)) {
        sfx.play('buy');
        this.toast(`Purchased — ${buildName(city.build)} will be ready next turn.`);
      } else sfx.play('error');
    }
    if (build) {
      const [kind, id] = build.split(':');
      const item: BuildItem = kind === 'wealth' ? { kind: 'wealth' } : ({ kind, id } as BuildItem);
      this.game.setBuild(city, item);
      sfx.play('build');
    }
    this.refresh();
  }

  // ----------------------------------------------------------- end turn

  private pendingStep(): { label: string; run: () => void } | null {
    const g = this.game;
    const p = g.player(this.me);
    if (!p.research && g.availableTechs(this.me).length) return { label: 'Choose Research', run: () => this.openTech() };
    const idleCity = g.citiesOf(this.me).find((c) => !c.build);
    if (idleCity)
      return {
        label: 'Choose Production',
        run: () => {
          this.deselect();
          this.selTile = idleCity.tile;
          this.renderer.centerOn(idleCity.tile);
          this.openCityPanel(idleCity.id);
          this.refresh();
        },
      };
    const idle = this.idleUnits();
    if (idle.length)
      return {
        label: `Next Unit (${idle.length})`,
        run: () => {
          this.nextUnit(true, true);
          this.refresh();
        },
      };
    return null;
  }

  private renderEndTurn() {
    const btn = $('btn-endturn') as HTMLButtonElement;
    const step = this.pendingStep();
    btn.textContent = step ? step.label : 'End Turn';
    btn.title = step ? 'Press Enter to end the turn anyway' : 'End turn (Enter)';
    btn.classList.toggle('primary', !step);
    btn.disabled = this.busy || !!this.game.s.winner;
  }

  private endTurnButton() {
    const step = this.pendingStep();
    if (step) step.run();
    else this.endTurn();
  }

  endTurn() {
    if (this.busy || this.game.s.winner) return;
    this.flushAutosave();
    this.busy = true;
    this.turnEvents = [];
    $('busy').hidden = false;
    this.renderEndTurn();
    window.setTimeout(() => {
      try {
        this.game.endTurn();
      } finally {
        this.busy = false;
        $('busy').hidden = true;
      }
      this.scheduleAutosave();
      this.afterTurn();
    }, 30);
  }

  /**
   * Autosave once the new turn is on screen: writing half a megabyte of JSON
   * to localStorage is slower than the other realms' turns, and the player
   * shouldn't wait for it.
   */
  private scheduleAutosave() {
    this.flushAutosave();
    // a link can start a self-playing game (see main.ts): it must not replace the player's own
    if (this.autopilot) return;
    const game = this.game;
    let handle = 0;
    const idle = typeof window.requestIdleCallback === 'function';
    const run = () => {
      if (this.autosave !== run) return;
      this.autosave = null;
      if (idle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      const saved = storage.save(game, storage.AUTOSAVE);
      // once, not every turn; and again if saving works for a while and then stops
      if (!saved && !this.autosaveFailed) this.toast(`This turn was not autosaved. ${SAVE_REFUSED}`, 12000, true);
      this.autosaveFailed = !saved;
    };
    this.autosave = run;
    handle = idle ? window.requestIdleCallback(run, { timeout: 1500 }) : window.setTimeout(run, 100);
  }

  /** Write a waiting autosave now: before another turn, a new game, or the page going away. */
  flushAutosave() {
    this.autosave?.();
  }

  private async afterTurn() {
    const g = this.game;
    this.renderLog();
    const struck = this.showBlasts();
    this.showBattles();
    const cues = turnCues(this.turnEvents, { me: this.me, isMinor: (p) => g.player(p).isMinor, gunpowder: g.player(this.me).techs.includes('gunpowder') });
    this.notes = this.turnEvents.filter((e) => this.relevant(e) && (e.kind !== 'info' || e.players.includes(this.me))).slice(-MAX_NOTES).reverse();
    this.turnEvents = [];
    const disaster = this.showDisasters();
    if (this.checkWinner()) {
      this.turnDone?.();
      return;
    }
    const sounds: SfxId[] = disaster ? [disaster, ...cues] : cues;
    if (!struck) sfx.sequence(sounds.length ? sounds.slice(0, 3) : ['turn']);
    // peace offers from AIs
    this.autopilot?.answerProposals();
    for (const prop of [...g.s.proposals]) {
      if (prop.to !== this.me) continue;
      g.s.proposals = g.s.proposals.filter((x) => x !== prop);
      if (!g.atWar(prop.from, this.me)) continue;
      const ok = await confirmDialog(`${g.player(prop.from).name} sues for peace`, `${g.player(prop.from).ruler || 'Their envoys'} offer${g.player(prop.from).ruler ? 's' : ''} to end the war. A treaty will last at least 10 turns.`, 'Accept peace', false);
      if (ok) {
        g.makePeace(prop.from, this.me);
        sfx.play('peace');
      }
    }
    this.selUnit = null;
    this.nextUnit(true);
    this.computeReach();
    this.refresh();
    const p = g.player(this.me);
    if (!this.autopilot && !p.research && g.availableTechs(this.me).length && this.researchPrompted !== g.s.turn) {
      this.researchPrompted = g.s.turn;
      this.openTech();
    }
    this.turnDone?.();
  }

  /**
   * For testing: a bot plays the human's realm for up to `turns` turns through
   * the interface, which draws every turn. Rules are checked after each turn;
   * the problems found, and any errors thrown, come back.
   */
  async autoplay(turns = 50): Promise<{ turns: number; problems: string[] }> {
    const bot = new Bot(this.game, this.me);
    this.autopilot = bot;
    const problems: string[] = [];
    const onError = (e: ErrorEvent | PromiseRejectionEvent) => problems.push(`turn ${this.game.s.turn}: ${'message' in e ? e.message : String(e.reason)}`);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    let played = 0;
    try {
      for (; played < turns && !this.game.s.winner && problems.length < 20; played++) {
        bot.rebind(this.game);
        bot.playTurn();
        this.refresh();
        const done = new Promise<void>((resolve) => (this.turnDone = resolve));
        this.endTurn();
        await done;
        await new Promise((r) => requestAnimationFrame(r));
        for (const p of invariantProblems(this.game)) problems.push(`turn ${this.game.s.turn}: ${p}`);
      }
    } finally {
      this.autopilot = null;
      this.turnDone = null;
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
    }
    return { turns: played, problems };
  }

  // ---------------------------------------------------------- super weapons

  private strikeOverlay(): { tiles: number[]; ok: boolean } | null {
    const u = this.aiming !== null ? this.game.unit(this.aiming) : undefined;
    if (!u || this.hover < 0) return null;
    return { tiles: strikePreview(this.game, u, this.hover).tiles, ok: !cannotStrike(this.game, u, this.hover) };
  }

  /** What a strike on `tile` would do, as HTML. */
  private strikeSummary(u: Unit, tile: number): string {
    const g = this.game;
    const why = cannotStrike(g, u, tile);
    if (why) return `<span class="neg">${esc(why)}</span>`;
    const pv = strikePreview(g, u, tile);
    const lines = [`<b>☢ ${UNITS[u.type].name}</b>`];
    lines.push(`Destroys ${pv.otherUnits} enemy unit${pv.otherUnits === 1 ? '' : 's'}${pv.ownUnits ? ` and <span class="neg">${pv.ownUnits} of yours</span>` : ''}`);
    for (const c of pv.cities) lines.push(`${c.owner === this.me ? '<span class="neg">' : ''}${esc(c.name)} (size ${c.pop}) is devastated${c.owner === this.me ? '</span>' : ''}`);
    lines.push(`Fallout for ${FALLOUT_TURNS} turns`);
    if (pv.newWars.length) lines.push(`<span class="neg">War with ${pv.newWars.map((p) => esc(g.player(p).name)).join(', ')}</span>`);
    if (pv.shielded) lines.push(`<span class="neg">A Missile Shield covers it: ${Math.round(SHIELD_CHANCE * 100)}% chance it is shot down</span>`);
    return lines.join('<br>');
  }

  private async tryLaunch(tile: number) {
    const g = this.game;
    const u = this.aiming !== null ? g.unit(this.aiming) : undefined;
    if (!u || tile < 0) return;
    const why = cannotStrike(g, u, tile);
    if (why) return this.toast(why);
    const pv = strikePreview(g, u, tile);
    const where = g.cityAt(tile)?.name ?? 'this tile';
    const text = [
      `Every unit within ${UNITS[u.type].strike!.blast} tile${UNITS[u.type].strike!.blast > 1 ? 's' : ''} dies: ${pv.otherUnits} enemy${pv.ownUnits ? ` and ${pv.ownUnits} of yours` : ''}.`,
      pv.cities.length ? `${pv.cities.map((c) => c.name).join(', ')} will be devastated.` : '',
      `The land stays poisoned for ${FALLOUT_TURNS} turns, and the world will remember who used the bomb.`,
      pv.newWars.length ? `This means war with ${pv.newWars.map((p) => g.player(p).name).join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const ok = await confirmDialog(`Launch the ${UNITS[u.type].name} at ${where}?`, text, 'Launch');
    if (!ok) return;
    this.aiming = null;
    g.launch(u, tile);
    if (!this.showBlasts()) sfx.play('nuke');
    this.renderLog();
    this.afterAction();
  }

  /** Animate strikes the player can see, and warn when one hit the player. Returns whether any was seen. */
  private showBlasts(): boolean {
    const g = this.game;
    let seen = false;
    for (const b of g.blasts) {
      if (!g.isExplored(b.tile)) continue;
      this.renderer.showBlast(b.tile, b.radius, b.intercepted);
      if (!seen) sfx.play(b.intercepted ? 'intercept' : 'nuke');
      seen = true;
      const mine = g.cityAt(b.tile)?.owner === this.me || g.map.tiles[b.tile].owner === this.me;
      if (mine && b.by !== this.me) {
        this.renderer.centerOn(b.tile);
        this.toast(b.intercepted ? `Your Missile Shield shot down a ${g.player(b.by).adjective} strike!` : `☢ ${g.player(b.by).name} has struck ${g.cityAt(b.tile)?.name ?? 'your land'} with a nuclear weapon!`, 6000);
      }
    }
    g.blasts = [];
    return seen;
  }

  /** Warn about natural disasters that hit the player this turn. Returns the sound of the first. */
  private showDisasters(): SfxId | null {
    const g = this.game;
    const mine = g.disasters.filter((d) => d.players.includes(this.me));
    g.disasters = [];
    if (!mine.length) return null;
    const more = mine.length > 1 ? ` (+${mine.length - 1} more in the log)` : '';
    this.toast(`${mine[0].text}${more}`, 6000);
    return disasterSound(mine[0].id);
  }

  private checkWinner(): boolean {
    if (!this.game.s.winner) return false;
    if (!this.endPlayed) sfx.play(this.game.s.winner.player === this.me ? 'victory' : 'defeat');
    this.endPlayed = true;
    this.gameOver();
    return true;
  }

  private gameOver() {
    showGameOver(
      this.game,
      () => this.menu(),
      () => this.refresh(),
    );
  }

  // ------------------------------------------------------------- dialogs

  private openTech() {
    showTech(this.game, {
      research: (tech) => {
        this.game.setResearchGoal(this.me, null);
        this.game.setResearch(this.me, tech);
        sfx.play('research');
        this.refresh();
      },
      goal: (tech) => {
        this.game.setResearchGoal(this.me, tech);
        if (tech) this.toast(`Research goal: ${TECHS[tech].name}. Each step will be chosen for you.`);
        this.refresh();
      },
    });
  }

  private openDiplomacy() {
    const g = this.game;
    showDiplomacy(g, {
      declareWar: async (pid) => {
        closeDialog('dlg-diplo');
        const ok = await confirmDialog(`Declare war on ${g.player(pid).name}?`, 'Their armies and cities become hostile at once.', 'Declare war');
        if (ok) {
          g.declareWar(this.me, pid);
          sfx.play('war');
        }
        this.refresh();
        this.renderLog();
      },
      proposePeace: (pid) => {
        if (peaceWouldBeAccepted(g, pid)) {
          g.makePeace(this.me, pid);
          sfx.play('peace');
          this.toast(`${g.player(pid).name} accepts peace.`);
        } else this.toast(`${g.player(pid).name} refuses — they believe the war still favours them.`, 3200, true);
        closeDialog('dlg-diplo');
        this.refresh();
        this.renderLog();
      },
    });
  }

  private openEmpire() {
    showEmpire(this.game, (id) => {
      const c = this.game.city(id);
      if (!c) return;
      this.deselect();
      this.selTile = c.tile;
      this.renderer.centerOn(c.tile);
      this.openCityPanel(id);
      this.refresh();
    });
  }

  /** Units the realm could train but for a strategic resource it has none of. */
  private lockedHint(city: City): string {
    const locked = lockedUnits(this.game, city.owner);
    if (!locked.length) return '';
    const byRes = new Map<string, string[]>();
    for (const { def, res } of locked) byRes.set(res, [...(byRes.get(res) ?? []), def.name]);
    const lines = [...byRes].map(([res, names]) => `<b>${names.join(', ')}</b> need${names.length === 1 ? 's' : ''} ${RESOURCES[res as ResourceId].name} within your borders.`);
    return `<div class="hint">${lines.join(' ')} Settle or grow your borders onto a source, or take one.</div>`;
  }

  // ----------------------------------------------------------------- log

  private relevant(e: LogEntry): boolean {
    const me = this.me;
    if (e.players.includes(me)) return true;
    if (e.players.length === 0) return true;
    if (e.kind === 'wonder' || e.kind === 'war' || e.kind === 'peace') return !e.players.every((p) => this.game.player(p).isMinor);
    if (e.kind === 'tech') return false;
    return e.tile !== undefined && !!this.game.visible[e.tile];
  }

  private onLogEntry(e: LogEntry) {
    if (this.busy) this.turnEvents.push(e);
    else if (this.relevant(e)) this.renderLog();
  }

  private renderLog() {
    // a collapsed log is drawn when it is opened
    if ($('log').classList.contains('collapsed')) return;
    const entries = this.game.s.log.filter((e) => this.relevant(e)).slice(-60);
    // unchanged: skip rebuilding the list, and the forced layout of scrolling it
    if (entries.length === this.logShown.length && entries.every((e, i) => e === this.logShown[i])) return;
    this.logShown = entries;
    $('log-list').innerHTML = entries
      .map((e) => `<li class="${e.kind}" ${e.tile !== undefined ? `data-tile="${e.tile}"` : ''}><span class="t">${shortYear(this.game.year(e.turn))}</span>${esc(e.text)}</li>`)
      .join('');
    // scroll to the newest at the next frame, with its layout, rather than forcing one now
    const list = $('log-list');
    requestAnimationFrame(() => (list.scrollTop = list.scrollHeight));
  }

  /** Turn sound effects on or off. */
  private toggleSound() {
    sfx.setEnabled(!sfx.enabled);
    if (sfx.enabled) sfx.play('select');
    this.audioChanged();
    this.toast(sfx.enabled ? 'Sound on.' : 'Sound off.', 1500);
  }

  /** Turn the soundtrack on or off. */
  private toggleMusic() {
    music.setEnabled(!music.enabled);
    this.audioChanged();
    this.toast(music.enabled ? 'Music on.' : 'Music off.', 1500);
  }

  private audioChanged() {
    updateAudioRest();
    this.renderSoundButton();
  }

  renderSoundButton() {
    const m = $('btn-music');
    m.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5a3 3 0 1 1-2-2.8V5l11-2v11.5a3 3 0 1 1-2-2.8V6.6l-7 1.3z" fill="currentColor"/>${music.enabled ? '' : '<path d="M3 3l18 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'}</svg>`;
    m.setAttribute('aria-pressed', String(music.enabled));
    m.title = music.enabled ? 'Music on — click to mute (Shift+M)' : 'Music off — click to play (Shift+M)';
    const b = $('btn-sound');
    const waves = sfx.enabled
      ? '<path d="M16 8.5a5 5 0 0 1 0 7M18.6 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
      : '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5h4l5-4.5v14l-5-4.5H3z" fill="currentColor"/>${waves}</svg>`;
    b.setAttribute('aria-pressed', String(sfx.enabled));
    b.title = sfx.enabled ? 'Sound on — click to mute (M)' : 'Sound off — click to unmute (M)';
  }

  /** Show a short message; `error` adds a warning sound. */
  toast(text: string, ms = 3200, error = false) {
    if (error) sfx.play('error');
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (t.hidden = true), ms);
  }
}

function sameItem(a: BuildItem, b: BuildItem): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'wealth') return true;
  return (a as { id: string }).id === (b as { id: string }).id;
}
