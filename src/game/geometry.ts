import type { TerrainPiece } from './types';

export interface Vec2 {
  x: number;
  y: number;
}

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

const formationCache = new Map<string, Vec2[]>();

/** Hex-packed formation offsets for n models with the given base radius. */
export function formationOffsets(n: number, baseR: number): Vec2[] {
  const key = `${n}:${baseR}`;
  const hit = formationCache.get(key);
  if (hit) return hit;
  if (n <= 1) {
    const one = [{ x: 0, y: 0 }];
    formationCache.set(key, one);
    return one;
  }
  const s = baseR * 2 + 0.3;
  const pts: Vec2[] = [];
  for (let j = -6; j <= 6; j++) {
    for (let i = -6; i <= 6; i++) {
      pts.push({ x: i * s + (Math.abs(j) % 2) * (s / 2), y: j * s * 0.866 });
    }
  }
  // Greedily grow the most compact blob: each new model goes to the free lattice
  // point closest to the current centroid (keeps the footprint circle small).
  const chosen: Vec2[] = [{ x: 0, y: 0 }];
  const free = pts.filter((p) => Math.abs(p.x) > 1e-9 || Math.abs(p.y) > 1e-9);
  while (chosen.length < n) {
    const cx = chosen.reduce((a, p) => a + p.x, 0) / chosen.length;
    const cy = chosen.reduce((a, p) => a + p.y, 0) / chosen.length;
    let bi = 0;
    let bd = Infinity;
    free.forEach((p, i) => {
      // Slight preference for spreading sideways (a firing line) over depth.
      const d = Math.hypot((p.x - cx) * 0.95, (p.y - cy) * 1.05);
      if (d < bd - 1e-6) {
        bd = d;
        bi = i;
      }
    });
    chosen.push(free.splice(bi, 1)[0]);
  }
  const cx = chosen.reduce((a, p) => a + p.x, 0) / n;
  const cy = chosen.reduce((a, p) => a + p.y, 0) / n;
  const out = chosen.map((p) => ({ x: p.x - cx, y: p.y - cy }));
  formationCache.set(key, out);
  return out;
}

export function footprintRadius(n: number, baseR: number): number {
  const offs = formationOffsets(Math.max(1, n), baseR);
  let m = 0;
  for (const o of offs) m = Math.max(m, Math.hypot(o.x, o.y));
  return m + baseR;
}

// --- Oriented rectangles (terrain) ------------------------------------------

export function toLocal(p: Vec2, t: TerrainPiece): Vec2 {
  const dx = p.x - t.x;
  const dy = p.y - t.y;
  const c = Math.cos(-t.rot);
  const s = Math.sin(-t.rot);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function pointInPiece(p: Vec2, t: TerrainPiece, inflate = 0): boolean {
  const l = toLocal(p, t);
  return Math.abs(l.x) <= t.w / 2 + inflate && Math.abs(l.y) <= t.h / 2 + inflate;
}

/** Does a circle overlap the rectangle? */
export function circleOverlapsPiece(c: Vec2, r: number, t: TerrainPiece): boolean {
  const l = toLocal(c, t);
  const hx = t.w / 2;
  const hy = t.h / 2;
  const qx = Math.max(-hx, Math.min(hx, l.x));
  const qy = Math.max(-hy, Math.min(hy, l.y));
  return Math.hypot(l.x - qx, l.y - qy) < r;
}

/** Segment vs axis-aligned box (in the piece's local frame) using the slab method. */
export function segmentIntersectsPiece(a: Vec2, b: Vec2, t: TerrainPiece, inflate = 0): boolean {
  const la = toLocal(a, t);
  const lb = toLocal(b, t);
  const hx = t.w / 2 + inflate;
  const hy = t.h / 2 + inflate;
  const dx = lb.x - la.x;
  const dy = lb.y - la.y;
  let tmin = 0;
  let tmax = 1;
  const slab = (p: number, d: number, h: number): boolean => {
    if (Math.abs(d) < 1e-9) return Math.abs(p) <= h;
    let t1 = (-h - p) / d;
    let t2 = (h - p) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    return tmin <= tmax;
  };
  return slab(la.x, dx, hx) && slab(la.y, dy, hy);
}

/** Shortest distance from point p to segment ab. */
export function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-9) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function pieceCorners(t: TerrainPiece): Vec2[] {
  const c = Math.cos(t.rot);
  const s = Math.sin(t.rot);
  const hx = t.w / 2;
  const hy = t.h / 2;
  return [
    [-hx, -hy],
    [hx, -hy],
    [hx, hy],
    [-hx, hy],
  ].map(([x, y]) => ({ x: t.x + x * c - y * s, y: t.y + x * s + y * c }));
}
