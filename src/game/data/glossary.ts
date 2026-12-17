import type { WeaponAbility, WeaponAbilityKind } from '../types';

export const STAT_INFO: Record<string, { name: string; short: string; text: string }> = {
  M: { name: 'Move', short: 'M', text: 'How many inches the unit can move in the Movement phase. Advancing adds a D6 roll on top.' },
  T: { name: 'Toughness', short: 'T', text: "How hard the model is to wound. Compared against the attack's Strength to find the Wound roll you need." },
  Sv: { name: 'Save', short: 'SV', text: "The armour save. Roll this or higher on a D6 to ignore a wound. The weapon's AP makes it worse." },
  W: { name: 'Wounds', short: 'W', text: 'How much damage each model can take before it is destroyed.' },
  Ld: { name: 'Leadership', short: 'LD', text: 'Roll 2D6 and score this or more to pass a Battle-shock test.' },
  OC: { name: 'Objective Control', short: 'OC', text: "Each model's contribution to controlling an objective. The side with the higher total OC within 3\" controls it." },
  inv: { name: 'Invulnerable Save', short: 'INV', text: 'A special save that is never worsened by AP. You use whichever save is better.' },
  fnp: { name: 'Feel No Pain', short: 'FNP', text: 'Each time this model would lose a wound, roll a D6: on this value or higher, that wound is ignored.' },
};

export const WEAPON_STAT_INFO: Record<string, { name: string; text: string }> = {
  range: { name: 'Range', text: 'Maximum distance (in inches) to the target. Melee weapons can only be used in the Fight phase.' },
  A: { name: 'Attacks', text: 'How many attack dice each model rolls with this weapon.' },
  skill: { name: 'Ballistic / Weapon Skill', text: 'The Hit roll needed: roll this or higher on a D6. A 1 always fails, a 6 always hits (Critical Hit).' },
  S: { name: 'Strength', text: "Compared to the target's Toughness to find the Wound roll needed." },
  AP: { name: 'Armour Penetration', text: "Worsens the target's armour save. AP-2 turns a 3+ save into a 5+." },
  D: { name: 'Damage', text: 'How many wounds each unsaved attack inflicts. Excess damage on a model is lost.' },
};

export const ABILITY_INFO: Record<WeaponAbilityKind, { name: string; text: string }> = {
  assault: { name: 'ASSAULT', text: 'Can be fired even if the unit Advanced this turn.' },
  heavy: { name: 'HEAVY', text: 'Add 1 to Hit rolls if the unit Remained Stationary this turn.' },
  pistol: { name: 'PISTOL', text: 'Can be fired while the unit is in Engagement Range — but only at enemy units it is engaged with.' },
  rapidFire: { name: 'RAPID FIRE', text: 'Each model makes X extra attacks if the target is within half the weapon\'s range.' },
  blast: { name: 'BLAST', text: 'Add 1 to the Attacks for every 5 models in the target unit.' },
  spray: { name: 'SPRAY', text: 'Attacks automatically hit — no Hit roll is made.' },
  killshot: { name: 'KILLSHOT', text: 'A Critical Hit (unmodified 6) automatically wounds the target.' },
  chainHits: { name: 'CHAIN HITS', text: 'Each Critical Hit (unmodified 6) scores X additional hits.' },
  rupture: { name: 'RUPTURE', text: 'A Critical Wound (unmodified 6) cannot be saved — no armour or invulnerable save is allowed.' },
  twin: { name: 'TWIN', text: 'You can re-roll the Wound roll for this weapon.' },
  searing: { name: 'SEARING', text: 'Add X to the Damage if the target is within half the weapon\'s range.' },
  bane: { name: 'BANE', text: 'Against units with the given keyword, a Wound roll of N+ (unmodified) is a Critical Wound.' },
  ignoresCover: { name: 'IGNORES COVER', text: 'The target never receives the Benefit of Cover against this weapon.' },
  indirect: { name: 'INDIRECT FIRE', text: 'Can target units that are not visible. If the target is not visible: -1 to Hit and the target gets the Benefit of Cover.' },
  lance: { name: 'LANCE', text: 'Add 1 to Wound rolls if the unit made a Charge move this turn.' },
};

export function abilityLabel(a: WeaponAbility): string {
  const info = ABILITY_INFO[a.kind];
  if (a.kind === 'bane') return `BANE ${a.keyword} ${a.value}+`;
  if (a.value !== undefined) return `${info.name} ${a.value}`;
  return info.name;
}

export interface StratagemInfo {
  id: string;
  name: string;
  cp: number;
  phase: string;
  when: string;
  effect: string;
}

export const STRATAGEMS: StratagemInfo[] = [
  {
    id: 'reroll',
    name: 'Tactical Re-roll',
    cp: 1,
    phase: 'Movement / Charge',
    when: 'After you make an Advance roll or a Charge roll.',
    effect: 'Re-roll that roll.',
  },
  {
    id: 'holdFast',
    name: 'Hold Fast!',
    cp: 1,
    phase: 'Command',
    when: 'After one of your units fails a Battle-shock test.',
    effect: 'That unit is not Battle-shocked after all.',
  },
  {
    id: 'frag',
    name: 'Frag Volley',
    cp: 1,
    phase: 'Shooting',
    when: 'One of your GRENADES units that has not shot and is not in Engagement Range.',
    effect: 'Pick a visible enemy unit within 8". Roll six D6: each 4+ inflicts 1 mortal wound. The unit then counts as having shot.',
  },
  {
    id: 'counter',
    name: 'Counter-strike',
    cp: 2,
    phase: 'Fight',
    when: 'When it is your opponent\'s turn to pick a unit to fight.',
    effect: 'Pick one of your eligible units — it fights right now instead.',
  },
];

export const PHASE_INFO: Record<string, { title: string; summary: string; steps: string[] }> = {
  deploy: {
    title: 'Deployment',
    summary: 'Players take turns placing one unit at a time inside their deployment zone.',
    steps: [
      'Pick one of your undeployed units in the roster panel.',
      'Click inside your glowing deployment zone to place it.',
      'Ruins give cover; open ground gives clear firing lanes. Plan ahead!',
    ],
  },
  command: {
    title: 'Command Phase',
    summary: 'Both players gain 1 Command Point (CP). Damaged units test their nerve, then you score objectives.',
    steps: [
      'Both players gain 1 CP to spend on Stratagems.',
      'Units below half strength must pass a Battle-shock test (2D6 ≥ Leadership) or become Battle-shocked (OC 0).',
      'From round 2, score 5 VP for every objective you control (max 15).',
    ],
  },
  movement: {
    title: 'Movement Phase',
    summary: 'Move each of your units up to its Move (M) characteristic — or Advance for extra distance.',
    steps: [
      'Normal Move: up to M inches.',
      'Advance: roll a D6 and add it to M — but the unit cannot shoot (except ASSAULT weapons) or charge.',
      'Units in Engagement Range can only Fall Back (then they can\'t shoot or charge) or stay put.',
      'You can never end a move within 1" (Engagement Range) of an enemy.',
    ],
  },
  shooting: {
    title: 'Shooting Phase',
    summary: 'Each unit can shoot at visible enemy units within range of its weapons.',
    steps: [
      'Select a unit, tick the weapons to fire, then click an enemy target.',
      'Hit roll ≥ BS → Wound roll (Strength vs Toughness) → target makes Saving throws → apply Damage.',
      'Targets in or behind terrain get the Benefit of Cover: +1 to their armour save.',
    ],
  },
  charge: {
    title: 'Charge Phase',
    summary: 'Units within 12" of an enemy can attempt to charge into combat.',
    steps: [
      'Pick a unit and an enemy target within 12".',
      'Roll 2D6 — if the result is enough to reach Engagement Range (1"), the charge succeeds.',
      'Charging units Fight First and some weapons (LANCE) get bonuses.',
      'Units that Advanced or Fell Back cannot charge.',
    ],
  },
  fight: {
    title: 'Fight Phase',
    summary: 'Units in Engagement Range fight with their melee weapons.',
    steps: [
      'Units that charged this turn fight first.',
      'Then players alternate picking units to fight — starting with the player whose turn it is NOT.',
      'Melee attacks use Weapon Skill (WS) and follow the same Hit → Wound → Save → Damage sequence.',
    ],
  },
  gameover: { title: 'Battle Over', summary: 'The battle is decided.', steps: [] },
};

export const WOUND_TABLE_TEXT = [
  { cond: 'S ≥ 2× T', need: 2 },
  { cond: 'S > T', need: 3 },
  { cond: 'S = T', need: 4 },
  { cond: 'S < T', need: 5 },
  { cond: 'S ≤ ½ T', need: 6 },
];
