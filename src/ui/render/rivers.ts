// The course of a river as shapes to fill: a smooth line through its tiles that
// rises from a trickle, widens on its way and opens into the sea.

type Point = [number, number];

/** Points per curve of the line. */
const STEPS = 6;

export interface RiverShape {
  /** the line the river follows, and its width at each point, as far as the shore */
  line: Point[];
  width: number[];
  /** from the shore on into the sea, if it reaches one */
  mouth: Point[];
}

/**
 * `centers` are the centres of the river's tiles, `sea` that of the water tile it flows into,
 * and `bend(i)` (-0.5 to 0.5) how far it strays from the straight line between tiles i and i + 1.
 * `size` is the radius of a hex.
 */
export function riverShape(centers: Point[], sea: Point | null, bend: (i: number) => number, size: number): RiverShape {
  const stops = sea ? [...centers, [(centers[centers.length - 1][0] + sea[0]) / 2, (centers[centers.length - 1][1] + sea[1]) / 2] as Point] : centers;
  // each bend, between two tiles, pulls the line towards it, and the line passes midway
  // from one bend to the next: so it has no corners
  const pulls: Point[] = [stops[0]];
  for (let i = 0; i < stops.length - 1; i++) {
    const [ax, ay] = stops[i];
    const [bx, by] = stops[i + 1];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const j = bend(i) * size * 1.15;
    pulls.push([(ax + bx) / 2 - ((by - ay) / len) * j, (ay + by) / 2 + ((bx - ax) / len) * j]);
  }
  pulls.push(stops[stops.length - 1]);
  const line: Point[] = [pulls[0]];
  let from = pulls[0];
  for (let i = 1; i < pulls.length - 1; i++) {
    const [cx, cy] = pulls[i];
    const to: Point = i === pulls.length - 2 ? pulls[i + 1] : [(cx + pulls[i + 1][0]) / 2, (cy + pulls[i + 1][1]) / 2];
    for (let s = 1; s <= STEPS; s++) {
      const t = s / STEPS;
      const u = 1 - t;
      line.push([u * u * from[0] + 2 * u * t * cx + t * t * to[0], u * u * from[1] + 2 * u * t * cy + t * t * to[1]]);
    }
    from = to;
  }
  // a long river is wider; the first tile's worth of any is a trickle
  const tiles = centers.length;
  const full = Math.min(1, 0.55 + tiles / 20);
  const perTile = (line.length - 1) / (stops.length - 1);
  const width = line.map((_, k) => (1.2 + 3.4 * (k / (line.length - 1))) * full * Math.min(1, 0.25 + k / perTile));
  const mouth: Point[] = [];
  if (sea) {
    const [ex, ey] = line[line.length - 1];
    const len = Math.hypot(sea[0] - ex, sea[1] - ey) || 1;
    for (const d of [0, 0.5, 1]) mouth.push([ex + ((sea[0] - ex) / len) * size * 0.34 * d, ey + ((sea[1] - ey) / len) * size * 0.34 * d]);
  }
  return { line, width, mouth };
}

/** Outline of a band along `line`, `width[k]` wide at point k, with a round head and tail. */
export function band(ctx: Pick<CanvasPath, 'moveTo' | 'lineTo' | 'closePath' | 'arc'>, line: Point[], width: (k: number) => number, roundEnd = true) {
  const left: Point[] = [];
  const right: Point[] = [];
  for (let k = 0; k < line.length; k++) {
    const [ax, ay] = line[Math.max(0, k - 1)];
    const [bx, by] = line[Math.min(line.length - 1, k + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (-(by - ay) / len) * (width(k) / 2);
    const ny = ((bx - ax) / len) * (width(k) / 2);
    left.push([line[k][0] + nx, line[k][1] + ny]);
    right.push([line[k][0] - nx, line[k][1] - ny]);
  }
  ctx.moveTo(...left[0]);
  for (const p of left) ctx.lineTo(...p);
  for (const p of right.reverse()) ctx.lineTo(...p);
  ctx.closePath();
  for (const k of roundEnd ? [0, line.length - 1] : [0]) {
    const r = width(k) / 2;
    ctx.moveTo(line[k][0] + r, line[k][1]);
    // the same way round as the band, or the two would cancel out where they overlap
    ctx.arc(line[k][0], line[k][1], r, 0, Math.PI * 2, true);
  }
}
