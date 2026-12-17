import { allocateMortal, resolveWeapon } from './combat';
import { DATASHEETS, FACTIONS } from './data/factions';
import { MAPS } from './data/maps';
import { dist } from './geometry';
import {
  belowHalf,
  canFight,
  chargeNeed,
  edgeDist,
  engagedEnemies,
  EPS,
  expectedActor,
  fightEligible,
  getDs,
  getWeapon,
  hasAbility,
  hasKeyword,
  inAura,
  isEngaged,
  objectiveControl,
  onBoard,
  other,
  shotInfo,
  stratUsed,
  unitCanCharge,
  unitCanShoot,
  unitR,
  validateMove,
  validatePosition,
  visibility,
} from './queries';
import { d3, d6 } from './rng';
import type {
  Action,
  Die,
  Envelope,
  GameConfig,
  GameState,
  LogEntry,
  Phase,
  PlayerId,
  Resolution,
  ResolutionStep,
  UnitState,
  WeaponResolution,
} from './types';

export class RuleError extends Error {}
const fail = (msg: string): never => {
  throw new RuleError(msg);
};

const MAX_LOG = 160;

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

export function newUnit(id: string, dsId: string, owner: PlayerId): UnitState {
  const ds = DATASHEETS[dsId];
  return {
    id,
    ds: dsId,
    owner,
    x: 0,
    y: 0,
    facing: owner === 0 ? Math.PI / 2 : -Math.PI / 2,
    wounds: Array.from({ length: ds.models }, () => ds.stats.W),
    startModels: ds.models,
    deployed: false,
    moved: 'none',
    moveDone: false,
    advanceRoll: null,
    firedWeapons: [],
    shotDone: false,
    chargeRoll: null,
    chargeAttempted: false,
    charged: false,
    chargeTarget: null,
    fought: false,
    battleShocked: false,
    shockTestPending: false,
    shockFailedThisPhase: false,
  };
}

export function createGame(config: GameConfig): GameState {
  const map = MAPS[config.mapId] ?? MAPS.ashfall;
  const units: UnitState[] = [];
  config.players.forEach((p, pi) => {
    p.roster.forEach((dsId, i) => {
      if (!DATASHEETS[dsId]) return;
      units.push(newUnit(`p${pi}u${i}-${dsId}`, dsId, pi as PlayerId));
    });
  });
  const s: GameState = {
    version: 1,
    config,
    rng: config.seed >>> 0 || 1,
    board: { ...map.board },
    deployDepth: map.deployDepth,
    terrain: map.terrain.map((t) => ({ ...t })),
    objectives: map.objectives.map((o) => ({ ...o })),
    players: [
      { name: config.players[0].name, faction: config.players[0].faction, cp: 0, vp: 0, ai: config.players[0].ai },
      { name: config.players[1].name, faction: config.players[1].faction, cp: 0, vp: 0, ai: config.players[1].ai },
    ],
    units,
    round: 0,
    maxRounds: config.maxRounds,
    firstPlayer: 0,
    active: 0,
    phase: 'deploy',
    deployNext: 0,
    fight: null,
    stratsUsed: [],
    log: [],
    resolution: null,
    seq: 0,
    winner: null,
    endReason: null,
    actionCount: 0,
  };
  log(s, `${FACTIONS[s.players[0].faction].name} faces ${FACTIONS[s.players[1].faction].name} on ${map.name}.`, 'system', null);
  log(s, 'Deployment: players take turns placing units in their deployment zones.', 'info', null);
  return s;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function log(s: GameState, text: string, kind: LogEntry['kind'] = 'info', player: PlayerId | null = s.active) {
  s.log.push({ round: s.round, player, phase: s.phase, text, kind });
  if (s.log.length > MAX_LOG) s.log.splice(0, s.log.length - MAX_LOG);
}

function newResolution(s: GameState, kind: Resolution['kind'], player: PlayerId, title: string): Resolution {
  s.seq += 1;
  const r: Resolution = { seq: s.seq, kind, player, title, weapons: [], steps: [], summary: '' };
  s.resolution = r;
  return r;
}

const uname = (u: UnitState) => getDs(u).name;
const pname = (s: GameState, p: PlayerId) => s.players[p].name;

function ownUnit(s: GameState, id: string, by: PlayerId): UnitState {
  const u = s.units.find((x) => x.id === id);
  if (!u) return fail('Unknown unit');
  if (u.owner !== by) return fail('That unit belongs to your opponent');
  return u;
}

function enemyUnit(s: GameState, id: string, by: PlayerId): UnitState {
  const u = s.units.find((x) => x.id === id);
  if (!u || !onBoard(u)) return fail('Unknown target');
  if (u.owner === by) return fail('You cannot target your own units');
  return u;
}

function spendCP(s: GameState, p: PlayerId, cp: number, strat: string, name: string) {
  if (s.players[p].cp < cp) fail(`Not enough Command Points (${name} costs ${cp} CP)`);
  if (stratUsed(s, p, strat)) fail(`${name} has already been used this phase`);
  s.players[p].cp -= cp;
  s.stratsUsed.push(`${p}:${strat}`);
  log(s, `${pname(s, p)} uses ${name} (${cp} CP).`, 'strat', p);
}

function resetTurnFlags(u: UnitState) {
  u.moved = 'none';
  u.moveDone = false;
  u.advanceRoll = null;
  u.firedWeapons = [];
  u.shotDone = false;
  u.chargeRoll = null;
  u.chargeAttempted = false;
  u.charged = false;
  u.chargeTarget = null;
}

function noteDeath(s: GameState, u: UnitState, by: PlayerId) {
  if (u.wounds.length === 0) log(s, `${uname(u)} (${pname(s, u.owner)}) has been destroyed!`, 'death', by);
}

// ---------------------------------------------------------------------------
// Deployment
// ---------------------------------------------------------------------------

const FRONTNESS: Record<string, number> = {
  Battleline: 0.8,
  Elite: 0.85,
  'Fast Attack': 0.85,
  Character: 0.45,
  'Heavy Support': 0.15,
  Vehicle: 0.4,
  Monster: 0.55,
  Infantry: 0.6,
};

export function autoPlacement(s: GameState, u: UnitState): { x: number; y: number } | null {
  const R = unitR(u);
  const depth = s.deployDepth;
  const { w, h } = s.board;
  const mine = s.units.filter((x) => x.owner === u.owner);
  const idx = mine.indexOf(u);
  const n = mine.length;
  const f = FRONTNESS[getDs(u).role] ?? 0.5;
  const yLocal = R + Math.max(0, depth - 2 * R) * f;
  const targetY = u.owner === 0 ? yLocal : h - yLocal;
  // Spread units across the zone in a staggered pattern.
  const order = [0.5, 0.3, 0.7, 0.15, 0.85, 0.42, 0.58, 0.22, 0.78];
  const targetX = w * (order[idx % order.length] ?? (idx + 1) / (n + 1));
  const cands: { x: number; y: number; score: number }[] = [];
  for (let x = R; x <= w - R + EPS; x += 0.5) {
    for (let y = 0; y <= h; y += 0.5) {
      const score = Math.abs(x - targetX) + 2 * Math.abs(y - targetY);
      cands.push({ x, y, score });
    }
  }
  cands.sort((a, b) => a.score - b.score);
  for (const c of cands) {
    if (validatePosition(s, u, c.x, c.y, { deploy: true }).ok) return { x: c.x, y: c.y };
  }
  return null;
}

function advanceDeploy(s: GameState) {
  const remaining = (p: PlayerId) => s.units.some((u) => u.owner === p && !u.deployed);
  const o = other(s.deployNext);
  if (remaining(o)) s.deployNext = o;
  else if (!remaining(s.deployNext)) finishDeployment(s);
}

function finishDeployment(s: GameState) {
  const r = newResolution(s, 'rolloff', 0, 'Roll-off: who takes the first turn?');
  let a = 0;
  let b = 0;
  const dice0: Die[] = [];
  const dice1: Die[] = [];
  do {
    a = d6(s);
    b = d6(s);
    dice0.push({ v: a, o: a > b ? 'success' : 'fail' });
    dice1.push({ v: b, o: b > a ? 'success' : 'fail' });
  } while (a === b);
  const winner: PlayerId = a > b ? 0 : 1;
  r.steps.push({ label: pname(s, 0), rule: 'Roll a D6 — highest goes first (ties re-roll)', dice: dice0, result: `${a}` });
  r.steps.push({ label: pname(s, 1), rule: 'Roll a D6 — highest goes first (ties re-roll)', dice: dice1, result: `${b}` });
  r.summary = `${pname(s, winner)} takes the first turn!`;
  r.success = true;
  s.firstPlayer = winner;
  s.active = winner;
  s.round = 1;
  log(s, `Deployment complete. ${pname(s, winner)} wins the roll-off and goes first.`, 'system', winner);
  for (const u of s.units) resetTurnFlags(u);
  enterPhase(s, 'command');
}

/** Skip the roll-off (used by scripted scenarios such as the tutorial). */
export function beginBattle(s: GameState, first: PlayerId) {
  s.firstPlayer = first;
  s.active = first;
  s.round = 1;
  for (const u of s.units) {
    u.deployed = true;
    resetTurnFlags(u);
  }
  enterPhase(s, 'command');
}

// ---------------------------------------------------------------------------
// Phases
// ---------------------------------------------------------------------------

function enterPhase(s: GameState, phase: Phase) {
  s.phase = phase;
  s.stratsUsed = [];
  if (phase === 'command') startCommand(s);
  if (phase === 'fight') startFight(s);
}

function startCommand(s: GameState) {
  s.players[0].cp += 1;
  s.players[1].cp += 1;
  const p = s.active;
  log(s, `— Round ${s.round}: ${pname(s, p)}'s turn —`, 'system', p);
  log(s, 'Command phase: both players gain 1 CP.', 'info', p);
  const steps: ResolutionStep[] = [];
  for (const u of s.units) {
    if (u.owner !== p || !onBoard(u)) continue;
    const ds = getDs(u);
    if (hasAbility(u, 'regenerate') && u.wounds[0] < ds.stats.W) {
      const heal = d3(s);
      const before = u.wounds[0];
      u.wounds[0] = Math.min(ds.stats.W, before + heal);
      steps.push({ label: `${ds.name}: Regenerating Mass`, rule: 'Regain D3 lost wounds', dice: [{ v: heal, o: 'success' }], result: `+${u.wounds[0] - before} wounds` });
      log(s, `${ds.name} regenerates ${u.wounds[0] - before} wound(s).`, 'info', p);
    }
    if (hasAbility(u, 'reanimate') && u.wounds.length < u.startModels) {
      const missing = u.startModels - u.wounds.length;
      const dice: Die[] = [];
      let back = 0;
      for (let i = 0; i < missing; i++) {
        const v = d6(s);
        const ok = v >= 5;
        dice.push({ v, o: ok ? 'success' : 'fail' });
        if (ok) back++;
      }
      for (let i = 0; i < back; i++) u.wounds.push(ds.stats.W);
      steps.push({ label: `${ds.name}: Self-Repair`, rule: `Roll a D6 per destroyed model — 5+ returns it`, dice, result: `${back} model(s) return` });
      if (back) log(s, `${back} ${ds.name} reassemble and rejoin the fight.`, 'info', p);
    }
    u.battleShocked = false;
    u.shockFailedThisPhase = false;
    u.shockTestPending = belowHalf(u);
  }
  if (steps.length) {
    const r = newResolution(s, 'regen', p, 'Command phase abilities');
    r.steps = steps;
    r.summary = 'Start-of-turn abilities resolved.';
  }
}

function rollShock(s: GameState, u: UnitState, steps: ResolutionStep[]): boolean {
  const ds = getDs(u);
  const a = d6(s);
  const b = d6(s);
  const bonus = ds.faction === 'ashen' && inAura(s, u, 'rallyBanner', 6) ? 1 : 0;
  const total = a + b + bonus;
  const pass = total >= ds.stats.Ld;
  const o = pass ? 'success' : 'fail';
  steps.push({
    label: `${ds.name}: Battle-shock test`,
    rule: `Below half strength — roll 2D6, need ${ds.stats.Ld}+ (Leadership)${bonus ? ' · +1 Rally Banner' : ''}`,
    dice: [
      { v: a, o },
      { v: b, o },
    ],
    result: pass ? `${total} — passed` : `${total} — FAILED: Battle-shocked (OC 0)`,
  });
  u.shockTestPending = false;
  if (!pass) {
    u.battleShocked = true;
    u.shockFailedThisPhase = true;
    log(s, `${ds.name} fails its Battle-shock test (${total}) and is Battle-shocked!`, 'shock', u.owner);
  } else log(s, `${ds.name} passes its Battle-shock test (${total}).`, 'shock', u.owner);
  return pass;
}

function scoreObjectives(s: GameState) {
  const p = s.active;
  if (s.round < 2) {
    log(s, 'No objectives are scored in the first battle round.', 'info', p);
    return;
  }
  const held = objectiveControl(s).filter((o) => o.owner === p).length;
  const vp = 5 * Math.min(3, held);
  s.players[p].vp += vp;
  log(s, `${pname(s, p)} controls ${held} objective${held === 1 ? '' : 's'} and scores ${vp} VP.`, 'score', p);
}

function startFight(s: GameState) {
  for (const u of s.units) u.fought = false;
  s.fight = { step: 'first', picker: other(s.active) };
  normalizeFight(s);
}

function normalizeFight(s: GameState) {
  const f = s.fight;
  if (!f || f.picker === null) return;
  for (let guard = 0; guard < 4; guard++) {
    const has = (p: PlayerId) => fightEligible(s, p, f.step).length > 0;
    if (has(f.picker!)) return;
    const o = other(f.picker!);
    if (has(o)) {
      f.picker = o;
      return;
    }
    if (f.step === 'first') {
      f.step = 'remaining';
      f.picker = other(s.active);
      continue;
    }
    f.picker = null;
    return;
  }
}

function endTurn(s: GameState) {
  for (const u of s.units) {
    u.charged = false;
    u.chargeTarget = null;
  }
  s.fight = null;
  if (s.active === s.firstPlayer) {
    s.active = other(s.active);
  } else {
    s.round += 1;
    s.active = s.firstPlayer;
  }
  if (s.round > s.maxRounds) {
    endGame(s, `The battle ends after ${s.maxRounds} rounds.`);
    return;
  }
  for (const u of s.units) if (u.owner === s.active) resetTurnFlags(u);
  enterPhase(s, 'command');
}

function endGame(s: GameState, reason: string) {
  const [a, b] = [s.players[0].vp, s.players[1].vp];
  s.winner = a > b ? 0 : b > a ? 1 : 'draw';
  s.endReason = reason;
  s.phase = 'gameover';
  s.fight = null;
  log(s, reason, 'system', null);
  log(s, s.winner === 'draw' ? `The battle is a draw at ${a}–${b} VP.` : `${pname(s, s.winner)} wins ${Math.max(a, b)}–${Math.min(a, b)} on Victory Points!`, 'system', null);
}

function checkAnnihilation(s: GameState) {
  if (s.phase === 'deploy' || s.phase === 'gameover') return;
  const alive = (p: PlayerId) => s.units.some((u) => u.owner === p && u.wounds.length > 0);
  const a0 = alive(0);
  const a1 = alive(1);
  if (a0 && a1) return;
  s.phase = 'gameover';
  s.fight = null;
  if (!a0 && !a1) {
    s.winner = 'draw';
    s.endReason = 'Both armies have been wiped out!';
  } else {
    s.winner = a0 ? 0 : 1;
    s.endReason = `${pname(s, a0 ? 1 : 0)}'s army has been annihilated!`;
  }
  log(s, s.endReason, 'system', null);
}

// ---------------------------------------------------------------------------
// Charge & fight helpers
// ---------------------------------------------------------------------------

function tryChargeMove(s: GameState, u: UnitState, t: UnitState, roll: number): boolean {
  const R1 = unitR(u);
  const R2 = unitR(t);
  const cd = dist(u, t);
  const edge = cd - R1 - R2;
  const endEdge = Math.max(0.15, edge - roll);
  if (endEdge > 1 + EPS) return false;
  const radius = R1 + R2 + endEdge;
  const base = Math.atan2(u.y - t.y, u.x - t.x);
  const offsets = [0, 0.2, -0.2, 0.4, -0.4, 0.65, -0.65, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5];
  for (const off of offsets) {
    const ang = base + off;
    const px = t.x + Math.cos(ang) * radius;
    const py = t.y + Math.sin(ang) * radius;
    if (Math.hypot(px - u.x, py - u.y) > roll + 0.05) continue;
    if (!validatePosition(s, u, px, py, { ignore: [t.id] }).ok) continue;
    u.facing = Math.atan2(t.y - py, t.x - px);
    u.x = px;
    u.y = py;
    return true;
  }
  return false;
}

function resolveChargeRoll(s: GameState, u: UnitState, t: UnitState, r: Resolution, reroll: boolean) {
  const need = chargeNeed(u, t);
  const a = d6(s);
  const b = d6(s);
  const bonus = hasAbility(u, 'ferocious') ? 1 : 0;
  const roll = a + b + bonus;
  u.chargeRoll = roll;
  let ok = roll >= need;
  const o = ok ? 'success' : 'fail';
  r.steps.push({
    label: reroll ? 'Charge re-roll' : 'Charge roll',
    rule: `${edgeDist(u, t).toFixed(1)}" to the target — need ${need}+ on 2D6 to reach Engagement Range (1")${bonus ? ' · +1 ' + getDs(u).abilities.find((x) => x.id === 'ferocious')?.name : ''}`,
    dice: [
      { v: a, o },
      { v: b, o },
    ],
    result: `${roll}${bonus ? ` (incl. +${bonus})` : ''} — ${ok ? 'charge succeeds!' : 'charge fails'}`,
  });
  if (ok) {
    if (tryChargeMove(s, u, t, roll)) {
      u.charged = true;
      log(s, `${uname(u)} charge ${uname(t)} (rolled ${roll}, needed ${need}) — success!`, 'charge');
    } else {
      ok = false;
      r.steps.push({ label: 'No room', rule: 'There is no space to complete the charge move.', dice: [], result: 'Charge fails' });
      log(s, `${uname(u)} rolled enough but found no room to complete the charge.`, 'charge');
    }
  } else {
    log(s, `${uname(u)} fail to charge ${uname(t)} (rolled ${roll}, needed ${need}).`, 'charge');
  }
  r.success = ok;
  r.summary = ok ? `${uname(u)} crash into ${uname(t)}!` : `${uname(u)} fall short.`;
}

function pileIn(s: GameState, u: UnitState, t: UnitState) {
  const edge = edgeDist(u, t);
  if (edge <= 0.3) return;
  const R = unitR(u) + unitR(t) + 0.2;
  const ang = Math.atan2(u.y - t.y, u.x - t.x);
  const px = t.x + Math.cos(ang) * R;
  const py = t.y + Math.sin(ang) * R;
  if (Math.hypot(px - u.x, py - u.y) > 3) return;
  const ignore = s.units.filter((x) => x.owner !== u.owner).map((x) => x.id);
  if (validatePosition(s, u, px, py, { ignore }).ok) {
    u.x = px;
    u.y = py;
  }
}

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

export function applyAction(prev: GameState, env: Envelope): { state: GameState; error?: string } {
  try {
    const s = structuredClone(prev);
    reduce(s, env);
    s.actionCount += 1;
    checkAnnihilation(s);
    return { state: s };
  } catch (e) {
    if (e instanceof RuleError) return { state: prev, error: e.message };
    throw e;
  }
}

function reduce(s: GameState, env: Envelope) {
  const { by, action: a } = env;
  if (s.phase === 'gameover') fail('The battle is over');
  if (a.type === 'concede') {
    s.phase = 'gameover';
    s.winner = other(a.player);
    s.endReason = `${pname(s, a.player)} has conceded.`;
    log(s, s.endReason, 'system', null);
    return;
  }
  const counter = a.type === 'fight' && !!a.counter;
  if (!counter && by !== expectedActor(s)) fail("It is not your turn to act");
  handlers[a.type](s, by, a as never);
}

type Handler<T extends Action['type']> = (s: GameState, by: PlayerId, a: Extract<Action, { type: T }>) => void;
type Handlers = { [K in Action['type']]: Handler<K> };

const handlers: Handlers = {
  concede: () => {},

  deploy: (s, by, a) => {
    if (s.phase !== 'deploy') fail('Deployment is over');
    const u = ownUnit(s, a.unitId, by);
    if (u.deployed) fail('That unit is already deployed');
    const chk = validatePosition(s, u, a.x, a.y, { deploy: true });
    if (!chk.ok) fail(chk.reason!);
    u.x = a.x;
    u.y = a.y;
    u.deployed = true;
    log(s, `${pname(s, by)} deploys ${uname(u)}.`, 'move', by);
    advanceDeploy(s);
  },

  autoDeploy: (s, by, a) => {
    if (s.phase !== 'deploy') fail('Deployment is over');
    if (a.player !== by) fail('You can only deploy your own army');
    const mine = s.units
      .filter((u) => u.owner === by && !u.deployed)
      .sort((a, b) => unitR(b) - unitR(a));
    if (mine.length === 0) fail('All your units are deployed');
    for (const u of mine) {
      const p = autoPlacement(s, u);
      if (!p) fail(`Could not find room for ${uname(u)}`);
      u.x = p!.x;
      u.y = p!.y;
      u.deployed = true;
    }
    log(s, `${pname(s, by)} deploys the rest of their army.`, 'move', by);
    advanceDeploy(s);
  },

  shockTest: (s, by, a) => {
    if (s.phase !== 'command') fail('Battle-shock tests happen in the Command phase');
    const u = ownUnit(s, a.unitId, by);
    if (!u.shockTestPending) fail('This unit does not need to test');
    const r = newResolution(s, 'shock', by, `${uname(u)}: Battle-shock test`);
    const pass = rollShock(s, u, r.steps);
    r.success = pass;
    r.summary = pass ? 'They hold their nerve.' : 'Battle-shocked! OC becomes 0 until your next Command phase.';
  },

  holdFast: (s, by, a) => {
    if (s.phase !== 'command') fail('Hold Fast! is used in the Command phase');
    const u = ownUnit(s, a.unitId, by);
    if (!u.shockFailedThisPhase || !u.battleShocked) fail('Only a unit that just failed a Battle-shock test');
    spendCP(s, by, 1, 'holdFast', 'Hold Fast!');
    u.battleShocked = false;
    log(s, `${uname(u)} rally — no longer Battle-shocked.`, 'strat', by);
  },

  endCommand: (s, by) => {
    if (s.phase !== 'command') fail('Not the Command phase');
    const pending = s.units.filter((u) => u.owner === by && onBoard(u) && u.shockTestPending);
    if (pending.length) {
      const r = newResolution(s, 'shock', by, 'Battle-shock tests');
      let passed = 0;
      for (const u of pending) if (rollShock(s, u, r.steps)) passed++;
      r.summary = `${passed}/${pending.length} units held their nerve.`;
      r.success = passed === pending.length;
    }
    scoreObjectives(s);
    enterPhase(s, 'movement');
  },

  advance: (s, by, a) => {
    if (s.phase !== 'movement') fail('Not the Movement phase');
    const u = ownUnit(s, a.unitId, by);
    if (!onBoard(u)) fail('Not on the battlefield');
    if (u.moveDone || u.moved !== 'none') fail('This unit has already moved');
    if (isEngaged(s, u)) fail('Units in Engagement Range cannot Advance');
    const v = d6(s);
    u.advanceRoll = v;
    u.moved = 'advance';
    const r = newResolution(s, 'advance', by, `${uname(u)}: Advance`);
    r.steps.push({ label: 'Advance roll', rule: `Add a D6 to Move (${getDs(u).stats.M}")`, dice: [{ v, o: 'success' }], result: `Move up to ${getDs(u).stats.M + v}"` });
    r.summary = `${uname(u)} can move up to ${getDs(u).stats.M + v}" this phase.`;
    r.success = true;
    log(s, `${uname(u)} Advance (+${v}").`, 'move', by);
  },

  rerollAdvance: (s, by, a) => {
    if (s.phase !== 'movement') fail('Not the Movement phase');
    const u = ownUnit(s, a.unitId, by);
    if (u.moved !== 'advance' || u.moveDone) fail('Only an Advance roll that has not been used yet');
    spendCP(s, by, 1, 'reroll', 'Tactical Re-roll');
    const v = d6(s);
    const old = u.advanceRoll;
    u.advanceRoll = v;
    const r = newResolution(s, 'advance', by, `${uname(u)}: Advance re-roll`);
    r.steps.push({ label: 'Advance re-roll', rule: `Tactical Re-roll (was ${old})`, dice: [{ v, o: 'success', rr: old ?? undefined }], result: `Move up to ${getDs(u).stats.M + v}"` });
    r.summary = `${uname(u)} can now move up to ${getDs(u).stats.M + v}".`;
    r.success = true;
  },

  move: (s, by, a) => {
    const u = ownUnit(s, a.unitId, by);
    const chk = validateMove(s, u, a.x, a.y, a.mode);
    if (!chk.ok) fail(chk.reason!);
    const d = chk.dist ?? 0;
    if (d > 0.05) u.facing = Math.atan2(a.y - u.y, a.x - u.x);
    u.x = a.x;
    u.y = a.y;
    u.moved = a.mode;
    u.moveDone = true;
    const verb = a.mode === 'advance' ? 'Advance' : a.mode === 'fallback' ? 'Fall Back' : 'move';
    log(s, `${uname(u)} ${verb} ${d.toFixed(1)}".`, 'move', by);
  },

  stationary: (s, by, a) => {
    if (s.phase !== 'movement') fail('Not the Movement phase');
    const u = ownUnit(s, a.unitId, by);
    if (u.moveDone || u.moved !== 'none') fail('This unit has already moved');
    u.moved = 'stationary';
    u.moveDone = true;
    log(s, `${uname(u)} Remain Stationary.`, 'move', by);
  },

  shoot: (s, by, a) => {
    const u = ownUnit(s, a.unitId, by);
    const why = unitCanShoot(s, u);
    if (why) fail(why);
    const t = enemyUnit(s, a.targetId, by);
    const ids = [...new Set(a.weaponIds)];
    if (ids.length === 0) fail('Pick at least one weapon');
    const ds = getDs(u);
    const infos = ids.map((id) => {
      if (!ds.weapons.includes(id)) fail('This unit does not carry that weapon');
      const w = getWeapon(id);
      const info = shotInfo(s, u, t, w);
      if (!info.ok) fail(`${w.name}: ${info.reason}`);
      return { w, info };
    });
    const r = newResolution(s, 'shoot', by, `${ds.name} shoot ${uname(t)}`);
    r.attackerId = u.id;
    r.targetId = t.id;
    const startModels = t.wounds.length;
    let dmg = 0;
    for (const { w, info } of infos) {
      u.firedWeapons.push(w.id);
      if (t.wounds.length === 0) continue;
      const wr: WeaponResolution = resolveWeapon(s, {
        attacker: u,
        target: t,
        weapon: w,
        attackers: info.attackers,
        halfRange: info.halfRange,
        cover: info.cover,
        visible: info.visible,
      });
      dmg += wr.damage;
      r.weapons.push(wr);
    }
    u.facing = Math.atan2(t.y - u.y, t.x - u.x);
    const slain = startModels - t.wounds.length;
    r.summary =
      t.wounds.length === 0
        ? `${uname(t)} destroyed!`
        : dmg === 0
          ? `${uname(t)} shrug off the attack.`
          : `${dmg} damage — ${slain} model${slain === 1 ? '' : 's'} slain.`;
    r.success = dmg > 0;
    log(s, `${ds.name} shoot ${uname(t)}: ${dmg} damage, ${slain} slain.`, 'shoot', by);
    noteDeath(s, t, by);
    if (unitCanShoot(s, u)) u.shotDone = true;
  },

  holdFire: (s, by, a) => {
    if (s.phase !== 'shooting') fail('Not the Shooting phase');
    const u = ownUnit(s, a.unitId, by);
    u.shotDone = true;
  },

  grenade: (s, by, a) => {
    if (s.phase !== 'shooting') fail('Frag Volley is used in the Shooting phase');
    const u = ownUnit(s, a.unitId, by);
    if (!onBoard(u)) fail('Not on the battlefield');
    if (!hasKeyword(u, 'GRENADES')) fail('This unit has no grenades');
    if (u.shotDone || u.firedWeapons.length) fail('This unit has already shot');
    if (u.moved === 'advance' || u.moved === 'fallback') fail('Units that Advanced or Fell Back cannot throw grenades');
    if (isEngaged(s, u)) fail('Cannot throw grenades while in Engagement Range');
    if (u.battleShocked) fail('Battle-shocked units cannot be targeted by Stratagems');
    const t = enemyUnit(s, a.targetId, by);
    if (edgeDist(u, t) > 8 + EPS) fail('Target must be within 8"');
    if (!visibility(s, u, t).anyVisible) fail('Target is not visible');
    if (engagedEnemies(s, t).some((e) => e.owner === by)) fail('Target is locked in combat with your units');
    spendCP(s, by, 1, 'frag', 'Frag Volley');
    const r = newResolution(s, 'grenade', by, `${uname(u)}: Frag Volley at ${uname(t)}`);
    r.attackerId = u.id;
    r.targetId = t.id;
    const dice: Die[] = [];
    let mw = 0;
    for (let i = 0; i < 6; i++) {
      const v = d6(s);
      dice.push({ v, o: v >= 4 ? 'success' : 'fail' });
      if (v >= 4) mw++;
    }
    const fnp: Die[] = [];
    const before = t.wounds.length;
    const res = allocateMortal(s, t, mw, fnp);
    r.steps.push({ label: 'Frag Volley', rule: 'Roll six D6 — each 4+ inflicts 1 mortal wound (no saves)', dice, result: `${mw} mortal wound${mw === 1 ? '' : 's'}` });
    if (fnp.length) r.steps.push({ label: 'Feel No Pain', rule: `${uname(t)} roll to ignore wounds`, dice: fnp, result: `${fnp.filter((d) => d.o === 'success').length} ignored` });
    r.summary = `${res.lost} wounds lost, ${before - t.wounds.length} slain.`;
    r.success = res.lost > 0;
    u.shotDone = true;
    u.facing = Math.atan2(t.y - u.y, t.x - u.x);
    log(s, `${uname(u)} hurl grenades at ${uname(t)}: ${res.lost} mortal wounds.`, 'shoot', by);
    noteDeath(s, t, by);
  },

  charge: (s, by, a) => {
    const u = ownUnit(s, a.unitId, by);
    const why = unitCanCharge(s, u);
    if (why) fail(why);
    const t = enemyUnit(s, a.targetId, by);
    if (edgeDist(u, t) > 12 + EPS) fail('Target must be within 12"');
    u.chargeAttempted = true;
    u.chargeTarget = t.id;
    const r = newResolution(s, 'charge', by, `${uname(u)} charge ${uname(t)}`);
    r.attackerId = u.id;
    r.targetId = t.id;
    resolveChargeRoll(s, u, t, r, false);
  },

  rerollCharge: (s, by, a) => {
    if (s.phase !== 'charge') fail('Not the Charge phase');
    const u = ownUnit(s, a.unitId, by);
    if (!u.chargeAttempted || u.charged || u.chargeRoll == null) fail('Only a failed charge can be re-rolled');
    const t = s.units.find((x) => x.id === u.chargeTarget);
    if (!t || !onBoard(t)) fail('The charge target is gone');
    if (u.battleShocked) fail('Battle-shocked units cannot be targeted by Stratagems');
    spendCP(s, by, 1, 'reroll', 'Tactical Re-roll');
    const r = newResolution(s, 'charge', by, `${uname(u)} re-roll the charge`);
    r.attackerId = u.id;
    r.targetId = t!.id;
    resolveChargeRoll(s, u, t!, r, true);
  },

  fight: (s, by, a) => {
    if (s.phase !== 'fight' || !s.fight) fail('Not the Fight phase');
    const fight = s.fight!;
    const u = ownUnit(s, a.unitId, by);
    if (!canFight(s, u)) fail(u.fought ? 'This unit has already fought' : 'This unit is not in Engagement Range');
    if (a.counter) {
      if (fight.picker === null || fight.picker === by) fail('Counter-strike is used when your opponent is picking');
      if (u.battleShocked) fail('Battle-shocked units cannot be targeted by Stratagems');
      spendCP(s, by, 2, 'counter', 'Counter-strike');
    } else if (fight.step === 'first' && !u.charged) fail('Only units that charged fight first');
    const w = getWeapon(a.weaponId);
    if (!w || w.type !== 'melee' || !getDs(u).weapons.includes(w.id)) fail('Pick one of this unit\'s melee weapons');
    const t = enemyUnit(s, a.targetId, by);
    if (edgeDist(u, t) > 1 + EPS) fail('Target is not in Engagement Range');
    pileIn(s, u, t);
    u.facing = Math.atan2(t.y - u.y, t.x - u.x);
    const r = newResolution(s, 'fight', by, `${uname(u)} fight ${uname(t)}`);
    r.attackerId = u.id;
    r.targetId = t.id;
    const before = t.wounds.length;
    const wr = resolveWeapon(s, { attacker: u, target: t, weapon: w, attackers: u.wounds.length, halfRange: 0, cover: false, visible: true });
    r.weapons.push(wr);
    const slain = before - t.wounds.length;
    if (hasAbility(t, 'acidBlood') && slain > 0) {
      const dice: Die[] = [];
      let mw = 0;
      for (let i = 0; i < slain; i++) {
        const v = d6(s);
        dice.push({ v, o: v >= 4 ? 'success' : 'fail' });
        if (v >= 4) mw++;
      }
      const fnp: Die[] = [];
      const res = allocateMortal(s, u, mw, fnp);
      wr.steps.push({ label: 'Acid Blood', rule: 'Roll a D6 per slain model — 4+ inflicts 1 mortal wound on the attackers', dice, result: `${res.lost} wound(s) lost to acid` });
      if (res.lost) log(s, `Acid Blood burns ${uname(u)} for ${res.lost} wound(s).`, 'fight', t.owner);
      noteDeath(s, u, t.owner);
    }
    r.summary =
      t.wounds.length === 0 ? `${uname(t)} destroyed!` : wr.damage === 0 ? `${uname(t)} weather the blows.` : `${wr.damage} damage — ${slain} model${slain === 1 ? '' : 's'} slain.`;
    r.success = wr.damage > 0;
    log(s, `${uname(u)} fight ${uname(t)}: ${wr.damage} damage, ${slain} slain.`, 'fight', by);
    noteDeath(s, t, by);
    u.fought = true;
    if (!a.counter) fight.picker = other(by);
    normalizeFight(s);
  },

  endPhase: (s, by) => {
    switch (s.phase) {
      case 'movement':
        log(s, `${pname(s, by)} ends the Movement phase.`, 'info', by);
        enterPhase(s, 'shooting');
        break;
      case 'shooting':
        enterPhase(s, 'charge');
        break;
      case 'charge':
        enterPhase(s, 'fight');
        break;
      case 'fight':
        if (s.fight && s.fight.picker !== null) fail('Some units still have to fight');
        endTurn(s);
        break;
      default:
        fail('This phase cannot be ended that way');
    }
  },
};

export function controlledObjectives(s: GameState, p: PlayerId): number {
  return objectiveControl(s).filter((o) => o.owner === p).length;
}
