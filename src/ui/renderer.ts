// Canvas 2D renderer for the hex map.
//
// The map is drawn in two cached layers plus a live layer:
//   terrain  – textures, terrain blending, coastlines, relief, forests, rivers
//              and resources. Depends only on the map, so it is rendered once
//              per zoom level.
//   politics – territory tint, borders, fog of war and unexplored land.
//              Re-rendered whenever the game state changes (invalidate()).
//   live     – selection, paths, cities, units and labels, drawn every frame.
//
// Both cached layers are split into square chunks of tiles, rendered lazily
// for the visible part of the map at the current zoom bucket and blitted each
// frame. Chunks that are out of date are redrawn under a per-frame time budget
// so panning and zooming stay smooth.

import { ResourceId, TERRAIN, TerrainId } from '../core/data/terrain';
import { BUILDINGS } from '../core/data/buildings';
import { UNITS } from '../core/data/units';
import type { Game } from '../core/game';
import { hexCenter, neighbor, neighbors, pixelToTile, SQRT3 } from '../core/hex';
import { fbm, hash2 } from '../core/rng';
import type { PathStep } from '../core/rules/movement';
import type { City, Unit } from '../core/types';
import { drawResourceBadge, drawUnitEmblem, shieldPath } from './render/icons';
import { drawFaithBadge } from './render/faith';
import { medallion } from './render/medallion';
import type { ReligionId } from '../core/data/religions';
import { band, riverShape } from './render/rivers';
import { forgetTextures, terrainPatterns } from './render/textures';

type Models = typeof import('./render/three/models');

/** Hex radius in world units. */
export const HEX = 48;
const W = SQRT3 * HEX;
const ROW = 1.5 * HEX;
/**
 * The map art (relief, vegetation, cities, icons) is drawn for a hex of
 * radius ART; it is scaled by S to fill the real hex.
 */
const ART = 30;
const S = HEX / ART;
/** World units covered by one repeat of a terrain texture. */
const TEXTURE_WORLD = 192 * S;

export interface CityTileInfo {
  tile: number;
  worked: boolean;
  food: number;
  prod: number;
  gold: number;
}

export interface Overlay {
  selectedUnit: Unit | null;
  selectedTile: number;
  hoverTile: number;
  reachable: Map<number, number> | null;
  attackable: Set<number>;
  path: PathStep[] | null;
  /** tiles of the open city, with what each yields and whether it is worked */
  cityTiles: CityTileInfo[] | null;
  /** a tile the tutorial points at */
  marker?: number;
  /** tiles a super weapon aimed at the hover tile would hit; ok = it can be launched there */
  strike?: { tiles: number[]; ok: boolean } | null;
}

/** A nuclear detonation (or interception) being animated. */
interface BlastEffect {
  tile: number;
  radius: number;
  intercepted: boolean;
  start: number;
}

const BLAST_MS = 1800;

/** The cost of a fight, rising from the unit that paid it. */
interface Loss {
  tile: number;
  text: string;
  mine: boolean;
  start: number;
}

const LOSS_MS = 1600;
/** Between two losses on the same tile. */
const LOSS_GAP_MS = 500;

/** A unit sliding along the tiles it has just crossed. */
interface Glide {
  path: number[];
  start: number;
  ms: number;
}

/** Time to cross one tile, and at most for a whole move: short of the pause before the next unit is chosen (App.afterAction). */
const GLIDE_STEP_MS = 90;
const GLIDE_MAX_MS = 240;

/** The radiation trefoil, centred on (x, y). */
export function drawTrefoil(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, bg: string, fg: string) {
  ctx.beginPath();
  ctx.arc(x, y, r * 1.25, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a - 0.52) * r * 0.3, y + Math.sin(a - 0.52) * r * 0.3);
    ctx.arc(x, y, r, a - 0.52, a + 0.52);
    ctx.arc(x, y, r * 0.3, a + 0.52, a - 0.52, true);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

function mix(a: string, b: string, k: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

export function textColorFor(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? '#141414' : '#ffffff';
}

const CORNERS: [number, number][] = Array.from({ length: 6 }, (_, k) => {
  const a = (Math.PI / 180) * (60 * k - 30);
  return [Math.cos(a), Math.sin(a)];
});

/** Which land terrain bleeds into which: higher ranks soften into lower. */
const BLEND_RANK: Partial<Record<TerrainId, number>> = {
  desert: 1,
  plains: 2,
  grassland: 3,
  marsh: 4,
  hills: 5,
  forest: 6,
  mountains: 7,
};

/**
 * A terrain thins out over its neighbour in so many strokes along the edge, each narrower than the
 * last. Together they hide all but a trace of the neighbour at the edge, and fall off smoothly to
 * nothing at `EDGE_REACH`.
 */
const EDGE_REACH = HEX * 0.5;
const EDGE_COVER = 0.94;
const EDGE_STEPS = 6;
const EDGE_STROKES: [reach: number, alpha: number][] = Array.from({ length: EDGE_STEPS }, (_, k) => {
  const cover = (i: number) => EDGE_COVER * (i / EDGE_STEPS) ** 2 * (3 - 2 * (i / EDGE_STEPS));
  // what this stroke must add to the wider ones, to come to cover(k + 1)
  return [EDGE_REACH * (1 - k / EDGE_STEPS), 1 - (1 - cover(k + 1)) / (1 - cover(k))];
});

const RIVER = '#4d8fc4';

/** How far the fog of war and the unexplored dark reach into the land beside them, and in how many steps they thin out. */
const FADE = 12;
const FADE_STEPS = 8;

/** Closest zoom: a hex about 120 px across its flats. */
export const MAX_ZOOM = 2.5;
/** Zoom a new game opens at, centred on the capital: about 15 hexes across a laptop screen. */
export const START_ZOOM = 1.15;

/** Units are drawn as 3D models from this many screen pixels per art unit (a hex about 33 px across). */
const MODEL_ZOOM = 0.55;
/** Size of unit models relative to the map art (1 = a man as tall as about a quarter hex). */
const UNIT_SCALE = 1.55;
/** Size of city models relative to the map art. */
const CITY_SCALE = 1.3;
/** Size of resource models relative to the map art. */
const RESOURCE_SCALE = 1.6;
/** Resources are drawn as 3D models from this many screen pixels per art unit; flat badges below. */
const RESOURCE_MODEL_ZOOM = 0.75;
/** Resolution of the unit panel's portraits: sharp on a phone as well. */
const PORTRAIT_PPU = 6;
/** Time per frame that may be spent baking model sprites. */
const BAKE_BUDGET_MS = 12;

/** Pixel budget for all cached chunks (both layers): so many screenfuls, within limits. Each megapixel takes 4 MB. */
const CHUNK_SCREENS = 20;
const CHUNK_PIXELS_MIN = 16e6;
const CHUNK_PIXELS_MAX = 40e6;
/** Chunks are prepared this many screen pixels beyond the view, for panning. */
const PREPARE_PX = 200;
/** Time per frame that may be spent redrawing out-of-date chunks. */
const FRAME_BUDGET_MS = 10;
/**
 * While the zoom keeps changing, cached chunks and sprites are scaled rather
 * than redrawn for every in-between zoom; detail is redrawn this long after
 * the last zoom step.
 */
const ZOOM_SETTLE_MS = 150;

interface Chunk {
  key: string;
  level: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  scale: number;
  version: number;
  canvas: HTMLCanvasElement;
  usedFrame: number;
}

/** A city's name plate, drawn once; w and h are its size in CSS pixels, without the padding. */
interface Label {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

/** Room around a label for its outline and shadow, in CSS pixels. */
const LABEL_PAD = 6;
/** Labels kept: about twice the cities of a long game. */
const MAX_LABELS = 250;

type LayerKind = 'terrain' | 'politics';

export class Renderer {
  camera = { x: 0, y: 0, zoom: 0.8 };
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private width = 0;
  private height = 0;
  private centers: [number, number][] = [];
  /** tile centres in art units (world / S) */
  private art: [number, number][] = [];
  private isWater: Uint8Array = new Uint8Array(0);
  private chunks: Record<LayerKind, Map<string, Chunk>> = { terrain: new Map(), politics: new Map() };
  private chunkPixels = 0;
  private politicsVersion = 0;
  /**
   * What the politics layer shows for each tile, as of the last invalidate():
   * the owner, and 0 unexplored / 1 fogged / 2 in sight. invalidate() compares
   * the game against this to redraw only the chunks around tiles that changed.
   */
  private shownOwner = new Int16Array(0);
  private shownSight = new Uint8Array(0);
  private shownHuman = -2;
  /** the minimap's terrain and cities, redrawn only when the politics change */
  private minimapBase: HTMLCanvasElement | null = null;
  private minimapStale = true;
  /** bumped when the 3D models arrive, so terrain chunks redraw with them */
  private terrainVersion = 0;
  private frameNo = 0;
  private vignette: HTMLCanvasElement | null = null;
  private minimapColors = new Map<string, string>();
  /** called when part of the map still needs redrawing in a later frame */
  onNeedsRedraw: (() => void) | null = null;
  /** the 3D model code, once it has loaded (null if WebGL is unavailable) */
  private models: Models | null = null;
  private bakeDeadline = 0;
  private zoomedAt = -Infinity;
  private settleTimer = 0;
  /** a sprite was drawn from a stand-in, or not at all, this frame */
  private spritesPending = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private game: Game,
  ) {
    this.ctx = canvas.getContext('2d')!;
    canvas.addEventListener('contextrestored', () => this.redrawAll());
    this.setGame(game);
    // three.js is big, so the models load after the game is up; until then
    // units are drawn as flat tokens
    import('./render/three/models')
      .then((m) => {
        this.models = m;
        m.onContextRestored(() => this.redrawAll());
        this.terrainVersion++;
        this.onNeedsRedraw?.();
        this.onModelsReady?.();
      })
      .catch((e) => console.warn('3D models unavailable, using flat tokens', e));
  }

  /** called once the 3D models have loaded, so portraits can be drawn */
  onModelsReady?: () => void;

  /**
   * Draw afresh everything that is kept between frames. The browser can take back
   * the graphics memory of the whole page (from a phone's background tab, or when
   * the graphics driver restarts), and every canvas then comes back blank.
   */
  private redrawAll() {
    forgetTextures();
    this.models?.forgetSprites();
    for (const kind of ['terrain', 'politics'] as LayerKind[]) this.chunks[kind].clear();
    this.chunkPixels = 0;
    this.labels.clear();
    this.vignette = null;
    this.minimapBase = null;
    this.onNeedsRedraw?.();
    this.onModelsReady?.();
  }

  /**
   * Game state may have changed: redraw borders, fog and exploration where
   * they differ from what is shown. Calling it when nothing changed is cheap.
   */
  invalidate() {
    const g = this.game;
    const tiles = g.map.tiles;
    const human = g.humanId;
    const explored = human >= 0 ? g.player(human).explored : undefined;
    const whole = human !== this.shownHuman || this.shownOwner.length !== tiles.length;
    if (whole) {
      this.shownHuman = human;
      this.shownOwner = new Int16Array(tiles.length);
      this.shownSight = new Uint8Array(tiles.length);
    }
    const changed: number[] = [];
    for (let i = 0; i < tiles.length; i++) {
      const owner = tiles[i].owner;
      const sight = explored && explored[i] !== 1 ? 0 : human >= 0 && !g.visible[i] ? 1 : 2;
      if (owner === this.shownOwner[i] && sight === this.shownSight[i] && !whole) continue;
      this.shownOwner[i] = owner;
      this.shownSight[i] = sight;
      changed.push(i);
    }
    if (whole) this.politicsVersion++;
    else if (changed.length) this.staleAround(changed);
    if (whole || changed.length) this.minimapStale = true;
  }

  /** Mark the cached politics chunks that draw any of these tiles, or their neighbours, as out of date. */
  private staleAround(changed: number[]) {
    const map = this.game.map;
    const cache = this.chunks.politics;
    if (!cache.size) return;
    // a tile's borders and fog edge depend on its neighbours, so they change too
    const dirty = new Set<number>();
    for (const t of changed) {
      dirty.add(t);
      for (const n of neighbors(map, t)) dirty.add(n);
    }
    // renderChunk draws the tiles whose centres lie within this margin of the chunk
    const m = HEX * 1.2 + 1;
    const levels = new Set([...cache.values()].map((c) => c.level));
    for (const level of levels) {
      const cw = level * W;
      const ch = level * ROW;
      for (const t of dirty) {
        const [x, y] = this.centers[t];
        for (let cy = Math.floor((y - m) / ch); cy <= Math.floor((y + m) / ch); cy++) {
          for (let cx = Math.floor((x - m) / cw); cx <= Math.floor((x + m) / cw); cx++) {
            const c = cache.get(`${level}:${cx}:${cy}`);
            if (c) c.version = -1;
          }
        }
      }
    }
  }

  setGame(game: Game) {
    this.game = game;
    const map = game.map;
    this.centers = map.tiles.map((_, i) => hexCenter(i % map.width, Math.floor(i / map.width), HEX));
    this.art = this.centers.map(([x, y]) => [x / S, y / S]);
    this.isWater = Uint8Array.from(map.tiles, (t) => (TERRAIN[t.t].water ? 1 : 0));
    for (const kind of ['terrain', 'politics'] as LayerKind[]) this.chunks[kind].clear();
    this.chunkPixels = 0;
    // keyed by player id, and another game's players have other colours
    this.minimapColors.clear();
    this.glides.clear();
    this.losses = [];
    this.blastEffects = [];
    this.shownHuman = -2;
    this.invalidate();
  }

  get worldWidth() {
    return W * (this.game.map.width + 0.5);
  }

  get worldHeight() {
    return ROW * (this.game.map.height - 1) + 2 * HEX;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.clampCamera();
  }

  get viewSize() {
    return { w: this.width, h: this.height };
  }

  screenToWorld(sx: number, sy: number): [number, number] {
    return [this.camera.x + sx / this.camera.zoom, this.camera.y + sy / this.camera.zoom];
  }

  worldToScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.camera.x) * this.camera.zoom, (wy - this.camera.y) * this.camera.zoom];
  }

  tileAtScreen(sx: number, sy: number): number {
    const [wx, wy] = this.screenToWorld(sx, sy);
    return pixelToTile(this.game.map, wx, wy, HEX);
  }

  private blastEffects: BlastEffect[] = [];

  /** Start the flash and shockwave of a nuclear blast (or a small burst for an interception). */
  showBlast(tile: number, radius: number, intercepted: boolean) {
    this.blastEffects.push({ tile, radius, intercepted, start: performance.now() });
    this.onNeedsRedraw?.();
  }

  /** Draw running blast effects in screen space; true while any is still running. */
  private drawBlasts(): boolean {
    if (!this.blastEffects.length) return false;
    const ctx = this.ctx;
    const now = performance.now();
    const z = this.camera.zoom;
    this.blastEffects = this.blastEffects.filter((b) => now - b.start < BLAST_MS);
    // the fireball only fades, without growing or flashing
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const b of this.blastEffects) {
      const t = (now - b.start) / BLAST_MS;
      const [x, y0] = this.tileScreenPos(b.tile);
      const fade = 1 - t;
      if (b.intercepted) {
        // shot down high above the target
        const y = y0 - HEX * z * 2.4;
        const r = HEX * z * (calm ? 0.9 : 0.3 + 0.9 * Math.sqrt(t));
        const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(255,255,230,${fade})`);
        gr.addColorStop(0.5, `rgba(255,190,90,${0.7 * fade})`);
        gr.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const R = HEX * z * (b.radius + 0.9) * 1.7;
      // the flash fills the screen, and several strikes can land at once: spare players who ask for less motion
      const flash = calm ? 0 : Math.max(0, 1 - t * 2.2);
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,252,235,${0.55 * flash})`;
        ctx.fillRect(0, 0, this.width, this.height);
      }
      // the fireball
      const fr = calm ? R : R * (0.25 + 0.75 * Math.sqrt(Math.min(1, t * 1.6)));
      const gr = ctx.createRadialGradient(x, y0, 0, x, y0, fr);
      gr.addColorStop(0, `rgba(255,255,240,${fade})`);
      gr.addColorStop(0.35, `rgba(255,210,110,${0.9 * fade})`);
      gr.addColorStop(0.75, `rgba(230,90,30,${0.6 * fade})`);
      gr.addColorStop(1, 'rgba(120,40,20,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y0, fr, 0, Math.PI * 2);
      ctx.fill();
      // the shockwave
      ctx.beginPath();
      ctx.arc(x, y0, R * (calm ? 1 : 0.4 + 1.4 * t), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,240,210,${0.8 * fade})`;
      ctx.lineWidth = 3 + 6 * fade;
      ctx.stroke();
    }
    return this.blastEffects.length > 0;
  }

  private losses: Loss[] = [];

  /** Show what a fight cost a unit, over its tile; the losses of one tile follow each other. */
  showLoss(tile: number, text: string, mine: boolean) {
    const before = this.losses.filter((l) => l.tile === tile).map((l) => l.start + LOSS_GAP_MS);
    this.losses.push({ tile, text, mine, start: Math.max(performance.now(), ...before) });
    this.onNeedsRedraw?.();
  }

  /** Draw the losses in screen space; true while any is still to be seen. */
  private drawLosses(): boolean {
    if (!this.losses.length) return false;
    const ctx = this.ctx;
    const now = performance.now();
    this.losses = this.losses.filter((l) => now - l.start < LOSS_MS);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const z = this.camera.zoom;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.font = `700 ${Math.round(Math.max(15, Math.min(24, 19 * Math.sqrt(z))))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,8,6,0.85)';
    for (const l of this.losses) {
      const t = (now - l.start) / LOSS_MS;
      if (t < 0) continue;
      const [x, y] = this.tileScreenPos(l.tile);
      const rise = calm ? 0 : 26 * t * (2 - t);
      ctx.globalAlpha = Math.min(1, (1 - t) * 3);
      ctx.fillStyle = l.mine ? '#ff9484' : '#ffe696';
      ctx.strokeText(l.text, x, y - HEX * z * 0.55 - rise);
      ctx.fillText(l.text, x, y - HEX * z * 0.55 - rise);
    }
    ctx.restore();
    return this.losses.length > 0;
  }

  private glides = new Map<number, Glide>();

  /** Slide a unit along `path`, from the tile it left to the one it stands on now. */
  glide(unit: number, path: number[]) {
    if (path.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.glides.set(unit, { path, start: performance.now(), ms: Math.min(GLIDE_MAX_MS, GLIDE_STEP_MS * (path.length - 1)) });
    this.onNeedsRedraw?.();
  }

  /** Where a gliding unit is now, in art units. */
  private glidePos(g: Glide, now: number): [number, number] {
    const t = Math.min(1, Math.max(0, (now - g.start) / g.ms));
    const at = t * (2 - t) * (g.path.length - 1);
    const i = Math.min(g.path.length - 2, Math.floor(at));
    const [ax, ay] = this.art[g.path[i]];
    const [bx, by] = this.art[g.path[i + 1]];
    return [ax + (bx - ax) * (at - i), ay + (by - ay) * (at - i)];
  }

  tileScreenPos(tile: number): [number, number] {
    const [x, y] = this.centers[tile];
    return this.worldToScreen(x, y);
  }

  centerOn(tile: number) {
    const [x, y] = this.centers[tile];
    this.camera.x = x - this.width / 2 / this.camera.zoom;
    this.camera.y = y - this.height / 2 / this.camera.zoom;
    this.clampCamera();
  }

  isOnScreen(tile: number, margin = 60): boolean {
    const [sx, sy] = this.tileScreenPos(tile);
    return sx > margin && sy > margin && sx < this.width - margin && sy < this.height - margin;
  }

  pan(dx: number, dy: number) {
    this.camera.x -= dx / this.camera.zoom;
    this.camera.y -= dy / this.camera.zoom;
    this.clampCamera();
  }

  zoomAt(factor: number, sx: number, sy: number) {
    const [wx, wy] = this.screenToWorld(sx, sy);
    const minZoom = Math.max(0.25 / S, Math.min(this.width / this.worldWidth, this.height / this.worldHeight) * 0.9);
    this.camera.zoom = Math.max(minZoom, Math.min(MAX_ZOOM, this.camera.zoom * factor));
    this.zoomedAt = performance.now();
    this.camera.x = wx - sx / this.camera.zoom;
    this.camera.y = wy - sy / this.camera.zoom;
    this.clampCamera();
  }

  private clampCamera() {
    const vw = this.width / this.camera.zoom;
    const vh = this.height / this.camera.zoom;
    const margin = 160 / this.camera.zoom;
    const clampAxis = (pos: number, view: number, world: number) =>
      view >= world ? (world - view) / 2 : Math.min(Math.max(pos, -margin), world - view + margin);
    this.camera.x = clampAxis(this.camera.x, vw, this.worldWidth);
    this.camera.y = clampAxis(this.camera.y, vh, this.worldHeight);
  }

  private hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r = HEX + 0.6) {
    ctx.moveTo(cx + CORNERS[0][0] * r, cy + CORNERS[0][1] * r);
    for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * r, cy + CORNERS[k][1] * r);
    ctx.closePath();
  }

  /** Tiles whose centres lie in a world rectangle. */
  private tilesInRect(x0: number, y0: number, x1: number, y1: number): number[] {
    const map = this.game.map;
    const r0 = Math.max(0, Math.ceil((y0 - HEX) / ROW));
    const r1 = Math.min(map.height - 1, Math.floor((y1 - HEX) / ROW));
    const c0 = Math.max(0, Math.floor(x0 / W) - 1);
    const c1 = Math.min(map.width - 1, Math.ceil(x1 / W) + 1);
    const out: number[] = [];
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const t = r * map.width + c;
        const x = this.centers[t][0];
        if (x >= x0 && x <= x1) out.push(t);
      }
    }
    return out;
  }

  /** Visible tile indices with a margin of one hex. */
  private visibleTiles(): number[] {
    const [x0, y0] = this.screenToWorld(0, 0);
    const [x1, y1] = this.screenToWorld(this.width, this.height);
    return this.tilesInRect(x0 - HEX * 1.5, y0 - HEX * 1.5, x1 + HEX * 1.5, y1 + HEX * 1.5);
  }

  // ================================================================ frame

  draw(ov: Overlay) {
    const ctx = this.ctx;
    const g = this.game;
    const z = this.camera.zoom;
    this.frameNo++;
    this.spritesPending = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0a0d12';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // cached layers, at a zoom bucket a little sharper than the screen needs
    const scale = 2 ** (Math.ceil(Math.log2(z * this.dpr) * 3 - 1e-6) / 3);
    // so many tiles to a chunk that none is over 0.6 megapixels
    const level = scale * S >= 4.5 ? 2 : scale * S >= 1.5 ? 4 : scale * S >= 0.6 ? 8 : 16;
    const zooming = performance.now() - this.zoomedAt < ZOOM_SETTLE_MS;
    // while zooming, only chunks with nothing to stand in for them are drawn
    const deadline = zooming ? 0 : performance.now() + FRAME_BUDGET_MS;
    let pending = this.drawLayer('terrain', level, scale, deadline);
    pending = this.drawLayer('politics', level, scale, deadline) || pending;
    pending = pending || this.prepareAround(level, scale, deadline);
    this.makeRoom(0, this.frameNo);
    this.drawVignette();

    const tiles = this.visibleTiles();
    const human = g.humanId;
    ctx.setTransform(this.dpr * z, 0, 0, this.dpr * z, -this.camera.x * this.dpr * z, -this.camera.y * this.dpr * z);

    if (ov.cityTiles) this.drawCityTiles(ov.cityTiles, false);


    // movement overlays
    if (ov.reachable) {
      ctx.beginPath();
      for (const [t, left] of ov.reachable) if (left >= 0) this.hexPath(ctx, this.centers[t][0], this.centers[t][1], HEX - 3);
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fill();
    }
    // nuclear fallout: a sickly tint and the trefoil
    const fallout = tiles.filter((t) => g.map.tiles[t].fallout && g.isExplored(t));
    if (fallout.length) {
      ctx.beginPath();
      for (const t of fallout) this.hexPath(ctx, this.centers[t][0], this.centers[t][1], HEX - 1);
      ctx.fillStyle = 'rgba(176,206,52,0.26)';
      ctx.fill();
      if (z * this.dpr > 0.45) for (const t of fallout) drawTrefoil(ctx, this.centers[t][0], this.centers[t][1] - HEX * 0.45, HEX * 0.17, 'rgba(40,36,8,0.55)', 'rgba(232,214,74,0.75)');
    }
    // natural disasters: floodwater (wavy blue) and volcanic ash (speckled grey)
    const flooded = tiles.filter((t) => g.map.tiles[t].hazard?.kind === 'flood' && g.isExplored(t));
    const ashen = tiles.filter((t) => g.map.tiles[t].hazard?.kind === 'ash' && g.isExplored(t));
    for (const [list, fill] of [
      [flooded, 'rgba(58,128,210,0.34)'],
      [ashen, 'rgba(48,42,40,0.6)'],
    ] as const) {
      if (!list.length) continue;
      ctx.beginPath();
      for (const t of list) this.hexPath(ctx, this.centers[t][0], this.centers[t][1], HEX - 1);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (z * this.dpr > 0.45 && (flooded.length || ashen.length)) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(200,228,255,0.7)';
      ctx.lineWidth = HEX * 0.07;
      ctx.beginPath();
      for (const t of flooded) {
        const [x, y] = this.centers[t];
        for (const dy of [-0.22, 0.12]) {
          const w = HEX * 0.5;
          ctx.moveTo(x - w, y + dy * HEX);
          ctx.bezierCurveTo(x - w / 2, y + (dy - 0.14) * HEX, x, y + (dy + 0.14) * HEX, x + w / 2, y + dy * HEX);
          ctx.quadraticCurveTo(x + (w * 3) / 4, y + (dy - 0.08) * HEX, x + w, y + dy * HEX);
        }
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(190,182,170,0.6)';
      for (const t of ashen) {
        const [x, y] = this.centers[t];
        for (let k = 0; k < 7; k++) {
          ctx.beginPath();
          ctx.arc(x + (hash2(t, k, 11) - 0.5) * HEX * 1.1, y + (hash2(t, k, 12) - 0.5) * HEX * 0.9, HEX * 0.05, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    if (ov.strike && ov.strike.tiles.length) {
      ctx.beginPath();
      for (const t of ov.strike.tiles) this.hexPath(ctx, this.centers[t][0], this.centers[t][1], HEX - 2);
      ctx.fillStyle = ov.strike.ok ? 'rgba(255,70,40,0.32)' : 'rgba(160,160,160,0.25)';
      ctx.fill();
      ctx.strokeStyle = ov.strike.ok ? '#ff6a3a' : '#9a9a9a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    if (ov.attackable.size) {
      ctx.beginPath();
      for (const t of ov.attackable) this.hexPath(ctx, this.centers[t][0], this.centers[t][1], HEX - 3);
      ctx.strokeStyle = '#ff5a4a';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (ov.hoverTile >= 0) {
      ctx.beginPath();
      this.hexPath(ctx, this.centers[ov.hoverTile][0], this.centers[ov.hoverTile][1], HEX - 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (ov.selectedTile >= 0) {
      ctx.beginPath();
      this.hexPath(ctx, this.centers[ov.selectedTile][0], this.centers[ov.selectedTile][1], HEX - 2);
      ctx.strokeStyle = '#ffd86b';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (ov.marker !== undefined && ov.marker >= 0) {
      const [mx, my] = this.centers[ov.marker];
      ctx.beginPath();
      this.hexPath(ctx, mx, my, HEX - 5);
      ctx.setLineDash([8, 5]);
      ctx.strokeStyle = '#8fe3ff';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.setLineDash([]);
      // an arrow pointing down at the tile
      const top = my - HEX * 1.25;
      ctx.beginPath();
      ctx.moveTo(mx, top + 16);
      ctx.lineTo(mx - 9, top + 4);
      ctx.lineTo(mx - 3.5, top + 4);
      ctx.lineTo(mx - 3.5, top - 8);
      ctx.lineTo(mx + 3.5, top - 8);
      ctx.lineTo(mx + 3.5, top + 4);
      ctx.lineTo(mx + 9, top + 4);
      ctx.closePath();
      ctx.fillStyle = '#8fe3ff';
      ctx.strokeStyle = 'rgba(10,20,30,0.85)';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }

    // path preview
    if (ov.path && ov.path.length && ov.selectedUnit) {
      ctx.beginPath();
      const [sx, sy] = this.centers[ov.selectedUnit.tile];
      ctx.moveTo(sx, sy);
      for (const step of ov.path) ctx.lineTo(this.centers[step.tile][0], this.centers[step.tile][1]);
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = 'rgba(255,230,150,0.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
      for (let k = 0; k < ov.path.length; k++) {
        const s = ov.path[k];
        const next = ov.path[k + 1];
        if (next && next.turn === s.turn) continue;
        const [x, y] = this.centers[s.tile];
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(20,20,20,0.85)';
        ctx.fill();
        ctx.strokeStyle = '#ffe696';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ffe696';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(s.turn + 1), x, y + 0.5);
      }
    }

    // cities, units and yield pips are drawn in art units
    ctx.save();
    ctx.scale(S, S);
    this.bakeDeadline = zooming ? 0 : performance.now() + BAKE_BUDGET_MS;
    const cities = tiles.map((t) => g.cityAt(t)).filter((c): c is City => !!c && g.isExplored(c.tile));
    for (const city of cities) this.drawCity(city);

    // units (visible tiles only), those on the move over the rest
    const now = performance.now();
    for (const [id, gl] of this.glides) if (now - gl.start >= gl.ms || g.unit(id)?.tile !== gl.path[gl.path.length - 1]) this.glides.delete(id);
    for (const t of tiles) {
      if (human >= 0 && !g.visible[t]) continue;
      let units = g.unitsAt(t);
      if (this.glides.size) units = units.filter((u) => !this.glides.has(u.id));
      if (units.length) this.drawUnits(t, units, ov.selectedUnit);
    }
    for (const [id, gl] of this.glides) {
      const u = g.unit(id)!;
      this.drawUnits(u.tile, [u], ov.selectedUnit, this.glidePos(gl, now));
    }

    if (ov.cityTiles) this.drawCityTiles(ov.cityTiles, true);
    ctx.restore();

    // screen-space city labels
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const city of cities) {
      const [x, y] = this.tileScreenPos(city.tile);
      this.drawCityLabel(city.name, city.pop, g.player(city.owner).color, x, y + HEX * 0.66 * z + 4, city.isCapital, city.owner === human, city.religion);
    }

    const losses = this.drawLosses();
    const animating = this.drawBlasts() || losses || this.glides.size > 0;
    const unfinished = pending || this.spritesPending;
    if (animating || (unfinished && !zooming)) this.onNeedsRedraw?.();
    else if (unfinished) this.redrawWhenSettled();
  }

  /** Ask for a frame once the zoom has stopped changing, to draw the detail skipped while zooming. */
  private redrawWhenSettled() {
    if (this.settleTimer) return;
    const wait = this.zoomedAt + ZOOM_SETTLE_MS - performance.now();
    this.settleTimer = window.setTimeout(() => {
      this.settleTimer = 0;
      this.onNeedsRedraw?.();
    }, Math.max(0, wait) + 1);
  }

  // ======================================================== chunk caching

  private layerVersion(kind: LayerKind): number {
    return kind === 'politics' ? this.politicsVersion : this.terrainVersion;
  }

  /** The chunks that touch the view, or come within `margin` screen pixels of it. */
  private chunkRange(level: number, margin: number) {
    const cw = level * W;
    const ch = level * ROW;
    const [x0, y0] = this.screenToWorld(-margin, -margin);
    const [x1, y1] = this.screenToWorld(this.width + margin, this.height + margin);
    return {
      cx0: Math.max(0, Math.floor(x0 / cw)),
      cy0: Math.max(0, Math.floor(y0 / ch)),
      cx1: Math.min(Math.ceil(this.worldWidth / cw) - 1, Math.floor(x1 / cw)),
      cy1: Math.min(Math.ceil(this.worldHeight / ch) - 1, Math.floor(y1 / ch)),
    };
  }

  /** Blit one cached layer, rendering missing or stale chunks. Returns true if work remains. */
  private drawLayer(kind: LayerKind, level: number, scale: number, deadline: number): boolean {
    const cache = this.chunks[kind];
    const version = this.layerVersion(kind);
    const cw = level * W;
    const ch = level * ROW;
    const [vx0, vy0] = this.screenToWorld(0, 0);
    const [vx1, vy1] = this.screenToWorld(this.width, this.height);
    const { cx0, cy0, cx1, cy1 } = this.chunkRange(level, 0);

    const ready: Chunk[] = [];
    const todo: { cx: number; cy: number; key: string; old?: Chunk }[] = [];
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = `${level}:${cx}:${cy}`;
        const c = cache.get(key);
        // this frame shows it, even if it is out of date: making room must not drop it
        if (c) c.usedFrame = this.frameNo;
        if (c && c.scale === scale && c.version === version) ready.push(c);
        else todo.push({ cx, cy, key, old: c });
      }
    }
    // nearest the centre of the screen first
    const mx = (vx0 + vx1) / 2;
    const my = (vy0 + vy1) / 2;
    todo.sort((a, b) => Math.hypot((a.cx + 0.5) * cw - mx, (a.cy + 0.5) * ch - my) - Math.hypot((b.cx + 0.5) * cw - mx, (b.cy + 0.5) * ch - my));

    // chunks from another zoom level can stand in for ones not rendered yet
    // (one level only, the one shown most recently, as levels overlap each other)
    let backdrop = todo.length ? [...cache.values()].filter((c) => c.level !== level && c.x1 > vx0 && c.x0 < vx1 && c.y1 > vy0 && c.y0 < vy1) : [];
    if (backdrop.length) {
      const recent = backdrop.reduce((a, b) => (b.usedFrame > a.usedFrame ? b : a)).level;
      backdrop = backdrop.filter((c) => c.level === recent);
      for (const c of backdrop) c.usedFrame = this.frameNo;
    }
    let pending = false;
    const missing: { cx: number; cy: number }[] = [];
    for (const t of todo) {
      const mustRender = !t.old && backdrop.length === 0;
      if (mustRender || performance.now() < deadline) {
        ready.push(this.renderChunk(kind, t.key, level, t.cx, t.cy, scale, version, t.old));
      } else {
        pending = true;
        if (t.old) ready.push(t.old);
        else missing.push(t);
      }
    }
    if (missing.length && backdrop.length) {
      // Only where nothing at this level is drawn yet: the politics layer is
      // translucent, so a backdrop under a finished chunk would tint twice.
      const k = this.camera.zoom * this.dpr;
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      for (const { cx, cy } of missing) {
        const x0 = Math.round((cx * cw - this.camera.x) * k);
        const y0 = Math.round((cy * ch - this.camera.y) * k);
        ctx.rect(x0, y0, Math.round(((cx + 1) * cw - this.camera.x) * k) - x0, Math.round(((cy + 1) * ch - this.camera.y) * k) - y0);
      }
      ctx.clip();
      for (const c of backdrop) this.blitChunk(c);
      ctx.restore();
    }
    for (const c of ready) {
      this.blitChunk(c);
      cache.delete(c.key);
      cache.set(c.key, c);
    }
    return pending;
  }

  /**
   * With time to spare once the view is drawn, prepare the chunks just outside it, so that
   * panning doesn't have to render them on the spot. Returns true if work remains.
   */
  private prepareAround(level: number, scale: number, deadline: number): boolean {
    const { cx0, cy0, cx1, cy1 } = this.chunkRange(level, PREPARE_PX);
    const todo: { kind: LayerKind; key: string; cx: number; cy: number; old?: Chunk }[] = [];
    for (const kind of ['terrain', 'politics'] as LayerKind[]) {
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const key = `${level}:${cx}:${cy}`;
          const c = this.chunks[kind].get(key);
          if (c) c.usedFrame = this.frameNo;
          if (!c || c.scale !== scale || c.version !== this.layerVersion(kind)) todo.push({ kind, key, cx, cy, old: c });
        }
      }
    }
    for (const t of todo) {
      if (performance.now() >= deadline) return true;
      // on a screen so big that this doesn't fit, panning renders on the spot instead
      if (!t.old && !this.makeRoom(level * W * scale * level * ROW * scale, this.frameNo)) return false;
      this.renderChunk(t.kind, t.key, level, t.cx, t.cy, scale, this.layerVersion(t.kind), t.old);
    }
    return false;
  }

  private blitChunk(c: Chunk) {
    const k = this.camera.zoom * this.dpr;
    const dx0 = Math.round((c.x0 - this.camera.x) * k);
    const dy0 = Math.round((c.y0 - this.camera.y) * k);
    const dx1 = Math.round((c.x1 - this.camera.x) * k);
    const dy1 = Math.round((c.y1 - this.camera.y) * k);
    const sw = (c.x1 - c.x0) * c.scale;
    const sh = (c.y1 - c.y0) * c.scale;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.drawImage(c.canvas, 0, 0, sw, sh, dx0, dy0, dx1 - dx0, dy1 - dy0);
    c.usedFrame = this.frameNo;
  }

  private renderChunk(kind: LayerKind, key: string, level: number, cx: number, cy: number, scale: number, version: number, old?: Chunk): Chunk {
    const x0 = cx * level * W;
    const y0 = cy * level * ROW;
    const x1 = x0 + level * W;
    const y1 = y0 + level * ROW;
    const pw = Math.ceil((x1 - x0) * scale);
    const ph = Math.ceil((y1 - y0) * scale);
    if (old) {
      this.chunkPixels -= old.canvas.width * old.canvas.height;
      this.chunks[kind].delete(key);
    }
    // what the last frame showed is likely part of this one too, only not reached yet
    this.makeRoom(pw * ph, this.frameNo - 1);
    const canvas = old?.canvas ?? document.createElement('canvas');
    canvas.width = pw;
    canvas.height = ph;
    this.chunkPixels += pw * ph;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(scale, 0, 0, scale, -x0 * scale, -y0 * scale);
    // screen pixels per art unit, which the level-of-detail thresholds use
    const zoomEq = (scale / this.dpr) * S;
    if (kind === 'terrain') {
      const m = HEX * 1.5;
      this.drawTerrain(ctx, this.tilesInRect(x0 - m, y0 - m, x1 + m, y1 + m), zoomEq);
    } else {
      const m = HEX * 1.2;
      this.drawPolitics(ctx, this.tilesInRect(x0 - m, y0 - m, x1 + m, y1 + m), zoomEq);
    }
    const c: Chunk = { key, level, x0, y0, x1, y1, scale, version, canvas, usedFrame: this.frameNo };
    this.chunks[kind].set(key, c);
    return c;
  }

  /**
   * Drop chunks, the ones not shown for longest first, until `pixels` more fit the budget.
   * Those used since frame `since` stay, and false means there is no room without them.
   */
  private makeRoom(pixels: number, since: number): boolean {
    const budget = Math.min(CHUNK_PIXELS_MAX, Math.max(CHUNK_PIXELS_MIN, CHUNK_SCREENS * this.canvas.width * this.canvas.height));
    for (const kind of ['politics', 'terrain'] as LayerKind[]) {
      const cache = this.chunks[kind];
      for (const [key, c] of cache) {
        if (this.chunkPixels + pixels <= budget) return true;
        if (c.usedFrame >= since) continue;
        this.chunkPixels -= c.canvas.width * c.canvas.height;
        c.canvas.width = c.canvas.height = 0;
        cache.delete(key);
      }
    }
    return this.chunkPixels + pixels <= budget;
  }

  /** Darken the edges of the screen. The gradient is slow to fill, so it is painted once per canvas size and copied each frame. */
  private drawVignette() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (!w || !h) return;
    let v = this.vignette;
    if (!v || v.width !== w || v.height !== h) {
      v = this.vignette = document.createElement('canvas');
      v.width = w;
      v.height = h;
      const vc = v.getContext('2d')!;
      const g = vc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.56);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.32)');
      vc.fillStyle = g;
      vc.fillRect(0, 0, w, h);
    }
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.drawImage(v, 0, 0);
  }

  // ======================================================== terrain layer

  private corner(t: number, k: number, r = HEX + 0.6): [number, number] {
    const [x, y] = this.centers[t];
    const c = CORNERS[k % 6];
    return [x + c[0] * r, y + c[1] * r];
  }

  /** Coastline edge from corner d to d+1 of land tile t, as a wobbly curve. */
  private coastEdge(ctx: CanvasRenderingContext2D, t: number, d: number, move: boolean) {
    const [ax, ay] = this.corner(t, d);
    const [bx, by] = this.corner(t, d + 1);
    const [cx, cy] = this.centers[t];
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const nl = Math.hypot(mx - cx, my - cy);
    const nx = (mx - cx) / nl;
    const ny = (my - cy) / nl;
    const seed = this.game.s.seed;
    const o1 = (hash2(t * 6 + d, 1, seed) - 0.5) * HEX * 0.62;
    const o2 = (hash2(t * 6 + d, 2, seed) - 0.5) * HEX * 0.62;
    if (move) ctx.moveTo(ax, ay);
    ctx.bezierCurveTo(ax + (bx - ax) / 3 + nx * o1, ay + (by - ay) / 3 + ny * o1, ax + ((bx - ax) * 2) / 3 + nx * o2, ay + ((by - ay) * 2) / 3 + ny * o2, bx, by);
  }

  /** Hex outline of a land tile, with coastline edges replaced by curves. */
  private landPath(ctx: CanvasRenderingContext2D, t: number) {
    const map = this.game.map;
    const [x0, y0] = this.corner(t, 0);
    ctx.moveTo(x0, y0);
    for (let d = 0; d < 6; d++) {
      const n = neighbor(map, t, d);
      if (n >= 0 && this.isWater[n]) this.coastEdge(ctx, t, d, false);
      else {
        const [x, y] = this.corner(t, d + 1);
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
  }

  private drawTerrain(ctx: CanvasRenderingContext2D, tiles: number[], zoomEq: number) {
    const map = this.game.map;
    const pat = terrainPatterns(ctx, TEXTURE_WORLD);
    const water = tiles.filter((t) => this.isWater[t]);
    const land = tiles.filter((t) => !this.isWater[t]);

    // 1. water, plus water under coastal land so coastline dents show the sea
    const waterGroups = new Map<TerrainId, number[]>();
    const push = (id: TerrainId, t: number) => {
      let a = waterGroups.get(id);
      if (!a) waterGroups.set(id, (a = []));
      a.push(t);
    };
    for (const t of water) push(map.tiles[t].t, t);
    for (const t of land) {
      for (let d = 0; d < 6; d++) {
        const n = neighbor(map, t, d);
        if (n >= 0 && this.isWater[n]) {
          push(map.tiles[n].t, t);
          break;
        }
      }
    }
    for (const [id, list] of waterGroups) {
      ctx.beginPath();
      for (const t of list) this.hexPath(ctx, this.centers[t][0], this.centers[t][1]);
      ctx.fillStyle = pat[id];
      ctx.fill();
    }
    this.drawMacroShade(ctx, water, false, 0.07);
    // shallow coastal water bleeds softly into the deep ocean
    this.drawSoftEdges(ctx, water, pat, (a, b) => a === 'ocean' && (b === 'coast' || b === 'lake'));

    // 2. surf along the shore (the land drawn next covers the inland half)
    const coastEdges: [number, number][] = [];
    for (const t of land) {
      for (let d = 0; d < 6; d++) {
        const n = neighbor(map, t, d);
        if (n >= 0 && this.isWater[n]) coastEdges.push([t, d]);
      }
    }
    const strokeCoast = (filter?: (t: number) => boolean) => {
      ctx.beginPath();
      for (const [t, d] of coastEdges) if (!filter || filter(t)) this.coastEdge(ctx, t, d, true);
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    strokeCoast();
    ctx.strokeStyle = 'rgba(190,225,240,0.13)';
    ctx.lineWidth = 11 * S;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(225,242,250,0.32)';
    ctx.lineWidth = 3.2 * S;
    ctx.stroke();

    // 3. land
    const landGroups = new Map<TerrainId, number[]>();
    for (const t of land) {
      const id = map.tiles[t].t;
      let a = landGroups.get(id);
      if (!a) landGroups.set(id, (a = []));
      a.push(t);
    }
    for (const [id, list] of landGroups) {
      ctx.beginPath();
      for (const t of list) this.landPath(ctx, t);
      ctx.fillStyle = pat[id];
      ctx.fill();
    }
    this.drawSoftEdges(ctx, land, pat, (a, b) => (BLEND_RANK[b] ?? 0) > (BLEND_RANK[a] ?? 0));
    // over the edges too, so that they are as light as the tile they lie on
    this.drawMacroShade(ctx, land, true, 0.1);

    // 4. beaches and rocky shores, kept on the land side of the coastline
    if (coastEdges.length) {
      ctx.save();
      ctx.beginPath();
      for (const t of land) this.landPath(ctx, t);
      ctx.clip();
      const rocky = (t: number) => map.tiles[t].t === 'hills' || map.tiles[t].t === 'mountains';
      strokeCoast((t) => !rocky(t) && map.tiles[t].t !== 'marsh');
      ctx.strokeStyle = 'rgba(226,208,150,0.9)';
      ctx.lineWidth = 6 * S;
      ctx.stroke();
      strokeCoast(rocky);
      ctx.strokeStyle = 'rgba(92,84,72,0.9)';
      ctx.lineWidth = 6 * S;
      ctx.stroke();
      ctx.restore();
      strokeCoast();
      ctx.strokeStyle = 'rgba(28,34,30,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 5. a faint hex grid so the board stays readable
    if (zoomEq >= 0.7) {
      ctx.beginPath();
      for (const t of tiles) {
        for (let d = 0; d < 3; d++) {
          const n = neighbor(map, t, d);
          if (n < 0 || this.isWater[n] !== this.isWater[t]) continue;
          const [ax, ay] = this.corner(t, d, HEX);
          const [bx, by] = this.corner(t, d + 1, HEX);
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
        }
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.09)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // 6–8 are drawn in art units
    ctx.save();
    ctx.scale(S, S);

    // 6. relief, vegetation and other details
    if (zoomEq > 0.42) this.drawDecorations(ctx, tiles, zoomEq);

    // 7. rivers
    this.drawRivers(ctx, new Set(tiles));

    // 8. resources: 3D models up close, badges further out
    if (zoomEq > 0.55) {
      const ppu = ctx.getTransform().a * RESOURCE_SCALE;
      for (const t of tiles) {
        const res = map.tiles[t].res;
        if (!res) continue;
        const [x, y] = this.art[t];
        if (zoomEq >= RESOURCE_MODEL_ZOOM && this.drawResourceModel(ctx, res, x + 2, y + 6, ppu)) continue;
        drawResourceBadge(ctx, res, x + ART * 0.4, y + ART * 0.38);
      }
    }
    ctx.restore();
  }

  private drawResourceModel(ctx: CanvasRenderingContext2D, res: ResourceId, x: number, y: number, ppu: number): boolean {
    if (!this.models) return false;
    let sprite;
    try {
      sprite = this.models.resourceSprite(res, ppu);
    } catch (e) {
      console.warn('3D models failed, using flat icons', e);
      this.models = null;
      return false;
    }
    if (!sprite) return false;
    const k = RESOURCE_SCALE / sprite.ppu;
    ctx.drawImage(sprite.canvas, x - sprite.ox * k, y - sprite.oy * k, sprite.canvas.width * k, sprite.canvas.height * k);
    return true;
  }

  /** Low-frequency light and shadow so large areas don't look uniform. */
  private drawMacroShade(ctx: CanvasRenderingContext2D, tiles: number[], land: boolean, strength: number) {
    const seed = this.game.s.seed;
    const dark: number[] = [];
    const light: number[] = [];
    for (const t of tiles) {
      const [x, y] = this.centers[t];
      const n = fbm(x / (W * 3.2), y / (W * 3.2), seed + 5) - 0.5;
      if (n < -0.06) dark.push(t);
      else if (n > 0.06) light.push(t);
    }
    for (const [list, color] of [
      [dark, `rgba(0,0,0,${strength})`],
      [light, `rgba(255,250,225,${strength * 0.6})`],
    ] as [number[], string][]) {
      if (!list.length) continue;
      ctx.beginPath();
      for (const t of list) {
        if (land) this.landPath(ctx, t);
        else this.hexPath(ctx, this.centers[t][0], this.centers[t][1]);
      }
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  /** Let a terrain's texture thin out over the tiles beside it, where `bleeds(mine, theirs)`. */
  private drawSoftEdges(
    ctx: CanvasRenderingContext2D,
    tiles: number[],
    pat: Record<TerrainId, CanvasPattern>,
    bleeds: (mine: TerrainId, theirs: TerrainId) => boolean,
  ) {
    const map = this.game.map;
    // the edges where each terrain runs out, and the tiles it runs out over
    const edges = new Map<TerrainId, { path: Path2D; over: Set<number> }>();
    for (const t of tiles) {
      const mine = map.tiles[t].t;
      for (let d = 0; d < 6; d++) {
        const n = neighbor(map, t, d);
        if (n < 0 || this.isWater[n] !== this.isWater[t]) continue;
        const theirs = map.tiles[n].t;
        if (theirs === mine || !bleeds(mine, theirs)) continue;
        let e = edges.get(theirs);
        if (!e) edges.set(theirs, (e = { path: new Path2D(), over: new Set() }));
        e.path.moveTo(...this.corner(t, d));
        e.path.lineTo(...this.corner(t, d + 1));
        e.over.add(t);
      }
    }
    // in the same order in every chunk, or they would not match where three terrains meet
    const order = [...edges.keys()].sort((a, b) => (BLEND_RANK[a] ?? 0) - (BLEND_RANK[b] ?? 0) || (a < b ? -1 : 1));
    for (const id of order) {
      const { path, over } = edges.get(id)!;
      ctx.save();
      ctx.beginPath();
      for (const t of over) {
        if (this.isWater[t]) this.hexPath(ctx, this.centers[t][0], this.centers[t][1]);
        else this.landPath(ctx, t);
      }
      ctx.clip();
      ctx.strokeStyle = pat[id];
      // round ends carry the edge past its corners, where it would otherwise stop short
      ctx.lineCap = 'round';
      for (const [reach, alpha] of EDGE_STROKES) {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = reach * 2;
        ctx.stroke(path);
      }
      ctx.restore();
    }
  }

  private drawRivers(ctx: CanvasRenderingContext2D, inChunk: Set<number>) {
    const map = this.game.map;
    const seed = this.game.s.seed;
    for (const r of map.rivers) {
      if (!r.path.some((t) => inChunk.has(t))) continue;
      // the sea tile it runs on into: the one most nearly straight ahead
      const last = r.path[r.path.length - 1];
      const prev = r.path[r.path.length - 2];
      let best = -1;
      let bestDot = -Infinity;
      for (let d = 0; d < 6; d++) {
        const n = neighbor(map, last, d);
        if (n < 0 || !this.isWater[n]) continue;
        const dot = (this.art[n][0] - this.art[last][0]) * (this.art[last][0] - this.art[prev][0]) + (this.art[n][1] - this.art[last][1]) * (this.art[last][1] - this.art[prev][1]);
        if (dot > bestDot) {
          bestDot = dot;
          best = n;
        }
      }
      const { line, width, mouth } = riverShape(
        r.path.map((t) => this.art[t]),
        best >= 0 ? this.art[best] : null,
        (i) => hash2(r.path[Math.min(i, r.path.length - 1)], 40 + i, seed) - 0.5,
        ART,
      );
      const end = line.length - 1;
      // the banks and the glint give out before the sea, where the water fans out and fades into it
      const ashore = (k: number) => (best >= 0 ? Math.min(1, (end - k) / 8) : 1);
      ctx.beginPath();
      band(ctx, line, (k) => width[k] + 2.4 * ashore(k) * Math.min(1, 0.3 + k / 10));
      ctx.fillStyle = 'rgba(34,62,70,0.75)';
      ctx.fill();
      ctx.beginPath();
      band(ctx, line, (k) => width[k]);
      ctx.fillStyle = RIVER;
      ctx.fill();
      if (mouth.length) {
        const fade = ctx.createLinearGradient(...mouth[0], ...mouth[mouth.length - 1]);
        fade.addColorStop(0, RIVER);
        fade.addColorStop(1, `${RIVER}00`);
        ctx.beginPath();
        band(ctx, mouth, (k) => width[end] * (1 + k * 0.55), false);
        ctx.fillStyle = fade;
        ctx.fill();
      }
      ctx.beginPath();
      band(ctx, line, (k) => width[k] * 0.35 * ashore(k));
      ctx.fillStyle = 'rgba(160,205,240,0.55)';
      ctx.fill();
    }
  }

  private drawDecorations(ctx: CanvasRenderingContext2D, tiles: number[], zoomEq: number) {
    const map = this.game.map;
    const seed = this.game.s.seed;
    const by: Partial<Record<TerrainId, number[]>> = {};
    for (const t of tiles) (by[map.tiles[t].t] ??= []).push(t);
    const rnd = (t: number, k: number) => hash2(t, k, seed);

    // water: wavelets
    const water = [...(by.ocean ?? []), ...(by.coast ?? [])];
    if (water.length && zoomEq > 0.65) {
      ctx.beginPath();
      for (const t of water) {
        const [x, y] = this.art[t];
        for (let k = 0; k < 2; k++) {
          if (rnd(t, 77 + k) > 0.55) continue;
          const ox = (rnd(t, 78 + k) - 0.5) * 30;
          const oy = (rnd(t, 80 + k) - 0.5) * 26;
          ctx.moveTo(x + ox - 6, y + oy);
          ctx.quadraticCurveTo(x + ox - 3, y + oy - 3, x + ox, y + oy);
          ctx.quadraticCurveTo(x + ox + 3, y + oy + 3, x + ox + 6, y + oy);
        }
      }
      ctx.strokeStyle = 'rgba(220,238,255,0.14)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // grassland: tufts and the odd wildflower
    if (by.grassland && zoomEq > 0.6) {
      ctx.beginPath();
      const flowers: [number, number][] = [];
      for (const t of by.grassland) {
        const [x, y] = this.art[t];
        for (let k = 0; k < 6; k++) {
          const ox = (rnd(t, 100 + k) - 0.5) * 40;
          const oy = (rnd(t, 110 + k) - 0.5) * 36;
          ctx.moveTo(x + ox - 2.2, y + oy - 3);
          ctx.lineTo(x + ox, y + oy);
          ctx.lineTo(x + ox + 0.4, y + oy - 4);
          ctx.moveTo(x + ox, y + oy);
          ctx.lineTo(x + ox + 2.4, y + oy - 2.8);
          if (rnd(t, 120 + k) < 0.12) flowers.push([x + ox + 3, y + oy - 4]);
        }
      }
      ctx.strokeStyle = 'rgba(52,88,34,0.6)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.beginPath();
      for (const [fx, fy] of flowers) {
        ctx.moveTo(fx + 1, fy);
        ctx.arc(fx, fy, 1, 0, Math.PI * 2);
      }
      ctx.fillStyle = 'rgba(250,240,190,0.85)';
      ctx.fill();
    }

    // plains: strip fields with furrows
    if (by.plains) {
      const fills: Path2D = new Path2D();
      const furrows = new Path2D();
      for (const t of by.plains) {
        const [x, y] = this.art[t];
        const patches = 1 + (rnd(t, 130) < 0.55 ? 1 : 0);
        for (let p = 0; p < patches; p++) {
          const px = x + (rnd(t, 131 + p) - 0.5) * 22;
          const py = y + (rnd(t, 133 + p) - 0.5) * 20;
          const a = rnd(t, 135 + p) * Math.PI;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const hw = 8 + rnd(t, 137 + p) * 4;
          const hh = 5 + rnd(t, 139 + p) * 2;
          const pt = (u: number, v: number): [number, number] => [px + u * ca - v * sa, py + u * sa + v * ca];
          const c = [pt(-hw, -hh), pt(hw, -hh), pt(hw, hh), pt(-hw, hh)];
          fills.moveTo(...c[0]);
          for (let i = 1; i < 4; i++) fills.lineTo(...c[i]);
          fills.closePath();
          for (let i = -2; i <= 2; i++) {
            const v = (i * hh) / 2.5;
            furrows.moveTo(...pt(-hw + 1, v));
            furrows.lineTo(...pt(hw - 1, v));
          }
        }
      }
      ctx.fillStyle = 'rgba(214,196,120,0.35)';
      ctx.fill(fills);
      ctx.strokeStyle = 'rgba(125,108,52,0.5)';
      ctx.lineWidth = 0.9;
      ctx.stroke(furrows);
    }

    // desert: shaded dunes
    if (by.desert) {
      const lit = new Path2D();
      const dark = new Path2D();
      for (const t of by.desert) {
        const [x, y] = this.art[t];
        for (let k = 0; k < 2; k++) {
          const dx = x + (k ? 7 : -8) + (rnd(t, 150 + k) - 0.5) * 6;
          const dy = y + (k ? 7 : -3) + (rnd(t, 152 + k) - 0.5) * 6;
          const w = 9 + rnd(t, 154 + k) * 4;
          lit.moveTo(dx - w, dy + 3);
          lit.quadraticCurveTo(dx - w * 0.3, dy - 6, dx + w * 0.15, dy - 3);
          lit.quadraticCurveTo(dx - w * 0.2, dy + 1, dx - w, dy + 3);
          dark.moveTo(dx + w * 0.15, dy - 3);
          dark.quadraticCurveTo(dx + w * 0.6, dy - 2, dx + w, dy + 3);
          dark.quadraticCurveTo(dx + w * 0.1, dy + 2, dx + w * 0.15, dy - 3);
        }
      }
      ctx.fillStyle = 'rgba(246,230,186,0.75)';
      ctx.fill(lit);
      ctx.fillStyle = 'rgba(160,124,70,0.55)';
      ctx.fill(dark);
    }

    // marsh: pools and reeds
    if (by.marsh) {
      const pools = new Path2D();
      const reeds = new Path2D();
      const heads = new Path2D();
      for (const t of by.marsh) {
        const [x, y] = this.art[t];
        for (let k = 0; k < 3; k++) {
          const px = x + (rnd(t, 160 + k) - 0.5) * 28;
          const py = y + (rnd(t, 163 + k) - 0.5) * 22;
          pools.moveTo(px + 5, py);
          pools.ellipse(px, py, 5 + rnd(t, 166 + k) * 3, 2.2, 0, 0, Math.PI * 2);
        }
        for (let k = 0; k < 4; k++) {
          const rx = x + (rnd(t, 170 + k) - 0.5) * 34;
          const ry = y + (rnd(t, 174 + k) - 0.5) * 28;
          for (let s = -1; s <= 1; s++) {
            reeds.moveTo(rx + s * 1.6, ry);
            reeds.lineTo(rx + s * 2.4, ry - 6 + Math.abs(s));
            heads.moveTo(rx + s * 2.4 + 0.8, ry - 6 + Math.abs(s));
            heads.ellipse(rx + s * 2.4, ry - 6 + Math.abs(s), 0.8, 1.6, 0, 0, Math.PI * 2);
          }
        }
      }
      ctx.fillStyle = 'rgba(52,96,112,0.75)';
      ctx.fill(pools);
      ctx.strokeStyle = 'rgba(170,210,220,0.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke(pools);
      ctx.strokeStyle = 'rgba(38,62,36,0.85)';
      ctx.lineWidth = 0.9;
      ctx.stroke(reeds);
      ctx.fillStyle = 'rgba(96,70,40,0.9)';
      ctx.fill(heads);
    }

    // hills: lit and shaded mounds
    if (by.hills) {
      const lit = new Path2D();
      const dark = new Path2D();
      const rim = new Path2D();
      for (const t of by.hills) {
        const [x, y] = this.art[t];
        const mounds: [number, number, number, number][] = [
          [x - 8 + (rnd(t, 180) - 0.5) * 4, y + 2 + (rnd(t, 181) - 0.5) * 4, 11, 9],
          [x + 8 + (rnd(t, 182) - 0.5) * 4, y + 9 + (rnd(t, 183) - 0.5) * 3, 10, 7],
        ];
        if (rnd(t, 184) < 0.5) mounds.unshift([x + 4, y - 9, 8, 6]);
        for (const [mx, my, w, h] of mounds) {
          lit.moveTo(mx - w, my);
          lit.quadraticCurveTo(mx, my - 2 * h, mx + w, my);
          lit.closePath();
          dark.moveTo(mx, my - h);
          dark.quadraticCurveTo(mx + w / 2, my - h, mx + w, my);
          dark.lineTo(mx + w * 0.1, my);
          dark.closePath();
          rim.moveTo(mx - w, my);
          rim.quadraticCurveTo(mx - w / 2, my - h, mx, my - h);
        }
      }
      ctx.fillStyle = 'rgba(176,166,110,0.9)';
      ctx.fill(lit);
      ctx.fillStyle = 'rgba(98,90,54,0.75)';
      ctx.fill(dark);
      ctx.strokeStyle = 'rgba(255,248,210,0.4)';
      ctx.lineWidth = 1.1;
      ctx.stroke(rim);
    }

    // forests: mixed woods, conifers in the north
    if (by.forest) this.drawForests(ctx, by.forest);

    // mountains: shaded peaks with snow
    if (by.mountains) for (const t of by.mountains) this.drawMountain(ctx, t);
  }

  private drawForests(ctx: CanvasRenderingContext2D, tiles: number[]) {
    const map = this.game.map;
    const seed = this.game.s.seed;
    const slots: [number, number][] = [
      [-9, -9],
      [3, -12],
      [12, -4],
      [-13, 2],
      [-1, -1],
      [10, 7],
      [-6, 10],
      [4, 13],
    ];
    const shadows = new Path2D();
    const trunks = new Path2D();
    const pineDark = new Path2D();
    const pineLit = new Path2D();
    const leafDark = new Path2D();
    const leafLit = new Path2D();
    for (const t of tiles) {
      const [x, y] = this.art[t];
      const north = Math.floor(t / map.width) / map.height;
      const pineChance = north < 0.35 ? 0.85 : north < 0.5 ? 0.5 : 0.2;
      const trees: [number, number, number, boolean][] = [];
      slots.forEach(([sx, sy], k) => {
        if (hash2(t, 200 + k, seed) < 0.18) return;
        const tx = x + sx + (hash2(t, 210 + k, seed) - 0.5) * 5;
        const ty = y + sy + 4 + (hash2(t, 220 + k, seed) - 0.5) * 4;
        trees.push([tx, ty, 0.85 + hash2(t, 230 + k, seed) * 0.35, hash2(t, 240 + k, seed) < pineChance]);
      });
      trees.sort((a, b) => a[1] - b[1]);
      for (const [tx, ty, k, pine] of trees) {
        shadows.moveTo(tx + 8 * k, ty + 1);
        shadows.ellipse(tx + 3 * k, ty + 1, 5 * k, 1.8 * k, 0, 0, Math.PI * 2);
        trunks.rect(tx - 0.7, ty - 2.5 * k, 1.4, 2.5 * k);
        if (pine) {
          for (const [top, base, hw] of [
            [13, 6, 4.2],
            [9, 1.8, 5.8],
          ]) {
            pineDark.moveTo(tx, ty - top * k);
            pineDark.lineTo(tx + hw * k, ty - base * k);
            pineDark.lineTo(tx - hw * k, ty - base * k);
            pineDark.closePath();
            pineLit.moveTo(tx, ty - top * k);
            pineLit.lineTo(tx - hw * k, ty - base * k);
            pineLit.lineTo(tx - hw * 0.15 * k, ty - base * k);
            pineLit.closePath();
          }
        } else {
          leafDark.moveTo(tx + 5.2 * k, ty - 6.5 * k);
          leafDark.arc(tx, ty - 6.5 * k, 5.2 * k, 0, Math.PI * 2);
          leafLit.moveTo(tx - 1.4 * k + 3 * k, ty - 8 * k);
          leafLit.arc(tx - 1.4 * k, ty - 8 * k, 3 * k, 0, Math.PI * 2);
        }
      }
    }
    ctx.fillStyle = 'rgba(10,24,10,0.32)';
    ctx.fill(shadows);
    ctx.fillStyle = '#4a3420';
    ctx.fill(trunks);
    ctx.fillStyle = '#1b3b20';
    ctx.fill(pineDark);
    ctx.fillStyle = '#2e5a2f';
    ctx.fill(pineLit);
    ctx.fillStyle = '#2d5626';
    ctx.fill(leafDark);
    ctx.fillStyle = 'rgba(92,140,62,0.85)';
    ctx.fill(leafLit);
  }

  private drawMountain(ctx: CanvasRenderingContext2D, t: number) {
    const seed = this.game.s.seed;
    const [x, y] = this.art[t];
    const r = (k: number) => hash2(t, 300 + k, seed);
    const peaks: [number, number, number, number][] = [
      [x - 8 + (r(0) - 0.5) * 4, y + 6, 11, 17 + r(1) * 6],
      [x + 9 + (r(2) - 0.5) * 4, y + 4, 10, 14 + r(3) * 5],
    ];
    if (r(4) < 0.6) peaks.push([x + 1 + (r(5) - 0.5) * 6, y + 13, 9, 11 + r(6) * 4]);
    else peaks[0][3] += 3;

    ctx.beginPath();
    ctx.ellipse(x + 2, y + 13, 19, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,16,12,0.22)';
    ctx.fill();
    for (const [px, base, hw, h] of peaks) {
      const skew = (hash2(t, Math.round(px), seed) - 0.5) * 4;
      const ax = px + skew;
      const ay = base - h;
      const ridgeX = px + skew * 0.3 + hw * 0.12;
      // lit face
      ctx.beginPath();
      ctx.moveTo(px - hw, base);
      ctx.lineTo(px - hw * 0.45, base - h * 0.55);
      ctx.lineTo(ax, ay);
      ctx.lineTo(ridgeX, base);
      ctx.closePath();
      ctx.fillStyle = '#a49c90';
      ctx.fill();
      // shaded face
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(px + hw * 0.5, base - h * 0.45);
      ctx.lineTo(px + hw, base);
      ctx.lineTo(ridgeX, base);
      ctx.closePath();
      ctx.fillStyle = '#5e574f';
      ctx.fill();
      // snow on the taller peaks
      if (h > 15) {
        const s = 0.32;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (px - hw * 0.45 - ax) * s * 1.1, ay + (base - h * 0.55 - ay) * s * 1.1);
        ctx.lineTo(ax - 1.2, ay + h * s * 0.7);
        ctx.lineTo(ax + (ridgeX - ax) * s * 0.8, ay + (base - ay) * s * 0.8);
        ctx.closePath();
        ctx.fillStyle = '#f3f1ec';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (ridgeX - ax) * s * 0.8, ay + (base - ay) * s * 0.8);
        ctx.lineTo(ax + (px + hw * 0.5 - ax) * s, ay + (base - h * 0.45 - ay) * s);
        ctx.closePath();
        ctx.fillStyle = '#b9c0cc';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(px - hw, base);
      ctx.lineTo(px - hw * 0.45, base - h * 0.55);
      ctx.lineTo(ax, ay);
      ctx.lineTo(px + hw * 0.5, base - h * 0.45);
      ctx.lineTo(px + hw, base);
      ctx.strokeStyle = 'rgba(40,34,28,0.7)';
      ctx.lineWidth = 0.9;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  // ======================================================= politics layer

  private drawPolitics(ctx: CanvasRenderingContext2D, tiles: number[], zoomEq: number) {
    const g = this.game;
    const map = g.map;
    const human = g.humanId;

    // territory tint and borders
    const byOwner = new Map<number, number[]>();
    for (const t of tiles) {
      const o = map.tiles[t].owner;
      if (o < 0) continue;
      let a = byOwner.get(o);
      if (!a) byOwner.set(o, (a = []));
      a.push(t);
    }
    ctx.lineCap = 'round';
    for (const [owner, list] of byOwner) {
      const color = g.player(owner).color;
      ctx.beginPath();
      for (const t of list) this.hexPath(ctx, this.centers[t][0], this.centers[t][1]);
      ctx.globalAlpha = 0.15;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      const edges = new Path2D();
      for (const t of list) {
        for (let d = 0; d < 6; d++) {
          const n = neighbor(map, t, d);
          if (n >= 0 && map.tiles[n].owner === owner) continue;
          const [ax, ay] = this.corner(t, d, HEX - 2.4 * S);
          const [bx, by] = this.corner(t, d + 1, HEX - 2.4 * S);
          edges.moveTo(ax, ay);
          edges.lineTo(bx, by);
        }
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 6.5;
      ctx.stroke(edges);
      ctx.globalAlpha = 1;
      ctx.lineWidth = owner === human ? 3 : 2.2;
      ctx.stroke(edges);
      if (zoomEq > 0.7) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 0.7;
        ctx.stroke(edges);
      }
    }

    if (human < 0) return;
    // fog over explored-but-unseen land, thinning out over the land in sight
    const fogged = (t: number) => g.isExplored(t) && !g.visible[t];
    ctx.beginPath();
    for (const t of tiles) if (fogged(t)) this.hexPath(ctx, this.centers[t][0], this.centers[t][1], HEX);
    ctx.fillStyle = 'rgba(8,10,18,0.45)';
    ctx.fill();
    this.fadeOut(ctx, tiles.filter((t) => g.visible[t]), fogged, 'rgb(8,10,18)', 0.4);

    // unexplored land: opaque, with a soft edge into the known world
    const hidden = tiles.filter((t) => !g.isExplored(t));
    if (!hidden.length) return;
    ctx.beginPath();
    for (const t of hidden) this.hexPath(ctx, this.centers[t][0], this.centers[t][1], HEX + 1.2);
    ctx.fillStyle = '#0c0f15';
    ctx.fill();
    this.fadeOut(ctx, tiles.filter((t) => g.isExplored(t)), (t) => !g.isExplored(t), '#0c0f15', 0.85);
  }

  /** Let the darkness over some tiles thin out over `lit`, the tiles beside them, rather than end at the edge of a hex. */
  private fadeOut(ctx: CanvasRenderingContext2D, lit: number[], dark: (t: number) => boolean, color: string, alpha: number) {
    const edge = new Path2D();
    let any = false;
    for (const t of lit) {
      for (let d = 0; d < 6; d++) {
        const n = neighbor(this.game.map, t, d);
        if (n < 0 || !dark(n)) continue;
        edge.moveTo(...this.corner(t, d));
        edge.lineTo(...this.corner(t, d + 1));
        any = true;
      }
    }
    if (!any) return;
    ctx.save();
    ctx.beginPath();
    for (const t of lit) this.hexPath(ctx, this.centers[t][0], this.centers[t][1], HEX);
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    // each stroke is narrower than the last, and together they come to `alpha` at the edge
    ctx.globalAlpha = 1 - (1 - alpha) ** (1 / FADE_STEPS);
    for (let k = FADE_STEPS; k > 0; k--) {
      ctx.lineWidth = (2 * FADE * k) / FADE_STEPS;
      ctx.stroke(edge);
    }
    ctx.restore();
  }

  // =========================================================== live layer

  /** Worked-tile highlights (under units) or yield pips (over units) for the open city. */
  private drawCityTiles(tiles: CityTileInfo[], pips: boolean) {
    const ctx = this.ctx;
    if (!pips) {
      ctx.beginPath();
      for (const t of tiles) if (!t.worked) this.hexPath(ctx, this.centers[t.tile][0], this.centers[t.tile][1], HEX - 1);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();
      ctx.beginPath();
      for (const t of tiles) if (t.worked) this.hexPath(ctx, this.centers[t.tile][0], this.centers[t.tile][1], HEX - 4);
      ctx.strokeStyle = 'rgba(255,226,140,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
      return;
    }
    const kinds: [keyof CityTileInfo, string, string][] = [
      ['food', '#5fae4a', '#0e2a08'],
      ['prod', '#d0874a', '#2e1606'],
      ['gold', '#e8c650', '#3a2a04'],
    ];
    ctx.font = '700 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of tiles) {
      const [x, y] = this.art[t.tile];
      const items = kinds.filter(([k]) => (t[k] as number) > 0);
      const w = 10.5;
      let px = x - ((items.length - 1) * w) / 2;
      const py = y - ART * 0.55;
      ctx.globalAlpha = t.worked ? 1 : 0.6;
      for (const [k, bg, fg] of items) {
        ctx.beginPath();
        ctx.arc(px, py, 4.8, 0, Math.PI * 2);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = fg;
        ctx.fillText(String(t[k]), px, py + 0.4);
        px += w;
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawCity(city: City) {
    const ctx = this.ctx;
    const g = this.game;
    const [x, y] = this.art[city.tile];
    const color = g.player(city.owner).color;
    const z = this.camera.zoom * S;
    const walls = city.buildings.includes('walls');
    const castle = city.buildings.includes('castle');

    if (z < 0.55) {
      // far away: a simple banner disc reads better than a tiny town
      const r = 12 + Math.min(6, city.pop * 0.6);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = walls ? 4 : 2.5;
      ctx.strokeStyle = walls ? '#cfc6b2' : 'rgba(15,12,8,0.95)';
      ctx.stroke();
      if (city.isCapital) this.drawStar(x, y, 7);
      return;
    }

    if (this.drawCityModel(city, x, y, color)) return;

    const R = 11 + Math.min(9, city.pop * 0.75);
    const seed = city.id * 977 + g.s.seed;
    // ground
    ctx.beginPath();
    ctx.ellipse(x, y + 3, R + 4, (R + 4) * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(82,66,44,0.7)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // town walls
    if (walls) {
      const n = 9;
      const ring: [number, number][] = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + 0.3;
        ring.push([x + Math.cos(a) * (R + 2), y + 3 + Math.sin(a) * (R + 2) * 0.8]);
      }
      ctx.beginPath();
      ring.forEach(([wx, wy], k) => (k ? ctx.lineTo(wx, wy) : ctx.moveTo(wx, wy)));
      ctx.closePath();
      ctx.strokeStyle = '#6f675a';
      ctx.lineWidth = castle ? 5 : 3.6;
      ctx.stroke();
      ctx.strokeStyle = '#c4bba6';
      ctx.lineWidth = castle ? 2.2 : 1.5;
      ctx.stroke();
      ctx.beginPath();
      for (const [wx, wy] of ring) {
        const tr = castle ? 3.3 : 2.4;
        ctx.moveTo(wx + tr, wy);
        ctx.arc(wx, wy, tr, 0, Math.PI * 2);
      }
      ctx.fillStyle = '#b3aa95';
      ctx.fill();
      ctx.strokeStyle = '#4b453b';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // houses on a sunflower spiral, back to front
    const count = Math.max(3, Math.min(12, 2 + Math.round(city.pop * 0.9)));
    const houses: [number, number, number][] = [];
    const spin = hash2(city.id, 1, seed) * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996 + spin;
      const rr = R * 0.42 + R * 0.5 * Math.sqrt((i + 0.5) / count);
      houses.push([x + Math.cos(a) * rr, y + 4 + Math.sin(a) * rr * 0.72, hash2(city.id, 10 + i, seed)]);
    }
    houses.sort((a, b) => a[1] - b[1]);
    const keepY = y + 2;
    const drawHouse = ([hx, hy, h]: [number, number, number]) => {
      const w = 5.6 + h * 2;
      const ht = 3.6 + h * 1.4;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(hx - w / 2 + 1.2, hy - 0.6, w, 1.6);
      ctx.fillStyle = '#e6dcc2';
      ctx.fillRect(hx - w / 2, hy - ht, w, ht);
      ctx.fillStyle = '#bfb193';
      ctx.fillRect(hx + w * 0.15, hy - ht, w * 0.35, ht);
      ctx.beginPath();
      ctx.moveTo(hx - w / 2 - 1, hy - ht);
      ctx.lineTo(hx + w / 2 + 1, hy - ht);
      ctx.lineTo(hx + w / 2 - 1.2, hy - ht - 3.6);
      ctx.lineTo(hx - w / 2 + 1.2, hy - ht - 3.6);
      ctx.closePath();
      ctx.fillStyle = shade(color, 0.72 + h * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,14,8,0.65)';
      ctx.lineWidth = 0.6;
      ctx.stroke();
    };
    for (const hs of houses) if (hs[1] <= keepY) drawHouse(hs);

    // keep with the owner's banner
    const kw = city.isCapital ? 11 : 8.5;
    const kh = city.isCapital ? 17 : 13;
    const kx = x - kw / 2;
    const ky = keepY - kh;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(kx + 2, keepY - 1, kw, 2.4);
    ctx.fillStyle = '#d2cab6';
    ctx.fillRect(kx, ky, kw, kh);
    ctx.fillStyle = '#a0977f';
    ctx.fillRect(kx + kw * 0.55, ky, kw * 0.45, kh);
    ctx.beginPath();
    const merlons = city.isCapital ? 4 : 3;
    for (let k = 0; k < merlons; k++) ctx.rect(kx + (k * kw) / (merlons - 0.5), ky - 2.4, kw / (merlons * 2 - 1), 2.4);
    ctx.fillStyle = '#c3baa4';
    ctx.fill();
    ctx.fillStyle = '#3a2c1c';
    ctx.beginPath();
    ctx.moveTo(x - 1.6, keepY);
    ctx.lineTo(x - 1.6, keepY - 3.4);
    ctx.arc(x, keepY - 3.4, 1.6, Math.PI, 0);
    ctx.lineTo(x + 1.6, keepY);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,24,16,0.8)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(kx, ky, kw, kh);
    // banner
    const poleTop = ky - 12;
    ctx.beginPath();
    ctx.moveTo(x, ky - 2.4);
    ctx.lineTo(x, poleTop);
    ctx.strokeStyle = '#2a2218';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, poleTop);
    ctx.quadraticCurveTo(x + 4, poleTop - 1.4, x + 8.5, poleTop + 0.6);
    ctx.lineTo(x + 7.4, poleTop + 3);
    ctx.lineTo(x + 8.5, poleTop + 5.2);
    ctx.quadraticCurveTo(x + 4, poleTop + 3.4, x, poleTop + 5);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    if (city.isCapital) this.drawStar(x, poleTop - 5, 4.5);

    for (const hs of houses) if (hs[1] > keepY) drawHouse(hs);
  }

  /** A city as a 3D model on a team-coloured ground ring. False if no sprite is ready. */
  private drawCityModel(city: City, x: number, y: number, color: string): boolean {
    if (!this.models) return false;
    const b = city.buildings;
    const spec = {
      team: color,
      pop: city.pop,
      capital: city.isCapital,
      walls: b.includes('walls'),
      castle: b.includes('castle'),
      temple: b.includes('temple') || b.includes('shrine'),
      market: b.includes('market'),
      granary: b.includes('granary'),
      cathedral: b.includes('notreDame') || b.includes('cluny'),
      wonder: b.some((id) => BUILDINGS[id]?.wonder && id !== 'notreDame' && id !== 'cluny'),
      seed: city.id * 7 + 3,
    };
    let res: ReturnType<Models['citySprite']>;
    try {
      res = this.models.citySprite(spec, this.camera.zoom * S * this.dpr * CITY_SCALE, performance.now() < this.bakeDeadline);
    } catch (e) {
      console.warn('3D models failed, using flat towns', e);
      this.models = null;
      return false;
    }
    if (!res.exact) this.spritesPending = true;
    const sprite = res.sprite;
    if (!sprite) return false;
    const ctx = this.ctx;
    // the town's ground disc, outlined in the owner's colour
    const R = Math.min(ART - 2, (14 + Math.min(9, city.pop * 0.8) + (spec.walls || spec.castle ? 1.5 : 0)) * CITY_SCALE);
    ctx.beginPath();
    ctx.ellipse(x, y, R, R * 0.68, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.globalAlpha = 1;
    const k = CITY_SCALE / sprite.ppu;
    ctx.drawImage(sprite.canvas, x - sprite.ox * k, y - sprite.oy * k, sprite.canvas.width * k, sprite.canvas.height * k);
    if (city.isCapital) this.drawStar(x, y - (spec.castle ? 30 : 27) * CITY_SCALE, 5);
    return true;
  }

  private drawStar(x: number, y: number, r: number) {
    const ctx = this.ctx;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffd86b';
    ctx.fill();
    ctx.strokeStyle = '#3a2a08';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  private labels = new Map<string, Label>();

  /** A city's name plate, centred on x with its top at y. Drawn from a cache: its text and blurred shadow are slow. */
  private drawCityLabel(name: string, pop: number, color: string, x: number, y: number, capital: boolean, mine: boolean, faith?: ReligionId) {
    const size = Math.round(Math.max(10, Math.min(14, 11 * Math.sqrt(this.camera.zoom * S))));
    const key = `${name}|${pop}|${color}|${size}|${capital}|${mine}|${faith}|${this.dpr}`;
    let label = this.labels.get(key);
    if (label) this.labels.delete(key);
    else label = this.makeCityLabel(name, pop, color, size, capital, mine, faith);
    // the most recently used last
    this.labels.set(key, label);
    if (this.labels.size > MAX_LABELS) this.labels.delete(this.labels.keys().next().value!);
    // on whole pixels, so the text stays sharp
    const d = this.dpr;
    this.ctx.drawImage(label.canvas, Math.round((x - label.w / 2 - LABEL_PAD) * d) / d, Math.round((y - LABEL_PAD) * d) / d, label.canvas.width / d, label.canvas.height / d);
  }

  private makeCityLabel(name: string, pop: number, color: string, size: number, capital: boolean, mine: boolean, faith?: ReligionId): Label {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const nameFont = `${mine ? 600 : 500} ${size}px 'Palatino Linotype', Palatino, Georgia, serif`;
    ctx.font = nameFont;
    const tw = ctx.measureText(name).width;
    const badge = size + 4;
    const w = tw + badge + 12 + (faith ? size + 2 : 0);
    const h = size + 7;
    // sizing the canvas resets its context
    canvas.width = Math.ceil((w + LABEL_PAD * 2) * this.dpr);
    canvas.height = Math.ceil((h + LABEL_PAD * 2) * this.dpr);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, LABEL_PAD * this.dpr, LABEL_PAD * this.dpr);
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = 'rgba(14,13,16,0.86)';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 4);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = color;
    ctx.lineWidth = capital ? 2 : 1.2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(2, 2, badge, h - 4, 3);
    ctx.fill();
    ctx.fillStyle = textColorFor(color);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${size - 1}px system-ui, sans-serif`;
    ctx.fillText(String(pop), 2 + badge / 2, h / 2 + 0.5);
    ctx.fillStyle = '#f1ead6';
    ctx.font = nameFont;
    ctx.textAlign = 'left';
    ctx.fillText(name, badge + 7, h / 2 + 0.5);
    if (faith) drawFaithBadge(ctx, faith, w - 4 - (size - 2) / 2, h / 2, (size - 2) / 2);
    return { canvas, w, h };
  }

  /** The units of one tile, drawn as its strongest (or selected) one; `at` is where a unit on the move is, in art units. */
  private drawUnits(tile: number, units: Unit[], selected: Unit | null, at?: [number, number]) {
    const ctx = this.ctx;
    const g = this.game;
    const z = this.camera.zoom * S;
    const hasCity = !at && !!g.cityAt(tile);
    const [cx, cy] = at ?? this.art[tile];
    const sel = selected && selected.tile === tile ? selected : null;
    const top =
      sel ??
      [...units].sort((a, b) => UNITS[b.type].defense + UNITS[b.type].attack - (UNITS[a.type].defense + UNITS[a.type].attack))[0];
    if (z >= MODEL_ZOOM && this.drawUnitModel(tile, top, units.length, !!sel, at)) return;
    const x = hasCity ? cx - 15 : cx;
    const y = hasCity ? cy - 11 : cy - 2;
    const color = g.player(top.owner).color;
    const ink = textColorFor(color) === '#ffffff' ? '#fbf6ea' : '#1a140c';
    const embarked = TERRAIN[g.map.tiles[tile].t].water;

    if (embarked) {
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 7);
      ctx.lineTo(x + 16, y + 7);
      ctx.quadraticCurveTo(x + 13, y + 15, x + 8, y + 15);
      ctx.lineTo(x - 8, y + 15);
      ctx.quadraticCurveTo(x - 13, y + 15, x - 16, y + 7);
      ctx.fillStyle = '#6b4826';
      ctx.fill();
      ctx.strokeStyle = '#2c1d0e';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 12, y + 10);
      ctx.lineTo(x + 12, y + 10);
      ctx.strokeStyle = 'rgba(255,230,190,0.35)';
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(x + 1.5, y + 14, 10, 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    shieldPath(ctx);
    ctx.fillStyle = color;
    ctx.fill();
    const sheen = ctx.createLinearGradient(0, -11, 0, 14);
    sheen.addColorStop(0, 'rgba(255,255,255,0.32)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.lineWidth = sel ? 3 : 1.6;
    ctx.strokeStyle = sel ? '#ffd86b' : top.fortified ? '#9fd59a' : 'rgba(18,14,10,0.95)';
    ctx.stroke();
    ctx.beginPath();
    shieldPath(ctx, 8.8, -8.8, 11);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.translate(0, 0.5);
    drawUnitEmblem(ctx, top.type, ink);
    ctx.restore();

    if (top.fortified) {
      ctx.beginPath();
      ctx.arc(x, y + 1, 17, Math.PI * 0.2, Math.PI * 0.8);
      ctx.strokeStyle = '#9fd59a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (top.sleeping) {
      ctx.fillStyle = '#d6e4ff';
      ctx.font = 'italic 700 9px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('z', x + 12, y - 12);
    }
    // hp bar
    if (top.hp < 100) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(x - 12, y + 16, 24, 4);
      ctx.fillStyle = top.hp > 60 ? '#7fbf6a' : top.hp > 30 ? '#e0b84a' : '#e0675a';
      ctx.fillRect(x - 12, y + 16, (24 * top.hp) / 100, 4);
    }
    // type label when zoomed in
    if (z >= 1.3) {
      ctx.font = '700 7.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      const ly = y + (top.hp < 100 ? 25 : 20);
      ctx.strokeText(UNITS[top.type].abbr, x, ly);
      ctx.fillStyle = '#f4ecd8';
      ctx.fillText(UNITS[top.type].abbr, x, ly);
    }
    // stack count
    if (units.length > 1) {
      ctx.beginPath();
      ctx.arc(x + 11, y - 10, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#111';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '700 8.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(units.length), x + 11, y - 9.5);
    }
    // moves left (human's units)
    if (top.owner === g.humanId && top.moves > 0 && !top.fortified && !top.sleeping) {
      ctx.beginPath();
      ctx.arc(x - 11, y - 10, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#7fe07a';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }

  /** The top unit of a stack as a 3D model on a team-coloured base. False if no sprite is ready. */
  private drawUnitModel(tile: number, top: Unit, count: number, selected: boolean, at?: [number, number]): boolean {
    if (!this.models) return false;
    const ctx = this.ctx;
    const g = this.game;
    const color = g.player(top.owner).color;
    const embarked = TERRAIN[g.map.tiles[tile].t].water;
    let res: ReturnType<Models['unitSprite']>;
    try {
      res = this.models.unitSprite(top.type, color, embarked, this.camera.zoom * S * this.dpr * UNIT_SCALE, performance.now() < this.bakeDeadline);
    } catch (e) {
      console.warn('3D models failed, using flat tokens', e);
      this.models = null;
      return false;
    }
    if (!res.exact) this.spritesPending = true;
    const sprite = res.sprite;
    if (!sprite) return false;

    const [cx, cy] = at ?? this.art[tile];
    const inCity = !at && !!g.cityAt(tile);
    // ground point: a little below centre, or at the front-left of a town,
    // smaller, so the town stays in view
    const x = inCity ? cx - 15 : cx;
    const y = inCity ? cy + 13 : cy + 9;
    const s = inCity ? 0.8 : 1;

    // team base
    ctx.beginPath();
    ctx.ellipse(x, y, 17 * s, 11.4 * s, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = selected ? 2.6 : 1.6;
    ctx.strokeStyle = selected ? '#ffd86b' : color;
    ctx.stroke();
    if (top.fortified) {
      ctx.beginPath();
      ctx.ellipse(x, y, 20 * s, 13.4 * s, 0, Math.PI * 0.05, Math.PI * 0.95);
      ctx.strokeStyle = '#9fd59a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const k = (UNIT_SCALE * s) / sprite.ppu;
    ctx.drawImage(sprite.canvas, x - sprite.ox * k, y - sprite.oy * k, sprite.canvas.width * k, sprite.canvas.height * k);

    // badges over the model
    const by = y - 27 * s;
    if (top.hp < 100) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(x - 12, y + 13, 24, 3.6);
      ctx.fillStyle = top.hp > 60 ? '#7fbf6a' : top.hp > 30 ? '#e0b84a' : '#e0675a';
      ctx.fillRect(x - 11.5, y + 13.5, (23 * top.hp) / 100, 2.6);
    }
    if (count > 1) {
      ctx.beginPath();
      ctx.arc(x + 15, by, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#111';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '700 8px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(count), x + 15, by + 0.5);
    }
    if (top.owner === g.humanId && top.moves > 0 && !top.fortified && !top.sleeping) {
      ctx.beginPath();
      ctx.arc(x - 15, by + 1, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#7fe07a';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    if (top.sleeping) {
      ctx.font = 'italic 700 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.strokeText('z', x - 12, by - 2);
      ctx.fillStyle = '#d6e4ff';
      ctx.fillText('z', x - 12, by - 2);
    }
    return true;
  }

  // ============================================================ portraits

  private portraits = new Map<string, string>();

  /** A unit's 3D model as an image URL, for the unit panel; null until the models have loaded. */
  unitPortrait(type: string, color: string): string | null {
    const key = `${type}|${color}`;
    const hit = this.portraits.get(key);
    if (hit) return hit;
    if (!this.models) return null;
    try {
      const sprite = this.models.unitSprite(type, color, false, PORTRAIT_PPU, true).sprite;
      const url = sprite && medallion(sprite.canvas)?.toDataURL();
      if (!url) return null;
      this.portraits.set(key, url);
      return url;
    } catch (e) {
      console.warn('unit portrait failed', e);
      return null;
    }
  }

  // ============================================================== minimap

  /** Minimap: terrain tinted by owner, cities, and the viewport rectangle. */
  drawMinimap(canvas: HTMLCanvasElement) {
    const cssW = canvas.clientWidth || 210;
    const scale = cssW / this.worldWidth;
    const cssH = Math.round(this.worldHeight * scale);
    const dpr = this.dpr;
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      canvas.style.height = `${cssH}px`;
    }
    // the map itself only changes with the politics, so it is drawn once and kept
    let base = this.minimapBase;
    if (!base || base.width !== pw || base.height !== ph) {
      base = this.minimapBase = document.createElement('canvas');
      base.width = pw;
      base.height = ph;
      this.minimapStale = true;
    }
    if (this.minimapStale) {
      this.minimapStale = false;
      this.drawMinimapBase(base.getContext('2d')!, dpr * scale);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    const vw = this.width / this.camera.zoom;
    const vh = this.height / this.camera.zoom;
    ctx.strokeStyle = '#ffd86b';
    ctx.lineWidth = 2 / scale;
    ctx.strokeRect(this.camera.x, this.camera.y, vw, vh);
    return scale;
  }

  private drawMinimapBase(ctx: CanvasRenderingContext2D, k: number) {
    const g = this.game;
    const map = g.map;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#0a0d12';
    ctx.fillRect(0, 0, this.worldWidth, this.worldHeight);
    for (let i = 0; i < map.tiles.length; i++) {
      if (!g.isExplored(i)) continue;
      const t = map.tiles[i];
      const [x, y] = this.centers[i];
      const owned = t.owner >= 0 && !this.isWater[i];
      const key = owned ? `${t.t}|${t.owner}` : t.t;
      let c = this.minimapColors.get(key);
      if (!c) {
        c = owned ? mix(TERRAIN[t.t].color, g.player(t.owner).color, 0.6) : TERRAIN[t.t].color;
        this.minimapColors.set(key, c);
      }
      ctx.fillStyle = c;
      ctx.fillRect(x - W / 2, y - ROW / 2 - 4, W + 1, ROW + 8);
    }
    for (const c of g.s.cities) {
      if (!g.isExplored(c.tile)) continue;
      const [x, y] = this.centers[c.tile];
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 25 * S, y - 25 * S, 50 * S, 50 * S);
    }
  }
}
