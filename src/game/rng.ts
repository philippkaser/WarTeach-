// Deterministic, seedable RNG (mulberry32). The generator state lives inside
// GameState so every client that applies the same actions rolls the same dice.

export interface RngHolder {
  rng: number;
}

export function nextRandom(s: RngHolder): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function d6(s: RngHolder): number {
  return 1 + Math.floor(nextRandom(s) * 6);
}

export function d3(s: RngHolder): number {
  return 1 + Math.floor(nextRandom(s) * 3);
}

interface ParsedExpr {
  count: number; // number of dice
  sides: number; // 0 = no dice
  bonus: number;
}

const cache = new Map<string, ParsedExpr>();

export function parseExpr(expr: string): ParsedExpr {
  const hit = cache.get(expr);
  if (hit) return hit;
  const m = /^\s*(\d*)\s*[dD]\s*(\d+)\s*(?:\+\s*(\d+))?\s*$/.exec(expr);
  let out: ParsedExpr;
  if (m) {
    out = { count: m[1] ? parseInt(m[1], 10) : 1, sides: parseInt(m[2], 10), bonus: m[3] ? parseInt(m[3], 10) : 0 };
  } else {
    out = { count: 0, sides: 0, bonus: parseInt(expr, 10) || 0 };
  }
  cache.set(expr, out);
  return out;
}

export function isRandomExpr(expr: string): boolean {
  return parseExpr(expr).sides > 0;
}

/** Roll a dice expression. Returns the total and the individual die faces. */
export function rollExpr(s: RngHolder, expr: string): { total: number; faces: number[] } {
  const p = parseExpr(expr);
  const faces: number[] = [];
  let total = p.bonus;
  for (let i = 0; i < p.count; i++) {
    const f = 1 + Math.floor(nextRandom(s) * p.sides);
    faces.push(f);
    total += f;
  }
  return { total, faces };
}

export function exprAverage(expr: string): number {
  const p = parseExpr(expr);
  return p.count * ((p.sides + 1) / 2) + p.bonus;
}

export function seedFromString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
