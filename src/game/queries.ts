import { DATASHEETS, WEAPONS } from './data/factions';
import {
  circleOverlapsPiece,
  dist,
  footprintRadius,
  formationOffsets,
  pointInPiece,
  pointSegmentDistance,
  segmentIntersectsPiece,
  type Vec2,
} from './geometry';
import type { Action, Datasheet, GameState, PlayerId, UnitAbilityId, UnitState, Weapon, WeaponAbilityKind } from './types';

export const ENGAGE = 1;
export const CHARGE_RANGE = 12;
export const OBJ_RANGE = 3;
export const EPS = 1e-6;

export const getDs = (u: UnitState): Datasheet => DATASHEETS[u.ds];
export const getWeapon = (id: string): Weapon => WEAPONS[id];
export const isAlive = (u: UnitState) => u.wounds.length > 0;
export const onBoard = (u: UnitState) => u.deployed && u.wounds.length > 0;
export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

export const unitR = (u: UnitState) => footprintRadius(Math.max(1, u.wounds.length), getDs(u).baseRadius);

export function modelPositions(u: UnitState, at?: Vec2): Vec2[] {
  const ds = getDs(u);
  const n = Math.max(1, u.wounds.length);
  const c = at ?? u;
  return formationOffsets(n, ds.baseRadius).map((o) => ({ x: c.x + o.x, y: c.y + o.y }));
}

export const edgeDist = (a: UnitState, b: UnitState) => Math.max(0, dist(a, b) - unitR(a) - unitR(b));

export const hasAbility = (u: UnitState, id: UnitAbilityId) => getDs(u).abilities.some((a) => a.id === id);
export const hasKeyword = (u: UnitState, kw: string) => getDs(u).keywords.includes(kw);
export const weaponHas = (w: Weapon, k: WeaponAbilityKind) => w.abilities.some((a) => a.kind === k);
export const weaponAbility = (w: Weapon, k: WeaponAbilityKind) => w.abilities.find((a) => a.kind === k);
export const isTowering = (u: UnitState) => getDs(u).baseRadius >= 1.5;
export const isBig = (u: UnitState) => hasKeyword(u, 'MONSTER') || hasKeyword(u, 'VEHICLE');
export const canFly = (u: UnitState) => hasKeyword(u, 'FLY');

export function unitsOf(state: GameState, p: PlayerId): UnitState[] {
  return state.units.filter((u) => u.owner === p && onBoard(u));
}

export function findUnit(state: GameState, id: string | null | undefined): UnitState | undefined {
  if (!id) return undefined;
  return state.units.find((u) => u.id === id);
}

export function enemiesOf(state: GameState, u: UnitState): UnitState[] {
  return state.units.filter((o) => o.owner !== u.owner && onBoard(o));
}

export function engagedEnemies(state: GameState, u: UnitState): UnitState[] {
  if (!onBoard(u)) return [];
  return enemiesOf(state, u).filter((e) => edgeDist(u, e) <= ENGAGE + EPS);
}

export const isEngaged = (state: GameState, u: UnitState) => engagedEnemies(state, u).length > 0;

export function belowHalf(u: UnitState): boolean {
  const ds = getDs(u);
  if (u.wounds.length === 0) return false;
  if (u.startModels === 1) return u.wounds[0] * 2 < ds.stats.W;
  return u.wounds.length * 2 < u.startModels;
}

export function isDamaged(u: UnitState): boolean {
  if (!hasAbility(u, 'damagedProfile')) return false;
  const W = getDs(u).stats.W;
  return u.wounds.length === 1 && u.wounds[0] <= Math.floor(W / 3);
}

/** Is `u` inside the aura of a friendly unit with the given ability? */
export function inAura(state: GameState, u: UnitState, ability: UnitAbilityId, range: number): boolean {
  return state.units.some(
    (s) => s.owner === u.owner && onBoard(s) && hasAbility(s, ability) && (s.id === u.id || edgeDist(s, u) <= range + EPS),
  );
}

// ---------------------------------------------------------------------------
// Line of sight & cover
// ---------------------------------------------------------------------------

export function losBlocked(state: GameState, a: Vec2, b: Vec2, towering: boolean): boolean {
  if (towering) return false;
  for (const t of state.terrain) {
    if (t.kind === 'rocks') {
      if (segmentIntersectsPiece(a, b, t, 0)) return true;
    } else if (t.kind === 'ruin') {
      if (segmentIntersectsPiece(a, b, t, 0) && !pointInPiece(a, t, 0.35) && !pointInPiece(b, t, 0.35)) return true;
    }
  }
  return false;
}

export interface Visibility {
  pairs: boolean[][]; // [attackerModel][targetModel]
  anyVisible: boolean;
}

export function visibility(state: GameState, attacker: UnitState, target: UnitState): Visibility {
  const ap = modelPositions(attacker);
  const tp = modelPositions(target);
  const towering = isTowering(attacker) || isTowering(target);
  let anyVisible = false;
  const pairs = ap.map((a) =>
    tp.map((t) => {
      const v = !losBlocked(state, a, t, towering);
      if (v) anyVisible = true;
      return v;
    }),
  );
  return { pairs, anyVisible };
}

export function hasCover(state: GameState, attacker: UnitState, target: UnitState): boolean {
  const tp = modelPositions(target);
  const rT = getDs(target).baseRadius;
  for (const t of state.terrain) {
    if ((t.kind === 'ruin' || t.kind === 'crater') && tp.some((p) => pointInPiece(p, t, rT * 0.5))) {
      if (t.kind === 'crater' && isBig(target)) continue;
      return true;
    }
  }
  const a: Vec2 = { x: attacker.x, y: attacker.y };
  const b: Vec2 = { x: target.x, y: target.y };
  for (const t of state.terrain) {
    if (t.kind === 'crater') continue;
    if (pointInPiece(a, t, 0.3)) continue;
    if (segmentIntersectsPiece(a, b, t, 0)) return true;
  }
  return false;
}

/** Which terrain pieces does the straight line between two unit centres cross? (for visual feedback) */
export function obstructingPieces(state: GameState, attacker: UnitState, target: UnitState): string[] {
  const a: Vec2 = { x: attacker.x, y: attacker.y };
  const b: Vec2 = { x: target.x, y: target.y };
  return state.terrain.filter((t) => t.kind !== 'crater' && !pointInPiece(a, t, 0.3) && segmentIntersectsPiece(a, b, t, 0)).map((t) => t.id);
}

// ---------------------------------------------------------------------------
// Shooting eligibility
// ---------------------------------------------------------------------------

export interface ShotInfo {
  ok: boolean;
  reason?: string;
  attackers: number;
  halfRange: number;
  visible: boolean;
  cover: boolean;
  dist: number;
}

export function unitCanShoot(state: GameState, u: UnitState): string | null {
  if (!onBoard(u)) return 'Unit is not on the battlefield';
  if (state.phase !== 'shooting') return 'Not the Shooting phase';
  if (u.owner !== state.active) return 'Not your unit';
  if (u.shotDone) return 'This unit has already shot';
  if (u.moved === 'fallback') return 'Fell Back this turn — cannot shoot';
  const weapons = getDs(u).weapons.map(getWeapon).filter((w) => w.type === 'ranged' && !u.firedWeapons.includes(w.id));
  if (weapons.length === 0) return 'No ranged weapons left to fire';
  if (u.moved === 'advance' && !weapons.some((w) => weaponHas(w, 'assault'))) return 'Advanced — only ASSAULT weapons can fire';
  if (isEngaged(state, u) && !weapons.some((w) => weaponHas(w, 'pistol'))) return 'Locked in melee — only PISTOLS can fire';
  return null;
}

export function shotInfo(state: GameState, attacker: UnitState, target: UnitState, weapon: Weapon): ShotInfo {
  const fail = (reason: string, extra: Partial<ShotInfo> = {}): ShotInfo => ({
    ok: false,
    reason,
    attackers: 0,
    halfRange: 0,
    visible: false,
    cover: false,
    dist: edgeDist(attacker, target),
    ...extra,
  });
  if (!onBoard(target) || target.owner === attacker.owner) return fail('Not an enemy unit');
  if (weapon.type !== 'ranged') return fail('Not a ranged weapon');
  if (attacker.firedWeapons.includes(weapon.id)) return fail(`${weapon.name} has already fired`);
  if (attacker.moved === 'fallback') return fail('Fell Back this turn — cannot shoot');
  if (attacker.moved === 'advance' && !weaponHas(weapon, 'assault')) return fail('Advanced — only ASSAULT weapons can fire');
  const d = edgeDist(attacker, target);
  const pistol = weaponHas(weapon, 'pistol');
  if (isEngaged(state, attacker)) {
    if (!pistol) return fail('Locked in melee — only PISTOLS can fire');
    if (d > ENGAGE + EPS) return fail('In melee, Pistols can only target engaged enemies');
  } else if (engagedEnemies(state, target).some((e) => e.owner === attacker.owner)) {
    return fail('Target is locked in combat with your own units');
  }
  if (hasAbility(target, 'stalker') && d > 12 + EPS) {
    const guarded = state.units.some(
      (f) => f.owner === target.owner && f.id !== target.id && onBoard(f) && edgeDist(f, target) <= 3 + EPS,
    );
    if (guarded) return fail('Shielded by the Ranks — only targetable within 12"');
  }
  const indirect = weaponHas(weapon, 'indirect');
  const vis = visibility(state, attacker, target);
  const ap = modelPositions(attacker);
  const tp = modelPositions(target);
  const rA = getDs(attacker).baseRadius;
  const rT = getDs(target).baseRadius;
  let attackers = 0;
  let halfRange = 0;
  for (let i = 0; i < ap.length; i++) {
    let inR = false;
    let inH = false;
    for (let j = 0; j < tp.length; j++) {
      const dd = dist(ap[i], tp[j]) - rA - rT;
      if (dd > weapon.range + EPS) continue;
      if (!vis.pairs[i][j] && !indirect) continue;
      inR = true;
      if (dd <= weapon.range / 2 + EPS) inH = true;
    }
    if (inR) attackers++;
    if (inH) halfRange++;
  }
  if (attackers === 0) {
    if (!vis.anyVisible && !indirect) return fail('No line of sight', { dist: d });
    return fail(`Out of range (${d.toFixed(1)}" > ${weapon.range}")`, { dist: d, visible: vis.anyVisible });
  }
  const cover = (indirect && !vis.anyVisible) || hasCover(state, attacker, target);
  return { ok: true, attackers, halfRange, visible: vis.anyVisible, cover, dist: d };
}

// ---------------------------------------------------------------------------
// Movement & placement validation
// ---------------------------------------------------------------------------

export interface Check {
  ok: boolean;
  reason?: string;
  dist?: number;
}

export function inDeployZone(state: GameState, p: PlayerId, y: number, R: number): boolean {
  if (p === 0) return y - R >= -EPS && y + R <= state.deployDepth + EPS;
  return y - R >= state.board.h - state.deployDepth - EPS && y + R <= state.board.h + EPS;
}

export function validatePosition(
  state: GameState,
  u: UnitState,
  x: number,
  y: number,
  opts: { deploy?: boolean; ignore?: string[] } = {},
): Check {
  const R = unitR(u);
  const { w, h } = state.board;
  if (x - R < -EPS || x + R > w + EPS || y - R < -EPS || y + R > h + EPS) return { ok: false, reason: 'Must stay on the battlefield' };
  if (opts.deploy && !inDeployZone(state, u.owner, y, R)) return { ok: false, reason: 'Must be wholly inside your deployment zone' };
  for (const o of state.units) {
    if (o.id === u.id || !onBoard(o) || opts.ignore?.includes(o.id)) continue;
    const d = Math.hypot(o.x - x, o.y - y) - R - unitR(o);
    if (o.owner !== u.owner) {
      if (d <= ENGAGE + EPS) return { ok: false, reason: 'Cannot end within Engagement Range (1") of an enemy' };
    } else if (d < 0.1) return { ok: false, reason: 'Overlaps a friendly unit' };
  }
  const big = isBig(u);
  for (const t of state.terrain) {
    if (t.kind === 'rocks' && circleOverlapsPiece({ x, y }, R * 0.75, t)) return { ok: false, reason: 'Cannot stand on impassable rocks' };
    if (t.kind === 'ruin' && big && circleOverlapsPiece({ x, y }, R * 0.6, t)) return { ok: false, reason: 'Too large to enter ruins' };
  }
  return { ok: true };
}

export function moveAllowance(u: UnitState, mode: 'normal' | 'advance' | 'fallback'): number {
  const M = getDs(u).stats.M;
  return mode === 'advance' ? M + (u.advanceRoll ?? 0) : M;
}

export function validateMove(state: GameState, u: UnitState, x: number, y: number, mode: 'normal' | 'advance' | 'fallback'): Check {
  if (state.phase !== 'movement') return { ok: false, reason: 'Not the Movement phase' };
  if (u.owner !== state.active) return { ok: false, reason: 'Not your unit' };
  if (!onBoard(u)) return { ok: false, reason: 'Unit is not on the battlefield' };
  if (u.moveDone) return { ok: false, reason: 'This unit has already moved' };
  const engaged = isEngaged(state, u);
  if (mode === 'normal') {
    if (engaged) return { ok: false, reason: 'Engaged in melee — can only Fall Back' };
    if (u.moved !== 'none') return { ok: false, reason: 'Already declared an Advance' };
  } else if (mode === 'advance') {
    if (u.moved !== 'advance' || u.advanceRoll == null) return { ok: false, reason: 'Roll for Advance first' };
  } else if (mode === 'fallback') {
    if (!engaged) return { ok: false, reason: 'Fall Back is only for units in Engagement Range' };
    if (u.moved !== 'none') return { ok: false, reason: 'Already moved' };
  }
  const d = Math.hypot(x - u.x, y - u.y);
  const allowance = moveAllowance(u, mode);
  if (d > allowance + EPS) return { ok: false, reason: `Too far: ${d.toFixed(1)}" (max ${allowance}")`, dist: d };
  const pos = validatePosition(state, u, x, y);
  if (!pos.ok) return { ...pos, dist: d };
  if (!canFly(u)) {
    const a = { x: u.x, y: u.y };
    const b = { x, y };
    const R = unitR(u);
    for (const e of enemiesOf(state, u)) {
      const minD = R + unitR(e) - 0.05;
      const startD = Math.hypot(e.x - a.x, e.y - a.y);
      if (pointSegmentDistance(e, a, b) < Math.min(minD, startD - 0.01)) return { ok: false, reason: 'Cannot move through enemy units', dist: d };
    }
    const big = isBig(u);
    for (const t of state.terrain) {
      if (t.kind === 'rocks' && segmentIntersectsPiece(a, b, t, R * 0.4)) return { ok: false, reason: 'Path blocked by impassable rocks', dist: d };
      if (t.kind === 'ruin' && big && segmentIntersectsPiece(a, b, t, R * 0.3)) return { ok: false, reason: 'Too large to move through ruins', dist: d };
    }
  }
  return { ok: true, dist: d };
}

// ---------------------------------------------------------------------------
// Charging & fighting
// ---------------------------------------------------------------------------

export function chargeNeed(attacker: UnitState, target: UnitState): number {
  const d = edgeDist(attacker, target);
  return Math.max(2, Math.ceil(d - ENGAGE - EPS));
}

export function unitCanCharge(state: GameState, u: UnitState): string | null {
  if (state.phase !== 'charge') return 'Not the Charge phase';
  if (u.owner !== state.active) return 'Not your unit';
  if (!onBoard(u)) return 'Not on the battlefield';
  if (u.chargeAttempted) return 'Already attempted a charge';
  if (u.moved === 'fallback') return 'Fell Back this turn — cannot charge';
  if (u.moved === 'advance' && !hasAbility(u, 'skitter')) return 'Advanced this turn — cannot charge';
  if (isEngaged(state, u)) return 'Already in Engagement Range';
  if (chargeTargets(state, u).length === 0) return 'No enemies within 12"';
  return null;
}

export function chargeTargets(state: GameState, u: UnitState): UnitState[] {
  return enemiesOf(state, u).filter((e) => edgeDist(u, e) <= CHARGE_RANGE + EPS);
}

export function canFight(state: GameState, u: UnitState): boolean {
  return onBoard(u) && !u.fought && isEngaged(state, u);
}

export function fightEligible(state: GameState, p: PlayerId, step: 'first' | 'remaining'): UnitState[] {
  return state.units.filter((u) => u.owner === p && canFight(state, u) && (step === 'remaining' || u.charged));
}

// ---------------------------------------------------------------------------
// Objectives
// ---------------------------------------------------------------------------

export interface ObjectiveStatus {
  id: string;
  owner: PlayerId | null;
  oc: [number, number];
}

export function objectiveControl(state: GameState): ObjectiveStatus[] {
  return state.objectives.map((o) => {
    const oc: [number, number] = [0, 0];
    for (const u of state.units) {
      if (!onBoard(u) || u.battleShocked) continue;
      const ds = getDs(u);
      for (const p of modelPositions(u)) {
        if (dist(p, o) <= OBJ_RANGE + ds.baseRadius + EPS) oc[u.owner] += ds.stats.OC;
      }
    }
    const owner: PlayerId | null = oc[0] > oc[1] ? 0 : oc[1] > oc[0] ? 1 : null;
    return { id: o.id, owner, oc };
  });
}

export function unitOCOn(state: GameState, u: UnitState, objId: string): number {
  const o = state.objectives.find((x) => x.id === objId);
  if (!o || !onBoard(u)) return 0;
  const ds = getDs(u);
  return modelPositions(u).filter((p) => dist(p, o) <= OBJ_RANGE + ds.baseRadius + EPS).length * (u.battleShocked ? 0 : ds.stats.OC);
}

// ---------------------------------------------------------------------------
// Who acts next
// ---------------------------------------------------------------------------

/** Which player is acting when `a` is submitted in state `g` (counter-strikes and concessions are out of turn). */
export function actorFor(g: GameState, a: Action): PlayerId | null {
  if (a.type === 'concede') return a.player;
  if (a.type === 'fight' && a.counter) return findUnit(g, a.unitId)?.owner ?? null;
  return expectedActor(g);
}

export function expectedActor(state: GameState): PlayerId | null {
  switch (state.phase) {
    case 'gameover':
      return null;
    case 'deploy':
      return state.deployNext;
    case 'fight':
      return state.fight?.picker ?? state.active;
    default:
      return state.active;
  }
}

export function stratUsed(state: GameState, p: PlayerId, id: string): boolean {
  return state.stratsUsed.includes(`${p}:${id}`);
}

export function unitPoints(u: UnitState): number {
  return getDs(u).points;
}
