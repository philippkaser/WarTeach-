// Core data types for the WarTeach rules engine.
// Everything in GameState is plain JSON so it can be cloned, sent over the
// network and replayed deterministically from a seed + action list.

export type PlayerId = 0 | 1;
export type FactionId = 'ashen' | 'maw' | 'gilded';

export type Phase = 'deploy' | 'command' | 'movement' | 'shooting' | 'charge' | 'fight' | 'gameover';
export const TURN_PHASES: Phase[] = ['command', 'movement', 'shooting', 'charge', 'fight'];

export type WeaponAbilityKind =
  | 'assault' // can shoot after Advancing
  | 'heavy' // +1 to Hit if the unit Remained Stationary
  | 'pistol' // can shoot while in Engagement Range (at engaged units only)
  | 'rapidFire' // +X attacks at half range
  | 'blast' // +1 attack per 5 models in the target unit
  | 'spray' // automatically hits
  | 'killshot' // Critical Hits automatically wound
  | 'chainHits' // Critical Hits score X extra hits
  | 'rupture' // Critical Wounds ignore saving throws
  | 'twin' // re-roll the Wound roll
  | 'searing' // +X Damage at half range
  | 'bane' // Critical Wound on N+ against a keyword
  | 'ignoresCover' // target never gets the Benefit of Cover
  | 'indirect' // can target units that are not visible (-1 to Hit, target gets cover)
  | 'lance'; // +1 to Wound on the turn this unit charged

export interface WeaponAbility {
  kind: WeaponAbilityKind;
  value?: number;
  keyword?: string;
}

export interface Weapon {
  id: string;
  name: string;
  type: 'ranged' | 'melee';
  range: number; // inches (0 for melee)
  attacks: string; // dice expression, e.g. "2", "D6", "D6+1"
  skill: number; // BS or WS, e.g. 3 means 3+
  strength: number;
  ap: number; // 0, -1, -2 ...
  damage: string; // dice expression
  abilities: WeaponAbility[];
}

export type UnitAbilityId =
  | 'steadyRanks'
  | 'emberWard'
  | 'targetLock'
  | 'rallyBanner'
  | 'damagedProfile'
  | 'skitter'
  | 'ferocious'
  | 'broodLink'
  | 'regenerate'
  | 'acidBlood'
  | 'stalker'
  | 'reanimate'
  | 'phaseShield'
  | 'overseer'
  | 'grenades';

export interface UnitAbility {
  id: UnitAbilityId;
  name: string;
  text: string;
}

export interface Stats {
  M: number; // Move (inches)
  T: number; // Toughness
  Sv: number; // Save (3 means 3+)
  W: number; // Wounds per model
  Ld: number; // Leadership (6 means 6+ on 2D6)
  OC: number; // Objective Control per model
  inv?: number; // Invulnerable save
  fnp?: number; // Feel No Pain
}

export type ModelKind =
  | 'warden'
  | 'knight'
  | 'gunner'
  | 'castellan'
  | 'walker'
  | 'skitter'
  | 'rendclaw'
  | 'spitter'
  | 'matriarch'
  | 'bilegut'
  | 'automaton'
  | 'lancer'
  | 'phasewing'
  | 'overseer'
  | 'colossus';

export interface Datasheet {
  id: string;
  faction: FactionId;
  name: string;
  role: 'Battleline' | 'Character' | 'Infantry' | 'Elite' | 'Heavy Support' | 'Monster' | 'Vehicle' | 'Fast Attack';
  points: number;
  models: number;
  stats: Stats;
  keywords: string[];
  weapons: string[];
  abilities: UnitAbility[];
  baseRadius: number; // inches
  modelKind: ModelKind;
  maxPerArmy: number;
  lore: string;
  tip: string; // how to use the unit, shown to learners
}

export interface Faction {
  id: FactionId;
  name: string;
  tagline: string;
  lore: string;
  playstyle: string;
  colors: { primary: string; secondary: string; accent: string; glow: string };
}

export interface TerrainPiece {
  id: string;
  kind: 'ruin' | 'barricade' | 'rocks' | 'crater';
  x: number;
  y: number;
  w: number; // full width along local x
  h: number; // full depth along local y
  rot: number; // radians
  height: number; // visual height in inches
}

export interface Objective {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface PlayerState {
  name: string;
  faction: FactionId;
  cp: number;
  vp: number;
  ai: boolean;
}

export type MoveMode = 'none' | 'normal' | 'advance' | 'fallback' | 'stationary';

export interface UnitState {
  id: string;
  ds: string; // datasheet id
  owner: PlayerId;
  x: number;
  y: number;
  facing: number; // radians (visual only)
  wounds: number[]; // remaining wounds of each surviving model
  startModels: number;
  deployed: boolean;
  moved: MoveMode;
  moveDone: boolean;
  advanceRoll: number | null;
  firedWeapons: string[];
  shotDone: boolean;
  chargeRoll: number | null;
  chargeAttempted: boolean;
  charged: boolean;
  chargeTarget: string | null;
  fought: boolean;
  battleShocked: boolean;
  shockTestPending: boolean;
  shockFailedThisPhase: boolean;
}

export type DieOutcome = 'success' | 'fail' | 'crit' | 'auto';

export interface Die {
  v: number;
  o: DieOutcome;
  rr?: number; // the value this die was re-rolled from
}

export interface ResolutionStep {
  label: string; // "Hit rolls"
  rule: string; // "BS 3+ — need 3+ (+1 Heavy)"
  dice: Die[];
  result: string; // "9 hits (2 critical)"
}

export interface WeaponResolution {
  weaponName: string;
  weaponId: string;
  attackers: number;
  attacks: number;
  steps: ResolutionStep[];
  damage: number;
  slain: number;
}

export interface Resolution {
  seq: number;
  kind: 'shoot' | 'fight' | 'grenade' | 'charge' | 'shock' | 'advance' | 'rolloff' | 'regen';
  player: PlayerId;
  title: string;
  attackerId?: string;
  targetId?: string;
  weapons: WeaponResolution[];
  steps: ResolutionStep[]; // for simple rolls (charge, shock, advance...)
  summary: string;
  success?: boolean;
}

export interface LogEntry {
  round: number;
  player: PlayerId | null;
  phase: Phase;
  text: string;
  kind: 'info' | 'move' | 'shoot' | 'fight' | 'charge' | 'score' | 'shock' | 'strat' | 'death' | 'system';
}

export interface GameConfig {
  seed: number;
  players: [PlayerSetup, PlayerSetup];
  maxRounds: number;
  mapId: string;
  scenario?: 'standard' | 'tutorial';
}

export interface PlayerSetup {
  name: string;
  faction: FactionId;
  roster: string[]; // datasheet ids (repeat for multiples)
  ai: boolean;
}

export interface FightState {
  step: 'first' | 'remaining';
  picker: PlayerId | null; // null = no eligible units remain
}

export interface GameState {
  version: 1;
  config: GameConfig;
  rng: number;
  board: { w: number; h: number };
  deployDepth: number;
  terrain: TerrainPiece[];
  objectives: Objective[];
  players: [PlayerState, PlayerState];
  units: UnitState[];
  round: number;
  maxRounds: number;
  firstPlayer: PlayerId;
  active: PlayerId;
  phase: Phase;
  deployNext: PlayerId;
  fight: FightState | null;
  stratsUsed: string[];
  log: LogEntry[];
  resolution: Resolution | null;
  seq: number;
  winner: PlayerId | 'draw' | null;
  endReason: string | null;
  actionCount: number;
}

export type Action =
  | { type: 'deploy'; unitId: string; x: number; y: number }
  | { type: 'autoDeploy'; player: PlayerId }
  | { type: 'shockTest'; unitId: string }
  | { type: 'holdFast'; unitId: string }
  | { type: 'endCommand' }
  | { type: 'advance'; unitId: string }
  | { type: 'rerollAdvance'; unitId: string }
  | { type: 'move'; unitId: string; x: number; y: number; mode: 'normal' | 'advance' | 'fallback' }
  | { type: 'stationary'; unitId: string }
  | { type: 'shoot'; unitId: string; weaponIds: string[]; targetId: string }
  | { type: 'holdFire'; unitId: string }
  | { type: 'grenade'; unitId: string; targetId: string }
  | { type: 'charge'; unitId: string; targetId: string }
  | { type: 'rerollCharge'; unitId: string }
  | { type: 'fight'; unitId: string; weaponId: string; targetId: string; counter?: boolean }
  | { type: 'endPhase' }
  | { type: 'concede'; player: PlayerId };

export interface Envelope {
  by: PlayerId;
  action: Action;
}
