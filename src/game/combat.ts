import { d6, exprAverage, isRandomExpr, rollExpr } from './rng';
import {
  getDs,
  getWeapon,
  hasAbility,
  hasKeyword,
  inAura,
  isBig,
  isDamaged,
  weaponAbility,
  weaponHas,
} from './queries';
import type { Die, GameState, ResolutionStep, UnitState, Weapon, WeaponResolution } from './types';

export function woundNeed(S: number, T: number): number {
  if (S >= 2 * T) return 2;
  if (S > T) return 3;
  if (S === T) return 4;
  if (S * 2 <= T) return 6;
  return 5;
}

export function woundRule(S: number, T: number): string {
  if (S >= 2 * T) return `S${S} is at least double T${T}`;
  if (S > T) return `S${S} is greater than T${T}`;
  if (S === T) return `S${S} equals T${T}`;
  if (S * 2 <= T) return `S${S} is half T${T} or less`;
  return `S${S} is less than T${T}`;
}

const clampNeed = (n: number) => Math.max(2, Math.min(7, n));
const pSucc = (need: number) => (need >= 7 ? 1 / 6 : (7 - clampNeed(need)) / 6); // unmodified 6 always succeeds

export interface AttackContext {
  attacker: UnitState;
  target: UnitState;
  weapon: Weapon;
  attackers: number; // models making attacks
  halfRange: number; // models within half range
  cover: boolean;
  visible: boolean;
}

export interface Mods {
  hitMod: number;
  hitNotes: string[];
  rerollHit1: string | null;
  woundBase: number;
  woundMod: number;
  woundNotes: string[];
  rerollWound: { kind: 'none' | 'ones' | 'failed'; note?: string };
  critWoundOn: number;
  armour: number;
  saveNeed: number; // 7 = no save possible
  saveNotes: string[];
  usingInv: boolean;
  fnp: number | null;
  dmgBonus: number;
  dmgNote: string | null;
}

export function computeMods(state: GameState, ctx: AttackContext): Mods {
  const { attacker, target, weapon } = ctx;
  const ads = getDs(attacker);
  const tds = getDs(target);
  const melee = weapon.type === 'melee';
  const stationary = attacker.moved === 'none' || attacker.moved === 'stationary';

  // ---- Hit
  let hitMod = 0;
  const hitNotes: string[] = [];
  if (!melee && weaponHas(weapon, 'heavy') && stationary) {
    hitMod += 1;
    hitNotes.push('+1 HEAVY (stood still)');
  } else if (!melee && hasAbility(attacker, 'steadyRanks') && stationary) {
    hitMod += 1;
    hitNotes.push('+1 Steady Ranks (stood still)');
  }
  if (melee && ads.faction === 'maw' && inAura(state, attacker, 'broodLink', 9)) {
    hitMod += 1;
    hitNotes.push('+1 Brood Link');
  }
  if (!melee && weaponHas(weapon, 'indirect') && !ctx.visible) {
    hitMod -= 1;
    hitNotes.push('-1 Indirect fire (target not visible)');
  }
  if (isDamaged(attacker)) {
    hitMod -= 1;
    hitNotes.push('-1 Damaged');
  }
  if (hitMod > 1) {
    hitMod = 1;
    hitNotes.push('(modifiers capped at +1)');
  } else if (hitMod < -1) {
    hitMod = -1;
    hitNotes.push('(modifiers capped at -1)');
  }
  let rerollHit1: string | null = null;
  if (ads.faction === 'ashen' && inAura(state, attacker, 'rallyBanner', 6)) rerollHit1 = 'Rally Banner: re-roll 1s';
  else if (hasAbility(attacker, 'targetLock') && isBig(target)) rerollHit1 = 'Target Lock: re-roll 1s';

  // ---- Wound
  const woundBase = woundNeed(weapon.strength, tds.stats.T);
  let woundMod = 0;
  const woundNotes: string[] = [];
  if (melee && weaponHas(weapon, 'lance') && attacker.charged) {
    woundMod += 1;
    woundNotes.push('+1 LANCE (charged this turn)');
  }
  let rerollWound: Mods['rerollWound'] = { kind: 'none' };
  if (weaponHas(weapon, 'twin')) rerollWound = { kind: 'failed', note: 'TWIN: re-roll failed wounds' };
  else if (ads.faction === 'gilded' && inAura(state, attacker, 'overseer', 6)) rerollWound = { kind: 'ones', note: 'Command Protocols: re-roll 1s' };
  let critWoundOn = 6;
  const bane = weaponAbility(weapon, 'bane');
  if (bane && bane.keyword && hasKeyword(target, bane.keyword)) critWoundOn = Math.min(6, bane.value ?? 6);

  // ---- Save
  const saveNotes: string[] = [];
  let armour = tds.stats.Sv - weapon.ap; // ap is negative or 0
  saveNotes.push(`Save ${tds.stats.Sv}+`);
  if (weapon.ap !== 0) saveNotes.push(`AP${weapon.ap} → ${Math.min(7, armour)}+`);
  if (ctx.cover) {
    if (weaponHas(weapon, 'ignoresCover')) saveNotes.push('cover ignored (IGNORES COVER)');
    else if (tds.stats.Sv <= 3 && weapon.ap === 0) saveNotes.push('no cover bonus (3+ save vs AP0)');
    else {
      armour -= 1;
      saveNotes.push(`+1 Cover → ${Math.min(7, armour)}+`);
    }
  }
  let inv = tds.stats.inv ?? 99;
  if (!melee && hasAbility(target, 'phaseShield')) inv = Math.min(inv, 4);
  let saveNeed = clampNeed(armour);
  let usingInv = false;
  if (inv < saveNeed) {
    saveNeed = inv;
    usingInv = true;
    saveNotes.push(`uses ${inv}+ invulnerable save`);
  }

  // ---- Damage
  let dmgBonus = 0;
  let dmgNote: string | null = null;
  const searing = weaponAbility(weapon, 'searing');
  if (searing && ctx.halfRange >= ctx.attackers && ctx.attackers > 0) {
    dmgBonus = searing.value ?? 1;
    dmgNote = `+${dmgBonus} SEARING (half range)`;
  }

  return {
    hitMod,
    hitNotes,
    rerollHit1,
    woundBase,
    woundMod,
    woundNotes,
    rerollWound,
    critWoundOn,
    armour,
    saveNeed,
    saveNotes,
    usingInv,
    fnp: tds.stats.fnp ?? null,
    dmgBonus,
    dmgNote,
  };
}

export function attackCount(ctx: AttackContext): { avg: number; text: string } {
  const { weapon, attackers, halfRange, target } = ctx;
  const base = exprAverage(weapon.attacks) * attackers;
  const rf = weaponAbility(weapon, 'rapidFire');
  const rfExtra = rf ? (rf.value ?? 1) * halfRange : 0;
  const blast = weaponHas(weapon, 'blast') ? Math.floor(target.wounds.length / 5) * attackers : 0;
  let text = `${attackers} model${attackers === 1 ? '' : 's'} × ${weapon.attacks} A`;
  if (rfExtra) text += ` + ${rfExtra} RAPID FIRE (half range)`;
  if (blast) text += ` + ${blast} BLAST (${target.wounds.length} targets)`;
  return { avg: base + rfExtra + blast, text };
}

export interface Expected {
  attacks: number;
  pHit: number;
  pWound: number;
  pUnsaved: number;
  dmgPer: number;
  damage: number;
  slain: number;
  mods: Mods;
}

/** Average outcome of an attack — used for the attack preview and by the AI. */
export function expectedDamage(state: GameState, ctx: AttackContext): Expected {
  const mods = computeMods(state, ctx);
  const { weapon, target } = ctx;
  const tds = getDs(target);
  const attacks = attackCount(ctx).avg;

  // hits
  let pHit = 1;
  let pCrit = 0;
  if (!weaponHas(weapon, 'spray')) {
    pHit = pSucc(weapon.skill - mods.hitMod);
    pCrit = 1 / 6;
    if (mods.rerollHit1) {
      pHit += pHit / 6;
      pCrit += 1 / 36;
    }
  }
  const chain = weaponAbility(weapon, 'chainHits')?.value ?? 0;
  const killshot = weaponHas(weapon, 'killshot');
  const autoWounds = killshot ? pCrit : 0;
  const rolledHits = (killshot ? pHit - pCrit : pHit) + chain * pCrit;

  // wounds
  let pW = pSucc(mods.woundBase - mods.woundMod);
  let pCW = (7 - mods.critWoundOn) / 6;
  pW = Math.max(pW, pCW);
  if (mods.rerollWound.kind === 'failed') {
    const fail = 1 - pW;
    pW += fail * pW;
    pCW += fail * pCW;
  } else if (mods.rerollWound.kind === 'ones') {
    pW += pW / 6;
    pCW += pCW / 6;
  }
  const rupture = weaponHas(weapon, 'rupture');
  const woundsPerAttack = rolledHits * pW + autoWounds;
  const ruptured = rupture ? rolledHits * pCW : 0;
  const savable = woundsPerAttack - ruptured;
  const pSave = mods.saveNeed >= 7 ? 0 : (7 - mods.saveNeed) / 6;
  const unsavedPerAttack = savable * (1 - pSave) + ruptured;

  const fnpFactor = mods.fnp ? 1 - (7 - mods.fnp) / 6 : 1;
  const dmgPer = Math.min(exprAverage(weapon.damage) + mods.dmgBonus, tds.stats.W) * fnpFactor;
  const unsaved = attacks * unsavedPerAttack;
  const damage = unsaved * dmgPer;
  const totalWounds = target.wounds.reduce((a, b) => a + b, 0);
  const slain = Math.min(target.wounds.length, dmgPer >= tds.stats.W ? unsaved : damage / tds.stats.W);
  return {
    attacks,
    pHit: rolledHits + autoWounds,
    pWound: woundsPerAttack,
    pUnsaved: unsavedPerAttack,
    dmgPer,
    damage: Math.min(damage, totalWounds),
    slain,
    mods,
  };
}

// ---------------------------------------------------------------------------
// Damage allocation
// ---------------------------------------------------------------------------

export interface AllocationResult {
  lost: number;
  slain: number;
}

function pickModel(u: UnitState, W: number): number {
  let idx = -1;
  let lowest = Infinity;
  u.wounds.forEach((w, i) => {
    if (w < W && w < lowest) {
      lowest = w;
      idx = i;
    }
  });
  return idx >= 0 ? idx : 0;
}

/** One attack's damage: goes to a single model, excess is lost. */
export function allocateAttack(state: GameState, target: UnitState, dmg: number, fnpDice: Die[]): AllocationResult {
  if (target.wounds.length === 0) return { lost: 0, slain: 0 };
  const ds = getDs(target);
  const idx = pickModel(target, ds.stats.W);
  const fnp = ds.stats.fnp;
  let lost = 0;
  for (let k = 0; k < dmg; k++) {
    if (fnp) {
      const v = d6(state);
      const saved = v >= fnp;
      fnpDice.push({ v, o: saved ? 'success' : 'fail' });
      if (saved) continue;
    }
    target.wounds[idx] -= 1;
    lost++;
    if (target.wounds[idx] <= 0) {
      target.wounds.splice(idx, 1);
      return { lost, slain: 1 };
    }
  }
  return { lost, slain: 0 };
}

/** Mortal wounds spill over from model to model. */
export function allocateMortal(state: GameState, target: UnitState, n: number, fnpDice: Die[]): AllocationResult {
  const ds = getDs(target);
  let lost = 0;
  let slain = 0;
  for (let k = 0; k < n && target.wounds.length > 0; k++) {
    if (ds.stats.fnp) {
      const v = d6(state);
      const saved = v >= ds.stats.fnp;
      fnpDice.push({ v, o: saved ? 'success' : 'fail' });
      if (saved) continue;
    }
    const idx = pickModel(target, ds.stats.W);
    target.wounds[idx] -= 1;
    lost++;
    if (target.wounds[idx] <= 0) {
      target.wounds.splice(idx, 1);
      slain++;
    }
  }
  return { lost, slain };
}

// ---------------------------------------------------------------------------
// Rolling an attack sequence
// ---------------------------------------------------------------------------

export function resolveWeapon(state: GameState, ctx: AttackContext): WeaponResolution {
  const { weapon, target } = ctx;
  const tds = getDs(target);
  const mods = computeMods(state, ctx);
  const steps: ResolutionStep[] = [];

  // ---- Attacks
  let attacks = 0;
  const atkDice: Die[] = [];
  for (let m = 0; m < ctx.attackers; m++) {
    const r = rollExpr(state, weapon.attacks);
    attacks += r.total;
    for (const f of r.faces) atkDice.push({ v: f, o: 'auto' });
  }
  const rf = weaponAbility(weapon, 'rapidFire');
  const rfExtra = rf ? (rf.value ?? 1) * ctx.halfRange : 0;
  const blast = weaponHas(weapon, 'blast') ? Math.floor(target.wounds.length / 5) * ctx.attackers : 0;
  attacks += rfExtra + blast;
  const ac = attackCount(ctx);
  steps.push({
    label: 'Attacks',
    rule: isRandomExpr(weapon.attacks) ? `${ac.text} — roll for the number of attacks` : ac.text,
    dice: atkDice,
    result: `${attacks} attack${attacks === 1 ? '' : 's'}`,
  });

  // ---- Hit
  let normalHits = 0;
  let critHits = 0;
  const hitDice: Die[] = [];
  if (weaponHas(weapon, 'spray')) {
    normalHits = attacks;
    steps.push({ label: 'Hit rolls', rule: 'SPRAY — every attack hits automatically', dice: [], result: `${attacks} automatic hits` });
  } else {
    const need = clampNeed(weapon.skill - mods.hitMod);
    for (let i = 0; i < attacks; i++) {
      let v = d6(state);
      let rr: number | undefined;
      if (v === 1 && mods.rerollHit1) {
        rr = v;
        v = d6(state);
      }
      const crit = v === 6;
      const ok = crit || (v !== 1 && v >= need);
      hitDice.push({ v, o: crit ? 'crit' : ok ? 'success' : 'fail', rr });
      if (crit) critHits++;
      else if (ok) normalHits++;
    }
    const skillName = weapon.type === 'melee' ? 'WS' : 'BS';
    const notes = [...mods.hitNotes];
    if (mods.rerollHit1) notes.push(mods.rerollHit1);
    steps.push({
      label: 'Hit rolls',
      rule: `${skillName} ${weapon.skill}+ → need ${need >= 7 ? '6' : need}+${notes.length ? ' · ' + notes.join(' · ') : ''}`,
      dice: hitDice,
      result: `${normalHits + critHits} hit${normalHits + critHits === 1 ? '' : 's'}${critHits ? ` (${critHits} critical)` : ''}`,
    });
  }
  const chain = weaponAbility(weapon, 'chainHits')?.value ?? 0;
  const extraHits = critHits * chain;
  const killshot = weaponHas(weapon, 'killshot');
  const autoWounds = killshot ? critHits : 0;
  const toWound = normalHits + (killshot ? 0 : critHits) + extraHits;

  // ---- Wound
  const wNeed = clampNeed(mods.woundBase - mods.woundMod);
  let normalWounds = 0;
  let critWounds = 0;
  const woundDice: Die[] = [];
  for (let i = 0; i < toWound; i++) {
    let v = d6(state);
    let rr: number | undefined;
    const isCrit = (x: number) => x >= mods.critWoundOn;
    const okRoll = (x: number) => isCrit(x) || (x !== 1 && x >= wNeed);
    if (!okRoll(v) && (mods.rerollWound.kind === 'failed' || (mods.rerollWound.kind === 'ones' && v === 1))) {
      rr = v;
      v = d6(state);
    }
    const crit = isCrit(v);
    const ok = okRoll(v);
    woundDice.push({ v, o: crit ? 'crit' : ok ? 'success' : 'fail', rr });
    if (crit) critWounds++;
    else if (ok) normalWounds++;
  }
  const wNotes = [...mods.woundNotes];
  if (mods.rerollWound.note) wNotes.push(mods.rerollWound.note);
  if (mods.critWoundOn < 6) wNotes.push(`BANE: critical on ${mods.critWoundOn}+`);
  const extras: string[] = [];
  if (extraHits) extras.push(`+${extraHits} CHAIN HITS`);
  if (autoWounds) extras.push(`${autoWounds} auto-wound${autoWounds === 1 ? '' : 's'} (KILLSHOT)`);
  steps.push({
    label: 'Wound rolls',
    rule: `${woundRule(weapon.strength, tds.stats.T)} → need ${wNeed}+${wNotes.length ? ' · ' + wNotes.join(' · ') : ''}${extras.length ? ' · ' + extras.join(' · ') : ''}`,
    dice: woundDice,
    result: `${normalWounds + critWounds + autoWounds} wound${normalWounds + critWounds + autoWounds === 1 ? '' : 's'}${critWounds ? ` (${critWounds} critical)` : ''}`,
  });

  // ---- Saves
  const rupture = weaponHas(weapon, 'rupture');
  const ruptured = rupture ? critWounds : 0;
  const toSave = normalWounds + autoWounds + (rupture ? 0 : critWounds);
  const saveDice: Die[] = [];
  let failed = 0;
  for (let i = 0; i < toSave; i++) {
    const v = d6(state);
    const ok = mods.saveNeed < 7 && v !== 1 && v >= mods.saveNeed;
    saveDice.push({ v, o: ok ? 'success' : 'fail' });
    if (!ok) failed++;
  }
  const sNotes = [...mods.saveNotes];
  if (ruptured) sNotes.push(`${ruptured} RUPTURE wound${ruptured === 1 ? '' : 's'} cannot be saved`);
  steps.push({
    label: `${tds.name} save`,
    rule: `${sNotes.join(' · ')} → ${mods.saveNeed >= 7 ? 'no save possible' : `need ${mods.saveNeed}+`}`,
    dice: saveDice,
    result: `${toSave - failed} saved, ${failed + ruptured} unsaved`,
  });

  // ---- Damage
  const dmgDice: Die[] = [];
  const fnpDice: Die[] = [];
  let damage = 0;
  let slain = 0;
  const unsaved = failed + ruptured;
  for (let i = 0; i < unsaved && target.wounds.length > 0; i++) {
    const r = rollExpr(state, weapon.damage);
    for (const f of r.faces) dmgDice.push({ v: f, o: 'auto' });
    const dmg = r.total + mods.dmgBonus;
    const res = allocateAttack(state, target, dmg, fnpDice);
    damage += res.lost;
    slain += res.slain;
  }
  if (unsaved > 0) {
    steps.push({
      label: 'Damage',
      rule: `${weapon.damage} damage per unsaved attack${mods.dmgNote ? ' · ' + mods.dmgNote : ''}${isRandomExpr(weapon.damage) ? ' — roll for each' : ''} · excess damage on a model is lost`,
      dice: dmgDice,
      result: `${damage} wound${damage === 1 ? '' : 's'} lost`,
    });
  }
  if (fnpDice.length) {
    steps.push({
      label: 'Feel No Pain',
      rule: `${tds.name} rolls ${mods.fnp}+ to ignore each wound`,
      dice: fnpDice,
      result: `${fnpDice.filter((d) => d.o === 'success').length} wound(s) ignored`,
    });
  }

  return {
    weaponName: weapon.name,
    weaponId: weapon.id,
    attackers: ctx.attackers,
    attacks,
    steps,
    damage,
    slain,
  };
}

export function meleeWeapons(u: UnitState): Weapon[] {
  return getDs(u).weapons.map(getWeapon).filter((w) => w.type === 'melee');
}

export function rangedWeapons(u: UnitState): Weapon[] {
  return getDs(u).weapons.map(getWeapon).filter((w) => w.type === 'ranged');
}
