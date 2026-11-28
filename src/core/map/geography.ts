// Hand-simplified geography of Western Europe in (longitude, latitude).
// Everything here is rasterised onto the hex grid by mapgen.ts.

export type LonLat = readonly [number, number];

export const BOUNDS = {
  lonMin: -11,
  lonMax: 20.5,
  latMin: 35,
  latMax: 60.6,
} as const;

/** Mainland Europe: Iberia → Atlantic → North Sea → Baltic → east edge → Adriatic → Italy → Riviera → Spain. */
const MAINLAND: LonLat[] = [
  [-5.35, 36.14], [-5.6, 36.0], [-6.3, 36.5], [-6.95, 37.2], [-7.9, 37.0], [-8.99, 37.02],
  [-8.87, 37.95], [-9.2, 38.4], [-9.5, 38.78], [-9.38, 39.36], [-8.75, 40.64], [-8.67, 41.15],
  [-8.87, 41.7], [-8.9, 42.2], [-9.3, 42.9], [-8.4, 43.37], [-7.7, 43.79], [-5.66, 43.58],
  [-3.8, 43.48], [-2.95, 43.38], [-1.98, 43.34], [-1.5, 43.52], [-1.25, 44.65], [-1.1, 45.6],
  [-1.15, 46.15], [-1.8, 46.5], [-2.2, 47.27], [-3.1, 47.5], [-3.4, 47.7], [-4.7, 48.03],
  [-4.77, 48.4], [-4.0, 48.72], [-2.8, 48.6], [-2.0, 48.65], [-1.5, 48.65], [-1.6, 48.84],
  [-1.95, 49.72], [-1.26, 49.67], [-0.3, 49.32], [0.1, 49.5], [0.4, 49.76], [1.08, 49.93],
  [1.6, 50.2], [1.6, 50.73], [1.86, 50.95], [2.37, 51.05], [2.9, 51.23], [3.6, 51.45],
  [4.1, 51.98], [4.3, 52.1], [4.75, 52.95], [5.4, 53.17], [6.6, 53.45], [7.2, 53.35],
  [8.1, 53.6], [8.7, 53.87], [8.85, 54.13], [9.0, 54.5], [8.6, 55.0], [8.4, 55.47],
  [8.1, 56.0], [8.2, 56.7], [8.6, 57.1], [9.96, 57.59], [10.6, 57.74], [10.55, 57.44],
  [10.3, 56.9], [10.95, 56.4], [10.2, 56.15], [9.8, 55.7], [9.75, 55.55], [9.5, 55.25],
  [9.45, 54.8], [10.15, 54.35], [11.1, 54.45], [10.85, 53.95], [11.45, 54.0], [12.1, 54.18],
  [12.5, 54.45], [13.1, 54.3], [13.6, 54.6], [14.2, 53.95], [15.6, 54.18], [17.5, 54.77],
  [18.6, 54.6], [18.7, 54.35], [19.5, 54.4], [22, 54.5], [22, 40], [19.5, 40.45],
  [19.45, 41.3], [19.4, 41.85], [18.1, 42.65], [16.45, 43.5], [15.9, 43.73], [15.2, 44.1],
  [14.45, 45.33], [13.85, 44.87], [13.75, 45.65], [12.35, 45.45], [12.5, 44.95], [12.28, 44.42],
  [12.57, 44.06], [13.52, 43.62], [14.2, 42.46], [15.0, 42.0], [16.15, 41.9], [15.9, 41.6],
  [16.3, 41.32], [16.87, 41.13], [17.95, 40.64], [18.5, 40.15], [18.36, 39.8], [17.98, 40.05],
  [17.2, 40.45], [16.6, 40.1], [17.13, 39.08], [16.06, 37.92], [15.65, 38.1], [15.7, 38.25],
  [16.0, 38.9], [16.0, 39.35], [15.7, 39.95], [14.75, 40.65], [14.25, 40.84], [13.57, 41.21],
  [12.62, 41.45], [12.29, 41.73], [11.8, 42.1], [11.2, 42.45], [10.5, 42.93], [10.3, 43.55],
  [10.25, 43.87], [9.85, 44.07], [8.93, 44.4], [8.48, 44.3], [8.0, 43.88], [7.27, 43.7],
  [6.95, 43.55], [6.65, 43.25], [5.93, 43.1], [5.37, 43.3], [4.6, 43.4], [3.9, 43.53],
  [3.7, 43.4], [3.1, 43.1], [3.05, 42.7], [3.3, 42.3], [3.2, 41.9], [2.17, 41.38],
  [1.25, 41.1], [0.85, 40.7], [0.0, 39.98], [-0.33, 39.45], [0.2, 38.73], [-0.48, 38.35],
  [-0.98, 37.6], [-2.2, 36.73], [-2.46, 36.83], [-4.42, 36.72], [-4.9, 36.5],
];

const GREAT_BRITAIN: LonLat[] = [
  [-5.7, 50.07], [-5.2, 49.96], [-5.05, 50.15], [-4.14, 50.33], [-3.64, 50.22], [-3.4, 50.6],
  [-2.9, 50.7], [-2.45, 50.52], [-1.95, 50.68], [-1.1, 50.78], [-0.79, 50.73], [-0.14, 50.82],
  [0.25, 50.73], [0.97, 50.91], [1.31, 51.12], [1.44, 51.38], [0.9, 51.55], [1.15, 51.79],
  [1.28, 51.94], [1.75, 52.48], [1.3, 52.93], [0.5, 52.95], [0.2, 52.8], [0.34, 53.14],
  [0.12, 53.58], [-0.08, 54.12], [-0.4, 54.28], [-0.6, 54.48], [-1.15, 54.62], [-1.38, 54.9],
  [-1.42, 55.0], [-2.0, 55.77], [-2.13, 55.9], [-2.5, 56.0], [-3.2, 55.98], [-3.6, 56.02],
  [-3.0, 56.2], [-2.58, 56.28], [-2.8, 56.45], [-2.47, 56.7], [-2.08, 57.15], [-1.78, 57.5],
  [-2.0, 57.7], [-2.5, 57.67], [-4.2, 57.5], [-3.77, 57.86], [-3.65, 58.12], [-3.1, 58.44],
  [-3.03, 58.64], [-3.52, 58.6], [-5.0, 58.62], [-5.3, 58.2], [-5.16, 57.9], [-5.8, 57.5],
  [-5.7, 57.0], [-6.2, 56.7], [-5.47, 56.42], [-5.6, 56.0], [-5.7, 55.3], [-4.85, 55.9],
  [-4.6, 55.5], [-4.63, 55.46], [-4.85, 54.65], [-3.6, 54.9], [-3.55, 54.65], [-3.6, 54.5],
  [-2.9, 54.07], [-3.05, 53.82], [-3.0, 53.42], [-3.3, 53.35], [-3.83, 53.32], [-4.5, 53.4],
  [-4.6, 52.8], [-4.1, 52.5], [-4.4, 52.15], [-5.3, 51.88], [-5.05, 51.68], [-3.95, 51.6],
  [-3.17, 51.47], [-2.7, 51.5], [-3.1, 51.2], [-3.5, 51.2], [-4.53, 51.02], [-5.08, 50.42],
];

const IRELAND: LonLat[] = [
  [-9.8, 51.45], [-8.3, 51.8], [-7.1, 52.15], [-6.35, 52.17], [-6.0, 52.98], [-6.1, 53.35],
  [-6.3, 54.0], [-5.9, 54.6], [-6.15, 55.22], [-7.37, 55.38], [-8.3, 55.15], [-8.5, 54.6],
  [-8.6, 54.27], [-10.0, 54.2], [-9.9, 53.5], [-9.05, 53.27], [-9.4, 52.9], [-9.9, 52.56],
  [-10.4, 52.1], [-10.2, 51.6],
];

const SCANDINAVIA: LonLat[] = [
  [5.7, 58.97], [6.0, 58.45], [7.05, 58.0], [8.0, 58.15], [8.77, 58.46], [10.0, 59.05],
  [10.6, 59.85], [10.95, 59.2], [11.17, 58.9], [11.4, 58.27], [11.85, 57.7], [12.25, 57.1],
  [12.85, 56.67], [12.45, 56.3], [12.7, 56.05], [13.0, 55.6], [13.15, 55.37], [13.8, 55.43],
  [14.35, 55.55], [14.3, 56.0], [14.85, 56.17], [15.6, 56.15], [16.37, 56.66], [16.65, 57.75],
  [16.9, 58.6], [17.95, 58.9], [18.5, 59.4], [19.0, 60.5], [18.0, 61.5], [5.0, 61.5],
  [4.9, 60.5], [5.0, 60.4], [5.25, 59.4],
];

const NORTH_AFRICA: LonLat[] = [
  [-7, 33], [-6.8, 34.0], [-6.4, 34.8], [-6.0, 35.5], [-5.92, 35.79], [-5.4, 35.92],
  [-5.3, 35.6], [-4.5, 35.2], [-3.9, 35.25], [-3.0, 35.3], [-2.2, 35.1], [-1.3, 35.3],
  [-0.65, 35.75], [0.1, 35.93], [1.3, 36.5], [3.05, 36.77], [5.08, 36.75], [6.9, 36.9],
  [7.75, 36.9], [8.75, 36.95], [9.87, 37.27], [10.3, 36.9], [11.05, 37.08], [10.6, 36.4],
  [10.64, 35.83], [11.07, 35.5], [10.9, 34.8], [10.0, 34.0], [11, 33.5], [12, 33],
];

const SICILY: LonLat[] = [
  [15.55, 38.25], [15.3, 37.85], [15.1, 37.5], [15.3, 37.05], [15.1, 36.68], [14.25, 37.05],
  [13.58, 37.28], [12.6, 37.65], [12.5, 38.0], [13.36, 38.13], [14.0, 38.03], [15.25, 38.25],
];

const SARDINIA: LonLat[] = [
  [9.2, 41.25], [9.6, 40.9], [9.7, 40.3], [9.65, 39.5], [9.1, 39.2], [8.6, 38.9],
  [8.4, 39.1], [8.4, 39.9], [8.4, 40.6], [8.2, 40.95], [8.8, 40.95],
];

const CORSICA: LonLat[] = [
  [9.4, 43.0], [9.45, 42.7], [9.55, 42.1], [9.15, 41.38], [8.7, 41.9], [8.6, 42.3],
  [8.75, 42.57], [9.3, 42.68],
];

const ZEALAND: LonLat[] = [
  [12.6, 55.68], [12.6, 56.03], [12.3, 56.12], [11.85, 55.97], [11.1, 55.68], [11.15, 55.33],
  [11.9, 55.0], [12.45, 55.3], [12.2, 55.45],
];

const FUNEN: LonLat[] = [[9.8, 55.5], [10.5, 55.55], [10.8, 55.3], [10.6, 55.05], [10.0, 55.1], [9.7, 55.3]];
const LOLLAND: LonLat[] = [[11.0, 54.95], [11.9, 54.95], [12.0, 54.7], [11.3, 54.65]];
const GOTLAND: LonLat[] = [
  [18.1, 57.25], [18.35, 57.0], [18.75, 57.15], [18.95, 57.5], [19.1, 57.85], [18.8, 57.9],
  [18.5, 57.75], [18.2, 57.55],
];
const BORNHOLM: LonLat[] = [[14.7, 55.25], [15.15, 55.15], [15.1, 55.0], [14.75, 55.05]];
const MALLORCA: LonLat[] = [[2.35, 39.6], [3.1, 39.95], [3.45, 39.7], [3.2, 39.35], [2.7, 39.45]];
const MENORCA: LonLat[] = [[3.8, 40.05], [4.3, 39.95], [4.25, 39.8], [3.85, 39.9]];
const IBIZA: LonLat[] = [[1.2, 39.05], [1.6, 39.1], [1.55, 38.85], [1.3, 38.85]];
const MAN: LonLat[] = [[-4.8, 54.1], [-4.35, 54.4], [-4.3, 54.25], [-4.7, 54.05]];
const LEWIS: LonLat[] = [[-6.2, 58.5], [-6.15, 58.25], [-6.6, 57.75], [-7.1, 57.9], [-7.0, 58.2]];
const SKYE: LonLat[] = [[-6.4, 57.7], [-5.9, 57.55], [-5.8, 57.2], [-6.3, 57.15], [-6.7, 57.45]];
const MULL_ISLAY: LonLat[] = [[-6.3, 56.6], [-5.7, 56.5], [-6.0, 56.25], [-6.4, 55.6], [-6.5, 55.9]];
const ORKNEY: LonLat[] = [[-3.4, 59.1], [-2.7, 59.2], [-2.75, 58.9], [-3.3, 58.85]];
const MALTA: LonLat[] = [[14.2, 36.05], [14.55, 35.95], [14.5, 35.8], [14.25, 35.85]];
const CRETE_EDGE: LonLat[] = [[19.6, 39.8], [20.2, 39.7], [20.0, 39.4], [19.6, 39.6]]; // Corfu

export const LANDMASSES: { name: string; poly: LonLat[]; minTile?: boolean }[] = [
  { name: 'Europe', poly: MAINLAND },
  { name: 'Great Britain', poly: GREAT_BRITAIN },
  { name: 'Ireland', poly: IRELAND },
  { name: 'Scandinavia', poly: SCANDINAVIA },
  { name: 'North Africa', poly: NORTH_AFRICA },
  { name: 'Sicily', poly: SICILY },
  { name: 'Sardinia', poly: SARDINIA },
  { name: 'Corsica', poly: CORSICA },
  { name: 'Zealand', poly: ZEALAND, minTile: true },
  { name: 'Funen', poly: FUNEN, minTile: true },
  { name: 'Lolland', poly: LOLLAND, minTile: true },
  { name: 'Gotland', poly: GOTLAND, minTile: true },
  { name: 'Bornholm', poly: BORNHOLM, minTile: true },
  { name: 'Mallorca', poly: MALLORCA, minTile: true },
  { name: 'Menorca', poly: MENORCA, minTile: true },
  { name: 'Ibiza', poly: IBIZA, minTile: true },
  { name: 'Isle of Man', poly: MAN, minTile: true },
  { name: 'Lewis', poly: LEWIS, minTile: true },
  { name: 'Skye', poly: SKYE, minTile: true },
  { name: 'Mull', poly: MULL_ISLAY, minTile: true },
  { name: 'Orkney', poly: ORKNEY, minTile: true },
  { name: 'Malta', poly: MALTA, minTile: true },
  { name: 'Corfu', poly: CRETE_EDGE, minTile: true },
];

/** Inland water carved out of landmasses. */
export const LAKES: { name: string; poly: LonLat[] }[] = [
  { name: 'Vänern', poly: [[12.3, 58.4], [13.2, 58.6], [13.8, 58.7], [14.0, 59.05], [13.5, 59.38], [12.9, 59.25], [12.4, 59.1]] },
  { name: 'Vättern', poly: [[14.15, 57.8], [14.45, 57.85], [14.75, 58.4], [14.9, 58.8], [14.65, 58.85], [14.3, 58.3]] },
  { name: 'Zuiderzee', poly: [[5.0, 52.4], [5.5, 52.3], [5.9, 52.5], [5.7, 52.9], [5.4, 53.1], [5.05, 52.95], [5.1, 52.65]] },
  { name: 'Lake Geneva', poly: [[6.15, 46.25], [6.6, 46.5], [6.95, 46.4], [6.5, 46.35]] },
  { name: 'Balaton', poly: [[17.2, 46.7], [17.6, 46.85], [18.1, 47.0], [17.9, 46.8], [17.4, 46.65]] },
];

export interface Ridge {
  name: string;
  points: LonLat[];
  /** half-width (km) of the mountain core */
  mountain: number;
  /** half-width (km) of the hill fringe */
  hills: number;
}

export const RIDGES: Ridge[] = [
  { name: 'Alps', mountain: 55, hills: 110, points: [[5.7, 44.0], [6.4, 44.4], [6.9, 45.0], [7.0, 45.8], [7.8, 46.0], [8.6, 46.4], [9.6, 46.4], [10.5, 46.6], [11.5, 46.9], [12.5, 47.05], [13.5, 47.1], [14.5, 47.3], [15.5, 47.5]] },
  { name: 'Pyrenees', mountain: 35, hills: 80, points: [[-1.9, 43.05], [-0.8, 42.85], [0.5, 42.7], [1.5, 42.55], [2.6, 42.45]] },
  { name: 'Cantabrian Mountains', mountain: 25, hills: 60, points: [[-7.0, 43.0], [-6.0, 43.05], [-4.8, 43.1], [-3.6, 43.05]] },
  { name: 'Sistema Central', mountain: 15, hills: 55, points: [[-7.2, 40.2], [-6.0, 40.3], [-5.0, 40.3], [-4.0, 40.8], [-3.3, 41.1]] },
  { name: 'Sistema Ibérico', mountain: 0, hills: 60, points: [[-3.0, 42.0], [-2.2, 41.6], [-1.5, 40.8], [-1.0, 40.2]] },
  { name: 'Sierra Nevada', mountain: 25, hills: 70, points: [[-5.3, 36.7], [-4.3, 37.0], [-3.3, 37.1], [-2.3, 37.4], [-1.2, 38.2]] },
  { name: 'Sierra Morena', mountain: 0, hills: 45, points: [[-7.0, 38.0], [-5.5, 38.2], [-4.0, 38.35], [-3.0, 38.4]] },
  { name: 'Massif Central', mountain: 15, hills: 90, points: [[2.2, 44.6], [2.9, 45.5], [3.6, 45.0], [4.0, 44.4]] },
  { name: 'Jura', mountain: 0, hills: 35, points: [[5.8, 46.3], [6.6, 46.9], [7.3, 47.4]] },
  { name: 'Vosges', mountain: 0, hills: 35, points: [[6.9, 47.9], [7.2, 48.5]] },
  { name: 'Black Forest', mountain: 0, hills: 35, points: [[8.1, 47.7], [8.3, 48.6]] },
  { name: 'Apennines', mountain: 25, hills: 70, points: [[8.4, 44.4], [9.5, 44.5], [10.5, 44.2], [11.5, 43.9], [12.4, 43.4], [13.2, 42.6], [14.0, 42.0], [14.8, 41.4], [15.6, 40.6], [16.0, 39.8], [16.3, 39.0], [16.0, 38.3]] },
  { name: 'Dinaric Alps', mountain: 30, hills: 90, points: [[14.3, 45.6], [15.4, 44.6], [16.6, 43.8], [17.8, 43.1], [18.8, 42.6], [19.6, 42.0], [20.3, 41.0]] },
  { name: 'Tatras', mountain: 25, hills: 70, points: [[17.5, 48.8], [18.5, 49.2], [19.5, 49.3], [20.5, 49.2]] },
  { name: 'Sudetes', mountain: 0, hills: 50, points: [[12.3, 50.4], [13.5, 50.6], [14.8, 50.8], [16.0, 50.6], [17.0, 50.2]] },
  { name: 'Bohemian Forest', mountain: 0, hills: 40, points: [[12.4, 49.7], [13.2, 49.0], [14.2, 48.6]] },
  { name: 'Central Uplands', mountain: 0, hills: 45, points: [[7.5, 50.5], [8.5, 50.6], [9.7, 51.0], [10.6, 51.7]] },
  { name: 'Ardennes', mountain: 0, hills: 40, points: [[5.0, 49.9], [6.0, 50.2]] },
  { name: 'Highlands', mountain: 30, hills: 90, points: [[-5.6, 56.6], [-4.8, 57.0], [-4.0, 57.1], [-3.2, 56.95], [-2.8, 57.0]] },
  { name: 'Northwest Highlands', mountain: 25, hills: 60, points: [[-5.0, 58.3], [-5.2, 57.7], [-5.4, 57.3]] },
  { name: 'Southern Uplands', mountain: 0, hills: 35, points: [[-4.6, 55.2], [-3.2, 55.5]] },
  { name: 'Pennines', mountain: 0, hills: 30, points: [[-2.2, 54.7], [-2.1, 54.0], [-1.8, 53.2]] },
  { name: 'Lake District', mountain: 0, hills: 25, points: [[-3.1, 54.5], [-3.0, 54.45]] },
  { name: 'Cambrian Mountains', mountain: 10, hills: 45, points: [[-3.9, 53.0], [-3.7, 52.3], [-3.5, 51.8]] },
  { name: 'Wicklow', mountain: 0, hills: 25, points: [[-6.4, 53.1], [-6.4, 52.9]] },
  { name: 'Kerry', mountain: 10, hills: 30, points: [[-9.9, 52.0], [-9.4, 51.9]] },
  { name: 'Corsica', mountain: 25, hills: 40, points: [[8.9, 42.6], [9.1, 41.9]] },
  { name: 'Sardinia', mountain: 0, hills: 50, points: [[9.2, 40.8], [9.3, 39.6]] },
  { name: 'Sicily', mountain: 0, hills: 45, points: [[13.0, 37.8], [14.5, 37.8], [15.0, 37.75]] },
  { name: 'Etna', mountain: 15, hills: 0, points: [[15.0, 37.75], [15.0, 37.74]] },
  { name: 'Scandes', mountain: 45, hills: 110, points: [[5.8, 59.0], [6.6, 59.8], [7.5, 60.3], [8.5, 60.8]] },
  { name: 'Småland', mountain: 0, hills: 50, points: [[14.0, 57.2], [15.0, 57.5]] },
  { name: 'Rif', mountain: 15, hills: 35, points: [[-5.5, 35.1], [-4.5, 35.0], [-3.5, 35.0]] },
  { name: 'Tell Atlas', mountain: 10, hills: 40, points: [[-0.5, 35.3], [1.5, 36.0], [3.5, 36.3], [5.5, 36.4], [7.5, 36.3], [9.0, 36.2]] },
];

export interface River {
  name: string;
  points: LonLat[];
}

export const RIVERS: River[] = [
  { name: 'Thames', points: [[-2.0, 51.7], [-1.25, 51.7], [-0.9, 51.55], [-0.13, 51.5], [0.6, 51.48]] },
  { name: 'Severn', points: [[-3.7, 52.5], [-2.75, 52.7], [-2.22, 52.19], [-2.24, 51.86], [-2.65, 51.6]] },
  { name: 'Trent', points: [[-2.1, 53.0], [-1.15, 52.9], [-0.8, 53.4], [-0.3, 53.7]] },
  { name: 'Shannon', points: [[-8.0, 54.1], [-8.0, 53.4], [-8.4, 52.75], [-9.3, 52.6]] },
  { name: 'Seine', points: [[4.6, 47.8], [4.07, 48.3], [2.35, 48.86], [1.5, 49.1], [1.1, 49.44], [0.3, 49.45]] },
  { name: 'Loire', points: [[4.0, 44.9], [4.0, 46.0], [3.15, 47.0], [2.4, 47.4], [1.91, 47.9], [0.69, 47.39], [-0.55, 47.4], [-1.55, 47.22], [-2.2, 47.27]] },
  { name: 'Rhône', points: [[6.14, 46.2], [5.6, 45.9], [4.84, 45.76], [4.8, 44.9], [4.8, 43.95], [4.6, 43.45]] },
  { name: 'Saône', points: [[6.0, 48.0], [5.0, 47.2], [4.85, 46.3], [4.84, 45.76]] },
  { name: 'Garonne', points: [[0.6, 42.9], [1.44, 43.6], [0.5, 44.2], [-0.58, 44.84], [-1.0, 45.5]] },
  { name: 'Rhine', points: [[9.5, 46.8], [9.5, 47.5], [8.5, 47.6], [7.59, 47.56], [7.75, 48.58], [8.4, 49.3], [8.27, 50.0], [7.6, 50.35], [6.96, 50.94], [6.6, 51.6], [5.9, 51.85], [4.5, 51.9]] },
  { name: 'Meuse', points: [[5.5, 48.0], [5.6, 49.0], [4.87, 50.47], [5.57, 50.63], [5.7, 51.2], [5.2, 51.75], [4.3, 51.8]] },
  { name: 'Moselle', points: [[6.8, 48.0], [6.18, 48.69], [6.18, 49.12], [6.64, 49.75], [7.6, 50.35]] },
  { name: 'Main', points: [[11.5, 50.0], [10.89, 49.89], [9.93, 49.79], [9.2, 50.0], [8.68, 50.11], [8.27, 50.0]] },
  { name: 'Weser', points: [[9.7, 51.4], [9.4, 52.1], [8.8, 53.08], [8.5, 53.5]] },
  { name: 'Elbe', points: [[15.6, 50.6], [14.4, 50.3], [13.74, 51.05], [12.65, 51.87], [11.63, 52.13], [11.0, 53.0], [9.99, 53.55], [8.8, 53.85]] },
  { name: 'Oder', points: [[17.8, 49.6], [17.04, 51.11], [15.5, 51.95], [14.55, 52.35], [14.55, 53.43], [14.3, 53.8]] },
  { name: 'Vistula', points: [[19.94, 50.06], [20.4, 51.5], [19.5, 52.5], [18.6, 53.01], [18.8, 53.5], [18.75, 54.3]] },
  { name: 'Danube', points: [[8.5, 47.95], [9.99, 48.4], [11.4, 48.75], [12.1, 49.01], [13.43, 48.57], [14.29, 48.31], [16.37, 48.21], [17.11, 48.15], [18.0, 47.75], [18.9, 47.8], [19.04, 47.5], [18.9, 46.2], [18.9, 45.6], [19.4, 45.2], [20.46, 44.82]] },
  { name: 'Po', points: [[7.1, 44.7], [7.69, 45.07], [8.6, 45.1], [9.16, 45.19], [10.0, 45.05], [10.79, 45.1], [11.62, 44.9], [12.4, 44.95]] },
  { name: 'Arno', points: [[11.7, 43.8], [11.25, 43.77], [10.4, 43.68], [10.3, 43.68]] },
  { name: 'Tiber', points: [[12.2, 43.6], [12.39, 43.11], [12.5, 42.4], [12.5, 41.9], [12.25, 41.74]] },
  { name: 'Ebro', points: [[-4.0, 43.0], [-2.45, 42.47], [-0.88, 41.65], [0.5, 41.0], [0.85, 40.72]] },
  { name: 'Douro', points: [[-2.8, 41.9], [-4.72, 41.65], [-5.74, 41.5], [-6.8, 41.1], [-8.61, 41.15]] },
  { name: 'Tagus', points: [[-1.9, 40.5], [-3.5, 40.2], [-4.02, 39.86], [-5.5, 39.85], [-7.0, 39.6], [-8.4, 39.4], [-9.0, 38.8]] },
  { name: 'Guadiana', points: [[-3.0, 39.1], [-5.0, 39.1], [-6.34, 38.92], [-7.0, 38.85], [-7.5, 38.0], [-7.4, 37.2]] },
  { name: 'Guadalquivir', points: [[-3.0, 37.95], [-3.79, 37.9], [-4.78, 37.89], [-5.98, 37.39], [-6.35, 36.8]] },
];

/** Wetlands: centre, radius in km. */
export const MARSHES: { at: LonLat; radius: number }[] = [
  { at: [5.2, 52.6], radius: 70 },
  { at: [4.4, 51.75], radius: 35 },
  { at: [0.0, 52.6], radius: 30 },
  { at: [4.5, 43.55], radius: 25 },
  { at: [12.2, 45.0], radius: 30 },
  { at: [-6.3, 36.95], radius: 25 },
];

/** Dense forests: centre, radius in km, probability. */
export const FORESTS: { at: LonLat; radius: number; density: number }[] = [
  { at: [8.2, 48.2], radius: 60, density: 0.85 },
  { at: [5.6, 50.0], radius: 60, density: 0.75 },
  { at: [10.8, 50.6], radius: 70, density: 0.7 },
  { at: [13.3, 49.2], radius: 80, density: 0.7 },
  { at: [-0.9, 44.2], radius: 70, density: 0.85 },
  { at: [-1.1, 53.2], radius: 30, density: 0.6 },
  { at: [9.5, 52.8], radius: 70, density: 0.5 },
  { at: [16.0, 53.0], radius: 120, density: 0.5 },
  { at: [2.7, 48.4], radius: 30, density: 0.6 },
];

/** Real place names used to name newly founded cities after their location. */
export const GAZETTEER: ReadonlyArray<readonly [string, number, number]> = [
  // British Isles
  ['London', -0.13, 51.5], ['York', -1.08, 53.96], ['Bristol', -2.59, 51.45], ['Norwich', 1.3, 52.63],
  ['Southampton', -1.4, 50.9], ['Exeter', -3.53, 50.72], ['Plymouth', -4.14, 50.37], ['Canterbury', 1.08, 51.28],
  ['Oxford', -1.26, 51.75], ['Cambridge', 0.12, 52.2], ['Lincoln', -0.54, 53.23], ['Nottingham', -1.15, 52.95],
  ['Chester', -2.89, 53.19], ['Carlisle', -2.93, 54.89], ['Newcastle', -1.61, 54.97], ['Durham', -1.57, 54.78],
  ['Lancaster', -2.8, 54.05], ['Gloucester', -2.24, 51.86], ['Leicester', -1.13, 52.63], ['Coventry', -1.51, 52.41],
  ['Shrewsbury', -2.75, 52.71], ['Cardiff', -3.18, 51.48], ['Swansea', -3.94, 51.62], ['Caernarfon', -4.27, 53.14],
  ['Aberystwyth', -4.08, 52.41], ['Truro', -5.05, 50.26], ['Edinburgh', -3.19, 55.95], ['Glasgow', -4.25, 55.86],
  ['Aberdeen', -2.1, 57.15], ['Inverness', -4.22, 57.48], ['Perth', -3.43, 56.4], ['Stirling', -3.94, 56.12],
  ['Dundee', -2.97, 56.46], ['Dumfries', -3.6, 55.07], ['Fort William', -5.1, 56.82], ['Thurso', -3.52, 58.59],
  ['Dublin', -6.26, 53.35], ['Cork', -8.47, 51.9], ['Galway', -9.05, 53.27], ['Limerick', -8.63, 52.66],
  ['Waterford', -7.11, 52.26], ['Belfast', -5.93, 54.6], ['Derry', -7.31, 55.0], ['Sligo', -8.47, 54.27],
  ['Kilkenny', -7.25, 52.65], ['Armagh', -6.65, 54.35], ['Tralee', -9.7, 52.27], ['Stornoway', -6.39, 58.21],
  ['Kirkwall', -2.96, 58.98], ['Douglas', -4.48, 54.15], ['Portree', -6.19, 57.41],
  // France
  ['Paris', 2.35, 48.86], ['Lyon', 4.84, 45.76], ['Marseille', 5.37, 43.3], ['Bordeaux', -0.58, 44.84],
  ['Toulouse', 1.44, 43.6], ['Nantes', -1.55, 47.22], ['Rouen', 1.1, 49.44], ['Orléans', 1.91, 47.9],
  ['Reims', 4.03, 49.26], ['Dijon', 5.04, 47.32], ['Rennes', -1.68, 48.11], ['Brest', -4.49, 48.39],
  ['Calais', 1.86, 50.95], ['Amiens', 2.3, 49.89], ['Lille', 3.06, 50.63], ['Metz', 6.18, 49.12],
  ['Strasbourg', 7.75, 48.58], ['Nancy', 6.18, 48.69], ['Besançon', 6.02, 47.24], ['Grenoble', 5.72, 45.19],
  ['Avignon', 4.8, 43.95], ['Montpellier', 3.88, 43.61], ['Narbonne', 3.0, 43.18], ['Perpignan', 2.9, 42.7],
  ['Limoges', 1.26, 45.83], ['Clermont', 3.08, 45.78], ['Poitiers', 0.34, 46.58], ['Tours', 0.69, 47.39],
  ['La Rochelle', -1.15, 46.16], ['Bayonne', -1.47, 43.49], ['Caen', -0.37, 49.18], ['Le Mans', 0.2, 48.0],
  ['Bourges', 2.4, 47.08], ['Troyes', 4.07, 48.3], ['Nice', 7.26, 43.7], ['Toulon', 5.93, 43.12],
  ['Cherbourg', -1.62, 49.64], ['Angers', -0.55, 47.47], ['Périgueux', 0.72, 45.18], ['Rodez', 2.57, 44.35],
  ['Nevers', 3.16, 46.99], ['Chartres', 1.49, 48.45], ['Le Puy', 3.88, 45.04], ['Pau', -0.37, 43.3],
  ['Ajaccio', 8.74, 41.92], ['Bastia', 9.45, 42.7], ['Quimper', -4.1, 48.0], ['Auxerre', 3.57, 47.8],
  // Low Countries
  ['Brussels', 4.35, 50.85], ['Bruges', 3.22, 51.21], ['Ghent', 3.72, 51.05], ['Antwerp', 4.4, 51.22],
  ['Amsterdam', 4.9, 52.37], ['Utrecht', 5.12, 52.09], ['Rotterdam', 4.48, 51.92], ['Groningen', 6.57, 53.22],
  ['Liège', 5.57, 50.63], ['Luxembourg', 6.13, 49.61], ['Namur', 4.87, 50.47], ['Maastricht', 5.69, 50.85],
  ['Leeuwarden', 5.8, 53.2], ['Zwolle', 6.1, 52.5],
  // Germany & Poland
  ['Hamburg', 9.99, 53.55], ['Lübeck', 10.69, 53.87], ['Bremen', 8.8, 53.08], ['Berlin', 13.4, 52.52],
  ['Cologne', 6.96, 50.94], ['Aachen', 6.08, 50.78], ['Frankfurt', 8.68, 50.11], ['Mainz', 8.27, 50.0],
  ['Trier', 6.64, 49.75], ['Nuremberg', 11.08, 49.45], ['Munich', 11.58, 48.14], ['Augsburg', 10.9, 48.37],
  ['Regensburg', 12.1, 49.01], ['Ulm', 9.99, 48.4], ['Stuttgart', 9.18, 48.78], ['Freiburg', 7.85, 47.99],
  ['Heidelberg', 8.67, 49.4], ['Würzburg', 9.93, 49.79], ['Erfurt', 11.03, 50.98], ['Leipzig', 12.37, 51.34],
  ['Dresden', 13.74, 51.05], ['Magdeburg', 11.63, 52.13], ['Hanover', 9.73, 52.37], ['Brunswick', 10.52, 52.27],
  ['Münster', 7.63, 51.96], ['Kassel', 9.48, 51.31], ['Rostock', 12.1, 54.09], ['Stralsund', 13.09, 54.31],
  ['Stettin', 14.55, 53.43], ['Kiel', 10.13, 54.32], ['Schleswig', 9.57, 54.52], ['Osnabrück', 8.05, 52.28],
  ['Dortmund', 7.47, 51.51], ['Passau', 13.43, 48.57], ['Bamberg', 10.89, 49.89], ['Brandenburg', 12.55, 52.41],
  ['Wittenberg', 12.65, 51.87], ['Görlitz', 14.99, 51.15], ['Breslau', 17.04, 51.11], ['Posen', 16.93, 52.41],
  ['Danzig', 18.65, 54.35], ['Thorn', 18.6, 53.01], ['Marienburg', 19.03, 54.04], ['Kolberg', 15.58, 54.18],
  ['Kraków', 19.94, 50.06], ['Oppeln', 17.92, 50.67], ['Kalisz', 18.08, 51.76], ['Gniezno', 17.6, 52.53],
  ['Frankfurt an der Oder', 14.55, 52.35], ['Lüneburg', 10.41, 53.25], ['Goslar', 10.43, 51.91],
  // Central Europe
  ['Vienna', 16.37, 48.21], ['Prague', 14.42, 50.08], ['Brno', 16.61, 49.2], ['Olomouc', 17.25, 49.59],
  ['Linz', 14.29, 48.31], ['Salzburg', 13.05, 47.8], ['Innsbruck', 11.39, 47.27], ['Graz', 15.44, 47.07],
  ['Klagenfurt', 14.31, 46.62], ['Pilsen', 13.38, 49.75], ['Budweis', 14.47, 48.97], ['Buda', 19.04, 47.5],
  ['Pressburg', 17.11, 48.15], ['Győr', 17.63, 47.69], ['Pécs', 18.23, 46.07], ['Zagreb', 15.98, 45.81],
  ['Ljubljana', 14.5, 46.05], ['Esztergom', 18.74, 47.79], ['Szeged', 20.14, 46.25], ['Kutná Hora', 15.27, 49.95],
  ['Bern', 7.45, 46.95], ['Zürich', 8.54, 47.37], ['Geneva', 6.14, 46.2], ['Basel', 7.59, 47.56],
  ['Lucerne', 8.31, 47.05], ['Chur', 9.53, 46.85],
  // Italy
  ['Venice', 12.33, 45.44], ['Milan', 9.19, 45.46], ['Genoa', 8.93, 44.41], ['Turin', 7.69, 45.07],
  ['Florence', 11.25, 43.77], ['Pisa', 10.4, 43.72], ['Siena', 11.33, 43.32], ['Rome', 12.5, 41.9],
  ['Naples', 14.27, 40.85], ['Bologna', 11.34, 44.49], ['Verona', 10.99, 45.44], ['Padua', 11.88, 45.41],
  ['Trento', 11.12, 46.07], ['Bergamo', 9.67, 45.7], ['Brescia', 10.21, 45.54], ['Mantua', 10.79, 45.16],
  ['Ferrara', 11.62, 44.84], ['Ravenna', 12.2, 44.42], ['Parma', 10.33, 44.8], ['Modena', 10.93, 44.65],
  ['Ancona', 13.52, 43.62], ['Perugia', 12.39, 43.11], ['Pescara', 14.21, 42.46], ["L'Aquila", 13.4, 42.35],
  ['Bari', 16.87, 41.12], ['Taranto', 17.24, 40.47], ['Brindisi', 17.94, 40.63], ['Lecce', 18.17, 40.35],
  ['Foggia', 15.54, 41.46], ['Salerno', 14.77, 40.68], ['Cosenza', 16.25, 39.3], ['Reggio', 15.65, 38.11],
  ['Palermo', 13.36, 38.12], ['Messina', 15.55, 38.19], ['Catania', 15.09, 37.5], ['Syracuse', 15.29, 37.08],
  ['Agrigento', 13.58, 37.31], ['Trapani', 12.51, 38.02], ['Cagliari', 9.11, 39.22], ['Sassari', 8.56, 40.73],
  ['Oristano', 8.59, 39.9], ['Olbia', 9.5, 40.92], ['Trieste', 13.77, 45.65], ['Udine', 13.23, 46.06],
  ['Aosta', 7.32, 45.74], ['Livorno', 10.31, 43.55], ['Lucca', 10.5, 43.84], ['Viterbo', 12.1, 42.42],
  ['Gaeta', 13.57, 41.21], ['Benevento', 14.78, 41.13], ['Potenza', 15.8, 40.64], ['Catanzaro', 16.59, 38.9],
  ['Spoleto', 12.74, 42.73], ['Rimini', 12.57, 44.06], ['Como', 9.08, 45.81], ['Pavia', 9.16, 45.19],
  ['Asti', 8.21, 44.9], ['Valletta', 14.51, 35.9],
  // Balkans
  ['Ragusa', 18.09, 42.65], ['Split', 16.44, 43.51], ['Zara', 15.23, 44.12], ['Fiume', 14.44, 45.33],
  ['Pola', 13.85, 44.87], ['Sarajevo', 18.41, 43.86], ['Kotor', 18.77, 42.42], ['Durazzo', 19.45, 41.32],
  ['Scutari', 19.51, 42.07], ['Valona', 19.49, 40.47], ['Banja Luka', 17.19, 44.77], ['Šibenik', 15.89, 43.73],
  ['Mostar', 17.81, 43.34], ['Osijek', 18.69, 45.55], ['Belgrade', 20.46, 44.82], ['Jajce', 17.27, 44.34],
  ['Corfu', 19.92, 39.62],
  // Iberia
  ['Toledo', -4.02, 39.86], ['Madrid', -3.7, 40.42], ['Lisbon', -9.14, 38.72], ['Porto', -8.61, 41.15],
  ['Coimbra', -8.43, 40.21], ['Braga', -8.43, 41.55], ['Évora', -7.91, 38.57], ['Faro', -7.93, 37.02],
  ['Seville', -5.98, 37.39], ['Córdoba', -4.78, 37.89], ['Granada', -3.6, 37.18], ['Málaga', -4.42, 36.72],
  ['Cádiz', -6.29, 36.53], ['Almería', -2.46, 36.84], ['Murcia', -1.13, 37.99], ['Cartagena', -0.99, 37.6],
  ['Valencia', -0.38, 39.47], ['Alicante', -0.49, 38.35], ['Barcelona', 2.17, 41.39], ['Tarragona', 1.25, 41.12],
  ['Lleida', 0.62, 41.62], ['Zaragoza', -0.88, 41.65], ['Huesca', -0.41, 42.14], ['Pamplona', -1.64, 42.81],
  ['Burgos', -3.7, 42.34], ['Valladolid', -4.72, 41.65], ['León', -5.57, 42.6], ['Oviedo', -5.85, 43.36],
  ['Santiago', -8.54, 42.88], ['A Coruña', -8.41, 43.36], ['Salamanca', -5.66, 40.97], ['Cáceres', -6.37, 39.47],
  ['Badajoz', -6.97, 38.88], ['Mérida', -6.34, 38.92], ['Ciudad Real', -3.93, 38.99], ['Cuenca', -2.13, 40.07],
  ['Teruel', -1.1, 40.34], ['Soria', -2.46, 41.76], ['Bilbao', -2.93, 43.26], ['San Sebastián', -1.98, 43.32],
  ['Santander', -3.8, 43.46], ['Jaén', -3.79, 37.77], ['Huelva', -6.95, 37.26], ['Albacete', -1.86, 38.99],
  ['Palma', 2.65, 39.57], ['Girona', 2.82, 41.98], ['Lugo', -7.56, 43.01], ['Zamora', -5.74, 41.5],
  ['Segovia', -4.12, 40.95], ['Guadalajara', -3.17, 40.63], ['Castellón', -0.04, 39.99], ['Ourense', -7.86, 42.34],
  ['Guarda', -7.27, 40.54], ['Beja', -7.86, 38.01], ['Leiria', -8.8, 39.74], ['Santarém', -8.68, 39.24],
  ['Bragança', -6.76, 41.81], ['Viseu', -7.91, 40.66], ['Logroño', -2.45, 42.47], ['Mahón', 4.27, 39.89],
  ['Ibiza', 1.43, 38.91], ['Gibraltar', -5.35, 36.14],
  // North Africa
  ['Tunis', 10.18, 36.8], ['Algiers', 3.06, 36.75], ['Tangier', -5.8, 35.77], ['Ceuta', -5.32, 35.89],
  ['Oran', -0.64, 35.7], ['Bougie', 5.08, 36.75], ['Constantine', 6.61, 36.36], ['Bône', 7.76, 36.9],
  ['Bizerte', 9.87, 37.27], ['Sousse', 10.64, 35.83], ['Kairouan', 10.1, 35.68], ['Tlemcen', -1.32, 35.0],
  ['Tétouan', -5.37, 35.57], ['Melilla', -2.94, 35.29], ['Médéa', 2.75, 36.26], ['Sétif', 5.41, 36.19],
  ['Le Kef', 8.71, 36.18], ['Mostaganem', 0.09, 35.93], ['Chlef', 1.33, 36.16],
  // Scandinavia
  ['Copenhagen', 12.57, 55.68], ['Roskilde', 12.08, 55.64], ['Odense', 10.39, 55.4], ['Aarhus', 10.2, 56.16],
  ['Aalborg', 9.92, 57.05], ['Ribe', 8.76, 55.33], ['Viborg', 9.4, 56.45], ['Lund', 13.19, 55.7],
  ['Kalmar', 16.36, 56.66], ['Stockholm', 18.07, 59.33], ['Uppsala', 17.64, 59.86], ['Oslo', 10.75, 59.91],
  ['Bergen', 5.32, 60.39], ['Stavanger', 5.73, 58.97], ['Tønsberg', 10.41, 59.27], ['Kristiansand', 7.99, 58.15],
  ['Gothenburg', 11.97, 57.71], ['Jönköping', 14.16, 57.78], ['Linköping', 15.62, 58.41], ['Visby', 18.3, 57.64],
  ['Örebro', 15.21, 59.27], ['Västerås', 16.54, 59.61], ['Nyköping', 17.0, 58.75], ['Halmstad', 12.86, 56.67],
  ['Karlskrona', 15.59, 56.16], ['Växjö', 14.81, 56.88], ['Skara', 13.44, 58.39], ['Karlstad', 13.5, 59.38],
  ['Norrköping', 16.19, 58.59], ['Arendal', 8.77, 58.46], ['Skien', 9.61, 59.21], ['Haugesund', 5.27, 59.41],
  ['Helsingborg', 12.69, 56.05], ['Rønne', 14.7, 55.1], ['Nakskov', 11.13, 54.83],
];

/**
 * What the towns of the gazetteer were called in antiquity, where they
 * existed: the names a classical game gives new cities (see Game.cityNameFor).
 */
const ANCIENT_NAMES: Record<string, string> = {
  // British Isles
  London: 'Londinium', York: 'Eboracum', Bristol: 'Abona', Southampton: 'Clausentum', Exeter: 'Isca Dumnoniorum',
  Canterbury: 'Durovernum', Cambridge: 'Duroliponte', Lincoln: 'Lindum', Nottingham: 'Margidunum', Chester: 'Deva',
  Carlisle: 'Luguvalium', Newcastle: 'Pons Aelius', Gloucester: 'Glevum', Leicester: 'Ratae', Shrewsbury: 'Viroconium',
  Swansea: 'Leucarum', Caernarfon: 'Segontium', Aberdeen: 'Devana', Perth: 'Bertha', Dublin: 'Eblana', Armagh: 'Emain Macha',
  // Gaul
  Paris: 'Lutetia', Lyon: 'Lugdunum', Marseille: 'Massalia', Bordeaux: 'Burdigala', Toulouse: 'Tolosa', Nantes: 'Condevincum',
  Rouen: 'Rotomagus', Orléans: 'Cenabum', Reims: 'Durocortorum', Dijon: 'Divio', Rennes: 'Condate', Brest: 'Gesoscribate',
  Calais: 'Gesoriacum', Amiens: 'Samarobriva', Metz: 'Divodurum', Strasbourg: 'Argentoratum', Besançon: 'Vesontio',
  Grenoble: 'Cularo', Avignon: 'Avennio', Montpellier: 'Lattara', Narbonne: 'Narbo', Perpignan: 'Ruscino', Limoges: 'Augustoritum',
  Clermont: 'Augustonemetum', Poitiers: 'Lemonum', Tours: 'Caesarodunum', Bayonne: 'Lapurdum', 'Le Mans': 'Vindinum',
  Bourges: 'Avaricum', Troyes: 'Augustobona', Nice: 'Nikaia', Toulon: 'Telo Martius', Cherbourg: 'Coriallum', Angers: 'Juliomagus',
  Périgueux: 'Vesunna', Rodez: 'Segodunum', Nevers: 'Noviodunum', Chartres: 'Autricum', 'Le Puy': 'Anicium', Pau: 'Beneharnum',
  Ajaccio: 'Adiacium', Bastia: 'Mariana', Auxerre: 'Autessiodurum',
  // Low Countries, Germany, the Alps and the Danube
  Utrecht: 'Traiectum', Maastricht: 'Mosae Traiectum', Cologne: 'Colonia Agrippina', Aachen: 'Aquae Granni', Frankfurt: 'Nida',
  Mainz: 'Mogontiacum', Trier: 'Augusta Treverorum', Augsburg: 'Augusta Vindelicorum', Regensburg: 'Castra Regina',
  Heidelberg: 'Lopodunum', Passau: 'Batavis', Kalisz: 'Calisia', Vienna: 'Vindobona', Linz: 'Lentia', Salzburg: 'Iuvavum',
  Innsbruck: 'Veldidena', Graz: 'Flavia Solva', Klagenfurt: 'Virunum', Buda: 'Aquincum', Pressburg: 'Gerulata', Győr: 'Arrabona',
  Pécs: 'Sopianae', Zagreb: 'Andautonia', Ljubljana: 'Emona', Esztergom: 'Solva', Szeged: 'Partiscum', Zürich: 'Turicum',
  Geneva: 'Genava', Basel: 'Augusta Raurica', Chur: 'Curia',
  // Italy and the Adriatic
  Venice: 'Altinum', Milan: 'Mediolanum', Genoa: 'Genua', Turin: 'Augusta Taurinorum', Florence: 'Florentia', Pisa: 'Pisae',
  Siena: 'Saena', Naples: 'Neapolis', Bologna: 'Felsina', Verona: 'Verona', Padua: 'Patavium', Trento: 'Tridentum',
  Bergamo: 'Bergomum', Brescia: 'Brixia', Mantua: 'Mantua', Ravenna: 'Ravenna', Parma: 'Parma', Modena: 'Mutina',
  Ancona: 'Ancona', Perugia: 'Perusia', Pescara: 'Aternum', Bari: 'Barium', Taranto: 'Tarentum', Brindisi: 'Brundisium',
  Lecce: 'Lupiae', Foggia: 'Arpi', Salerno: 'Salernum', Cosenza: 'Consentia', Reggio: 'Rhegium', Palermo: 'Panormus',
  Messina: 'Messana', Catania: 'Catana', Agrigento: 'Akragas', Trapani: 'Drepanum', Cagliari: 'Caralis',
  Sassari: 'Turris Libisonis', Oristano: 'Tharros', Olbia: 'Olbia', Trieste: 'Tergeste', Udine: 'Aquileia',
  Aosta: 'Augusta Praetoria', Lucca: 'Luca', Viterbo: 'Tarquinii', Gaeta: 'Caieta', Benevento: 'Beneventum', Potenza: 'Potentia',
  Catanzaro: 'Scylletium', Spoleto: 'Spoletium', Rimini: 'Ariminum', Como: 'Comum', Pavia: 'Ticinum', Asti: 'Hasta',
  Valletta: 'Melite', Ragusa: 'Epidaurum', Split: 'Salona', Zara: 'Iader', Fiume: 'Tarsatica', Pola: 'Pola', Kotor: 'Acruvium',
  Durazzo: 'Epidamnos', Valona: 'Aulon', Osijek: 'Mursa', Belgrade: 'Singidunum', Corfu: 'Corcyra',
  // Iberia
  Toledo: 'Toletum', Madrid: 'Complutum', Lisbon: 'Olisipo', Porto: 'Portus Cale', Coimbra: 'Aeminium', Braga: 'Bracara',
  Évora: 'Ebora', Faro: 'Ossonoba', Seville: 'Hispalis', Córdoba: 'Corduba', Granada: 'Iliberis', Málaga: 'Malaca',
  Cádiz: 'Gadir', Almería: 'Baria', Cartagena: 'Qart Hadasht', Valencia: 'Valentia', Alicante: 'Lucentum', Barcelona: 'Barcino',
  Tarragona: 'Tarraco', Lleida: 'Ilerda', Zaragoza: 'Salduie', Huesca: 'Osca', Pamplona: 'Pompaelo', León: 'Legio',
  'A Coruña': 'Brigantium', Salamanca: 'Salmantica', Cáceres: 'Norba', Mérida: 'Emerita Augusta', Cuenca: 'Segobriga',
  'San Sebastián': 'Oiasso', Jaén: 'Castulo', Huelva: 'Onoba', Palma: 'Palma', Girona: 'Gerunda', Lugo: 'Lucus Augusti',
  Segovia: 'Segovia', Beja: 'Pax Julia', Santarém: 'Scallabis', Mahón: 'Mago', Ibiza: 'Ebusus', Gibraltar: 'Calpe',
  // North Africa
  Tunis: 'Tunes', Algiers: 'Icosium', Tangier: 'Tingis', Ceuta: 'Septem', Oran: 'Portus Magnus', Bougie: 'Saldae',
  Constantine: 'Cirta', Bône: 'Hippo Regius', Bizerte: 'Hippo Diarrhytus', Sousse: 'Hadrumetum', Tlemcen: 'Pomaria',
  Tétouan: 'Tamuda', Melilla: 'Rusadir', Sétif: 'Sitifis', 'Le Kef': 'Sicca Veneria',
};

/** Ancient places with no town of the gazetteer nearby. */
const ANCIENT_SITES: ReadonlyArray<readonly [string, number, number]> = [
  ['Alesia', 4.5, 47.54], ['Bibracte', 4.03, 46.92], ['Gergovia', 3.12, 45.71], ['Vienna Allobrogum', 4.87, 45.53],
  ['Arelate', 4.63, 43.68], ['Nemausus', 4.36, 43.84], ['Aquae Sextiae', 5.45, 43.53], ['Lugdunum Convenarum', 0.56, 43.03],
  ['Atuatuca', 5.46, 50.78], ['Noviomagus', 5.86, 51.84], ['Turnacum', 3.39, 50.6], ['Bagacum', 3.79, 50.3],
  ['Lugdunum Batavorum', 4.49, 52.16], ['Aliso', 7.18, 51.74], ['Arae Flaviae', 8.62, 48.17], ['Sumelocenna', 8.93, 48.48],
  ['Cambodunum', 10.31, 47.73], ['Brigantium Raetiae', 9.75, 47.5], ['Lauriacum', 14.47, 48.22], ['Ovilava', 14.03, 48.16],
  ['Carnuntum', 16.86, 48.11], ['Savaria', 16.62, 47.23], ['Scarbantia', 16.59, 47.68], ['Poetovio', 15.87, 46.42],
  ['Celeia', 15.26, 46.23], ['Sirmium', 19.61, 44.97], ['Brigetio', 18.15, 47.76], ['Emporion', 3.12, 42.13],
  ['Italica', -6.04, 37.44], ['Numantia', -2.44, 41.81], ['Asturica', -6.06, 42.46], ['Clunia', -3.37, 41.79],
  ['Caesaraugusta', -0.88, 41.63], ['Utica', 10.06, 37.06], ['Iol', 2.19, 36.61], ['Thugga', 9.22, 36.42],
  ['Zama', 9.45, 36.3], ['Dún Ailinne', -6.76, 53.05], ['Cruachan', -8.3, 53.8], ['Dunadd', -5.48, 56.08],
  ['Burghead', -3.49, 57.7], ['Camulodunum', 0.9, 51.89], ['Calleva', -1.09, 51.36], ['Corinium', -1.97, 51.72],
  ['Venta Belgarum', -1.31, 51.06], ['Durnovaria', -2.44, 50.71], ['Gudme', 10.7, 55.15], ['Uppåkra', 13.17, 55.67],
  ['Helgö', 17.38, 59.33], ['Himlingøje', 12.07, 55.38], ['Ostia', 12.29, 41.76], ['Capua', 14.25, 41.08],
  ['Paestum', 15.0, 40.42], ['Veii', 12.39, 42.02], ['Selinus', 12.82, 37.58], ['Segesta', 12.84, 37.94],
];

/** Town names for a classical game, at the places of the gazetteer. */
export const ANCIENT_GAZETTEER: ReadonlyArray<readonly [string, number, number]> = [
  ...GAZETTEER.filter(([name]) => ANCIENT_NAMES[name]).map(([name, lon, lat]) => [ANCIENT_NAMES[name], lon, lat] as const),
  ...ANCIENT_SITES,
];
