import type { Objective, TerrainPiece } from '../types';

export interface MapDef {
  id: string;
  name: string;
  desc: string;
  board: { w: number; h: number };
  deployDepth: number;
  terrain: TerrainPiece[];
  objectives: Objective[];
}

const W = 44;
const H = 30;

type P = Omit<TerrainPiece, 'id'>;

/** Builds a point-symmetric battlefield (rotated 180° around the centre) so both sides are fair. */
function symmetric(prefix: string, half: P[]): TerrainPiece[] {
  const out: TerrainPiece[] = [];
  half.forEach((p, i) => {
    out.push({ ...p, id: `${prefix}-${i}a` });
    out.push({ ...p, id: `${prefix}-${i}b`, x: W - p.x, y: H - p.y });
  });
  return out;
}

const STANDARD_OBJECTIVES: Objective[] = [
  { id: 'obj-c', label: 'Ⅰ', x: 22, y: 15 },
  { id: 'obj-w', label: 'Ⅱ', x: 8, y: 15 },
  { id: 'obj-e', label: 'Ⅲ', x: 36, y: 15 },
  { id: 'obj-s', label: 'Ⅳ', x: 22, y: 4.5 },
  { id: 'obj-n', label: 'Ⅴ', x: 22, y: 25.5 },
];

export const MAPS: Record<string, MapDef> = {
  ashfall: {
    id: 'ashfall',
    name: 'Ashfall Crossing',
    desc: 'A scorched highway junction. Open firing lanes down the flanks, ruins in the middle.',
    board: { w: W, h: H },
    deployDepth: 8,
    terrain: symmetric('af', [
      { kind: 'ruin', x: 12.5, y: 10.5, w: 6.5, h: 4, rot: 0, height: 4.5 },
      { kind: 'ruin', x: 31, y: 9, w: 5, h: 3.5, rot: 0.35, height: 3.5 },
      { kind: 'rocks', x: 22, y: 10.6, w: 3.6, h: 2.4, rot: 0.2, height: 2.4 },
      { kind: 'barricade', x: 5, y: 11, w: 4.5, h: 0.7, rot: 0, height: 1 },
      { kind: 'crater', x: 17.2, y: 16, w: 3.2, h: 3.2, rot: 0, height: 0.3 },
      { kind: 'barricade', x: 37.5, y: 13.2, w: 3.5, h: 0.7, rot: 1.2, height: 1 },
    ]),
    objectives: STANDARD_OBJECTIVES,
  },
  spires: {
    id: 'spires',
    name: 'Broken Spires',
    desc: 'The bones of a hive-city. Dense ruins block sight lines — a brawler\'s paradise.',
    board: { w: W, h: H },
    deployDepth: 8,
    terrain: symmetric('sp', [
      { kind: 'ruin', x: 10, y: 9.5, w: 5, h: 5, rot: 0, height: 5.5 },
      { kind: 'ruin', x: 20, y: 12, w: 4.4, h: 3, rot: 0.6, height: 4.5 },
      { kind: 'ruin', x: 33, y: 10.5, w: 6, h: 3, rot: 0, height: 3.5 },
      { kind: 'barricade', x: 26, y: 7.2, w: 4, h: 0.7, rot: 0, height: 1 },
      { kind: 'rocks', x: 5.5, y: 18, w: 3, h: 2.5, rot: 0.4, height: 2.4 },
      { kind: 'crater', x: 15, y: 17, w: 3, h: 3, rot: 0, height: 0.3 },
    ]),
    objectives: STANDARD_OBJECTIVES,
  },
  proving: {
    id: 'proving',
    name: 'The Proving Grounds',
    desc: 'The academy training field. Used by the tutorial.',
    board: { w: W, h: H },
    deployDepth: 8,
    terrain: [
      { id: 'pg-ruin1', kind: 'ruin', x: 14, y: 12.5, w: 5.5, h: 3.5, rot: 0, height: 4 },
      { id: 'pg-ruin2', kind: 'ruin', x: 32, y: 18.5, w: 5, h: 4, rot: 0.15, height: 4.5 },
      { id: 'pg-rocks', kind: 'rocks', x: 25, y: 20.5, w: 4, h: 2.6, rot: -0.2, height: 2.6 },
      { id: 'pg-bar1', kind: 'barricade', x: 22, y: 9.5, w: 4.5, h: 0.7, rot: 0, height: 1 },
      { id: 'pg-crater', kind: 'crater', x: 6.5, y: 20, w: 3, h: 3, rot: 0, height: 0.3 },
      { id: 'pg-bar2', kind: 'barricade', x: 38, y: 10.5, w: 3.5, h: 0.7, rot: 0.9, height: 1 },
    ],
    objectives: [
      { id: 'obj-c', label: 'Ⅰ', x: 22, y: 15 },
      { id: 'obj-w', label: 'Ⅱ', x: 10.5, y: 12 },
      { id: 'obj-e', label: 'Ⅲ', x: 36, y: 15 },
      { id: 'obj-s', label: 'Ⅳ', x: 22, y: 4.5 },
      { id: 'obj-n', label: 'Ⅴ', x: 22, y: 25.5 },
    ],
  },
};

export const PLAYABLE_MAPS = ['ashfall', 'spires'];
