import { expectedDamage, meleeWeapons, rangedWeapons } from './combat';
import { dist } from './geometry';
import {
  chargeNeed,
  chargeTargets,
  canFight,
  edgeDist,
  engagedEnemies,
  enemiesOf,
  expectedActor,
  fightEligible,
  getDs,
  hasKeyword,
  isEngaged,
  moveAllowance,
  objectiveControl,
  onBoard,
  other,
  shotInfo,
  stratUsed,
  unitCanCharge,
  unitCanShoot,
  unitR,
  validateMove,
  visibility,
} from './queries';
import type { Action, GameState, PlayerId, UnitState, Weapon } from './types';

const P2D6: number[] = [1, 1, 1, 35 / 36, 33 / 36, 30 / 36, 26 / 36, 21 / 36, 15 / 36, 10 / 36, 6 / 36, 3 / 36, 1 / 36];
export const chargeChance = (need: number, bonus = 0) => {
  const n = need - bonus;
  if (n <= 2) return 1;
  if (n > 12) return 0;
  return P2D6[n];
};

function damageValue(s: GameState, attacker: UnitState, target: UnitState, weapon: Weapon, info?: { attackers: number; halfRange: number; cover: boolean; visible: boolean }): number {
  const ctx = info ?? { attackers: attacker.wounds.length, halfRange: 0, cover: false, visible: true };
  const e = expectedDamage(s, { attacker, target, weapon, ...ctx });
  const tds = getDs(target);
  const perModel = tds.points / target.startModels;
  const remainingPts = perModel * target.wounds.length;
  return Math.min(remainingPts, (e.damage / tds.stats.W) * perModel) + e.slain * perModel * 0.3;
}

function bestMeleeVs(s: GameState, u: UnitState, t: UnitState): { weapon: Weapon | null; value: number } {
  let best: Weapon | null = null;
  let bestV = -1;
  for (const w of meleeWeapons(u)) {
    const v = damageValue(s, { ...u, charged: true }, t, w);
    if (v > bestV) {
      bestV = v;
      best = w;
    }
  }
  return { weapon: best, value: Math.max(0, bestV) };
}

function bestRangedValue(s: GameState, u: UnitState, t: UnitState): number {
  let total = 0;
  for (const w of rangedWeapons(u)) total += damageValue(s, u, t, w, { attackers: u.wounds.length, halfRange: 0, cover: false, visible: true });
  return total;
}

function isMeleeUnit(s: GameState, u: UnitState): boolean {
  const enemies = enemiesOf(s, u);
  if (enemies.length === 0) return false;
  const sample = enemies[0];
  const melee = bestMeleeVs(s, u, sample).value;
  const ranged = bestRangedValue(s, u, sample);
  return melee > ranged * 1.2;
}

function maxRange(u: UnitState): number {
  return rangedWeapons(u).reduce((m, w) => Math.max(m, w.range), 0);
}

// ---------------------------------------------------------------------------

export function aiNextAction(s: GameState, p: PlayerId): Action | null {
  if (expectedActor(s) !== p) return null;
  switch (s.phase) {
    case 'deploy':
      return { type: 'autoDeploy', player: p };
    case 'command':
      return aiCommand(s, p);
    case 'movement':
      return aiMovement(s, p);
    case 'shooting':
      return aiShooting(s, p);
    case 'charge':
      return aiCharge(s, p);
    case 'fight':
      return aiFight(s, p);
    default:
      return null;
  }
}

function aiCommand(s: GameState, p: PlayerId): Action {
  const failed = s.units.find((u) => u.owner === p && onBoard(u) && u.shockFailedThisPhase && u.battleShocked);
  if (failed && s.players[p].cp >= 2 && !stratUsed(s, p, 'holdFast')) return { type: 'holdFast', unitId: failed.id };
  const pending = s.units.find((u) => u.owner === p && onBoard(u) && u.shockTestPending);
  if (pending) return { type: 'shockTest', unitId: pending.id };
  return { type: 'endCommand' };
}

// ---------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------

interface Goal {
  x: number;
  y: number;
  stop: number;
  wantCover: boolean;
}

function chooseGoal(s: GameState, u: UnitState, claimed: Set<string>): Goal {
  const ds = getDs(u);
  const enemies = enemiesOf(s, u);
  const R = unitR(u);
  const control = objectiveControl(s);
  const objs = s.objectives
    .map((o) => ({ o, st: control.find((c) => c.id === o.id)! }))
    .filter(({ o, st }) => st.owner !== u.owner && !claimed.has(o.id) && enemies.every((e) => dist(e, o) > 1.5 || st.oc[u.owner] > 0));
  const nearestEnemy = enemies.slice().sort((a, b) => dist(u, a) - dist(u, b))[0];
  const melee = isMeleeUnit(s, u);
  const obsess = ds.role === 'Battleline' || (ds.role === 'Fast Attack' && !melee);

  if (obsess && objs.length) {
    const target = objs.sort((a, b) => dist(u, a.o) - dist(u, b.o))[0];
    claimed.add(target.o.id);
    return { x: target.o.x, y: target.o.y, stop: 1.2, wantCover: true };
  }
  const enemyNear = nearestEnemy && edgeDist(u, nearestEnemy) < 10;
  if (ds.role === 'Character' && (!melee || !enemyNear)) {
    const friends = s.units.filter((f) => f.owner === u.owner && f.id !== u.id && onBoard(f) && getDs(f).role !== 'Character');
    const buddy = friends.sort((a, b) => dist(u, a) - dist(u, b))[0];
    if (buddy) return { x: buddy.x, y: buddy.y, stop: R + unitR(buddy) + 1.5, wantCover: true };
  }
  if (!nearestEnemy) return { x: u.x, y: u.y, stop: 0, wantCover: true };
  if (melee) {
    // Prefer the target we'd hurt the most that is reasonably close.
    const scored = enemies
      .map((e) => ({ e, v: bestMeleeVs(s, u, e).value / (1 + dist(u, e) / 10) }))
      .sort((a, b) => b.v - a.v);
    const e = scored[0].e;
    return { x: e.x, y: e.y, stop: R + unitR(e) + 1.6, wantCover: false };
  }
  // Ranged unit: hold an objective in our half if nothing to shoot, otherwise close to range.
  const rng = maxRange(u);
  const homeObj = s.objectives
    .filter((o) => (u.owner === 0 ? o.y < s.board.h / 2 : o.y > s.board.h / 2) && !claimed.has(o.id))
    .sort((a, b) => dist(u, a) - dist(u, b))[0];
  const inRangeNow = enemies.some((e) => edgeDist(u, e) <= rng * 0.9);
  if (inRangeNow && homeObj && dist(u, homeObj) < 6) {
    claimed.add(homeObj.id);
    return { x: homeObj.x, y: homeObj.y, stop: 1, wantCover: true };
  }
  return { x: nearestEnemy.x, y: nearestEnemy.y, stop: R + unitR(nearestEnemy) + Math.max(6, rng * 0.75), wantCover: true };
}

function inCoverAt(s: GameState, x: number, y: number): boolean {
  return s.terrain.some((t) => {
    if (t.kind !== 'ruin' && t.kind !== 'crater') return false;
    const dx = x - t.x;
    const dy = y - t.y;
    const c = Math.cos(-t.rot);
    const sn = Math.sin(-t.rot);
    const lx = dx * c - dy * sn;
    const ly = dx * sn + dy * c;
    return Math.abs(lx) <= t.w / 2 && Math.abs(ly) <= t.h / 2;
  });
}

function bestDestination(s: GameState, u: UnitState, goal: Goal, mode: 'normal' | 'advance' | 'fallback'): { x: number; y: number } | null {
  const allowance = moveAllowance(u, mode);
  const toGoal = Math.atan2(goal.y - u.y, goal.x - u.x);
  const cands: { x: number; y: number }[] = [];
  const angles = [0, 0.2, -0.2, 0.45, -0.45, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2, Math.PI];
  for (const a of angles) {
    for (const f of [1, 0.8, 0.6, 0.4, 0.2]) {
      const d = allowance * f;
      cands.push({ x: u.x + Math.cos(toGoal + a) * d, y: u.y + Math.sin(toGoal + a) * d });
    }
  }
  // Exact stop point on the direct line.
  const gd = dist(u, goal);
  const want = Math.max(0, gd - goal.stop);
  if (want > 0 && want <= allowance) cands.push({ x: u.x + Math.cos(toGoal) * want, y: u.y + Math.sin(toGoal) * want });
  let best: { x: number; y: number } | null = null;
  let bestScore = -Infinity;
  const isFallback = mode === 'fallback';
  for (const c of cands) {
    if (!validateMove(s, u, c.x, c.y, mode).ok) continue;
    let score = -Math.abs(dist(c, goal) - goal.stop);
    if (goal.wantCover && inCoverAt(s, c.x, c.y)) score += 1.5;
    if (isFallback) {
      const nearest = Math.min(...enemiesOf(s, u).map((e) => dist(c, e)));
      score = nearest;
    }
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function aiMovement(s: GameState, p: PlayerId): Action {
  const claimed = new Set<string>();
  const mine = s.units.filter((u) => u.owner === p && onBoard(u));
  // Claim objectives already held so others spread out.
  for (const st of objectiveControl(s)) if (st.owner === p) claimed.add(st.id);
  for (const u of mine) {
    if (u.moveDone) continue;
    if (u.moved === 'advance') {
      const goal = chooseGoal(s, u, claimed);
      const dest = bestDestination(s, u, goal, 'advance') ?? { x: u.x, y: u.y };
      return { type: 'move', unitId: u.id, x: dest.x, y: dest.y, mode: 'advance' };
    }
    if (isEngaged(s, u)) {
      const foes = engagedEnemies(s, u);
      const mine = Math.max(0, ...foes.map((e) => bestMeleeVs(s, u, e).value));
      const theirs = foes.reduce((a, e) => a + bestMeleeVs(s, e, u).value, 0);
      const ranged = foes.length ? bestRangedValue(s, u, foes[0]) : 0;
      if (theirs > mine * 1.5 && ranged > mine) {
        const dest = bestDestination(s, u, { x: u.x, y: u.y, stop: 0, wantCover: false }, 'fallback');
        if (dest) return { type: 'move', unitId: u.id, x: dest.x, y: dest.y, mode: 'fallback' };
      }
      return { type: 'stationary', unitId: u.id };
    }
    const goal = chooseGoal(s, u, claimed);
    const remaining = dist(u, goal) - goal.stop;
    const M = getDs(u).stats.M;
    if (remaining < 0.3) return { type: 'stationary', unitId: u.id };
    // Heavy weapons prefer to stay still if they already have a target.
    const heavyish = rangedWeapons(u).some((w) => w.abilities.some((a) => a.kind === 'heavy'));
    if (heavyish && enemiesOf(s, u).some((e) => rangedWeapons(u).some((w) => shotInfoSafe(s, u, e, w)))) {
      return { type: 'stationary', unitId: u.id };
    }
    const melee = isMeleeUnit(s, u);
    const rangedWeaps = rangedWeapons(u);
    const canShootAfterAdvance = rangedWeaps.length === 0 || rangedWeaps.every((w) => w.abilities.some((a) => a.kind === 'assault'));
    const chargeReach = melee && remaining > M && remaining < M + 3.5 && s.round > 0;
    if (remaining > M + 1 && (canShootAfterAdvance || melee) && !chargeReach && !(melee && remaining < M + 12 && getDs(u).abilities.every((a) => a.id !== 'skitter'))) {
      return { type: 'advance', unitId: u.id };
    }
    const dest = bestDestination(s, u, goal, 'normal');
    if (dest) return { type: 'move', unitId: u.id, x: dest.x, y: dest.y, mode: 'normal' };
    return { type: 'stationary', unitId: u.id };
  }
  return { type: 'endPhase' };
}

function shotInfoSafe(s: GameState, u: UnitState, e: UnitState, w: Weapon): boolean {
  const fake = { ...u, moved: 'stationary' as const };
  return shotInfo(s, fake, e, w).ok;
}

// ---------------------------------------------------------------------------
// Shooting
// ---------------------------------------------------------------------------

function aiShooting(s: GameState, p: PlayerId): Action {
  for (const u of s.units) {
    if (u.owner !== p || !onBoard(u) || u.shotDone) continue;
    if (unitCanShoot(s, u)) return { type: 'holdFire', unitId: u.id };
    const enemies = enemiesOf(s, u);
    // Grenades when we have plenty of CP and a juicy target close by.
    if (hasKeyword(u, 'GRENADES') && !u.battleShocked && s.players[p].cp >= 3 && !stratUsed(s, p, 'frag') && u.firedWeapons.length === 0 && !isEngaged(s, u) && u.moved !== 'advance' && u.moved !== 'fallback') {
      const close = enemies.find((e) => edgeDist(u, e) <= 8 && visibility(s, u, e).anyVisible && !engagedEnemies(s, e).some((x) => x.owner === p));
      const weak = rangedWeapons(u).reduce((a, w) => a + (close ? damageValue(s, u, close, w) : 0), 0);
      if (close && weak < 15) return { type: 'grenade', unitId: u.id, targetId: close.id };
    }
    const plan = new Map<string, string[]>();
    let bestTarget: string | null = null;
    let bestTotal = 0;
    for (const w of rangedWeapons(u)) {
      if (u.firedWeapons.includes(w.id)) continue;
      let tBest: string | null = null;
      let vBest = 0;
      for (const e of enemies) {
        const info = shotInfo(s, u, e, w);
        if (!info.ok) continue;
        const v = damageValue(s, u, e, w, info);
        if (v > vBest) {
          vBest = v;
          tBest = e.id;
        }
      }
      if (tBest) {
        plan.set(tBest, [...(plan.get(tBest) ?? []), w.id]);
        if (vBest > bestTotal) {
          bestTotal = vBest;
          bestTarget = tBest;
        }
      }
    }
    if (bestTarget) return { type: 'shoot', unitId: u.id, targetId: bestTarget, weaponIds: plan.get(bestTarget)! };
    return { type: 'holdFire', unitId: u.id };
  }
  return { type: 'endPhase' };
}

// ---------------------------------------------------------------------------
// Charge
// ---------------------------------------------------------------------------

function aiCharge(s: GameState, p: PlayerId): Action {
  let best: { u: UnitState; t: UnitState; score: number } | null = null;
  for (const u of s.units) {
    if (u.owner !== p || !onBoard(u) || unitCanCharge(s, u)) continue;
    if (getDs(u).role === 'Heavy Support') continue;
    const bonus = getDs(u).abilities.some((a) => a.id === 'ferocious') ? 1 : 0;
    for (const t of chargeTargets(s, u)) {
      const chance = chargeChance(chargeNeed(u, t), bonus);
      const mine = bestMeleeVs(s, u, t).value;
      const theirs = bestMeleeVs(s, t, u).value;
      const shoot = bestRangedValue(s, u, t);
      const score = chance * (mine - theirs * 0.5) - shoot * 0.2;
      if (chance >= 0.3 && mine > 8 && score > 4 && (!best || score > best.score)) best = { u, t, score };
    }
  }
  if (best) return { type: 'charge', unitId: best.u.id, targetId: best.t.id };
  // Re-roll a failed charge if it was close.
  if (s.players[p].cp >= 1 && !stratUsed(s, p, 'reroll')) {
    const failed = s.units.find((u) => {
      if (u.owner !== p || !onBoard(u) || !u.chargeAttempted || u.charged || u.chargeRoll == null || u.battleShocked) return false;
      const t = s.units.find((x) => x.id === u.chargeTarget);
      return !!t && onBoard(t) && chargeNeed(u, t) <= 8;
    });
    if (failed) return { type: 'rerollCharge', unitId: failed.id };
  }
  return { type: 'endPhase' };
}

// ---------------------------------------------------------------------------
// Fight
// ---------------------------------------------------------------------------

function aiFight(s: GameState, p: PlayerId): Action {
  const f = s.fight;
  if (!f || f.picker === null) return { type: 'endPhase' };
  const eligible = fightEligible(s, p, f.step);
  let best: { u: UnitState; t: UnitState; w: Weapon; v: number } | null = null;
  for (const u of eligible) {
    if (!canFight(s, u)) continue;
    for (const t of engagedEnemies(s, u)) {
      for (const w of meleeWeapons(u)) {
        const v = damageValue(s, u, t, w);
        if (!best || v > best.v) best = { u, t, w, v };
      }
    }
  }
  if (best) return { type: 'fight', unitId: best.u.id, targetId: best.t.id, weaponId: best.w.id };
  return { type: 'endPhase' };
}

export function otherPlayer(p: PlayerId): PlayerId {
  return other(p);
}
