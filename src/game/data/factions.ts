import type { Datasheet, Faction, FactionId, Weapon } from '../types';

// ---------------------------------------------------------------------------
// FACTIONS
// All factions, units and rules here are original to WarTeach. They use the
// classic tabletop wargame stat-line (Move, Toughness, Save, Wounds,
// Leadership, Objective Control) so the skills you learn transfer to the
// tabletop games of the genre.
// ---------------------------------------------------------------------------

export const FACTIONS: Record<FactionId, Faction> = {
  ashen: {
    id: 'ashen',
    name: 'The Ashen Legion',
    tagline: 'Few in number. Clad in ember-forged plate. Utterly unbreakable.',
    lore:
      'When the core worlds burned, the Legion rose from their ashes — gene-forged warrior-monks bound by oaths older than the stars they defend. Every legionary is worth ten lesser soldiers, and every loss is mourned in fire.',
    playstyle:
      'ELITE. Few, tough models with great saves. Every model counts — use cover, hold objectives and make each shot land.',
    colors: { primary: '#5d5a55', secondary: '#a8762f', accent: '#d9ccb0', glow: '#ff7a2f' },
  },
  maw: {
    id: 'maw',
    name: 'The Verdant Maw',
    tagline: 'A tide of chitin and hunger that devours worlds whole.',
    lore:
      'The Maw arrives as spores on a dying wind. Within a season the forests writhe, the oceans clot, and the swarm awakens — countless bio-forms bound by a single, ravenous will.',
    playstyle:
      'HORDE. Fast, numerous and brutal up close. Swarm objectives with cheap bodies and drown the enemy in melee.',
    colors: { primary: '#3d5a2a', secondary: '#1c2626', accent: '#d8d0ae', glow: '#b8ff3c' },
  },
  gilded: {
    id: 'gilded',
    name: 'The Gilded Concord',
    tagline: 'Deathless engines of a forgotten golden age.',
    lore:
      'Beneath the dunes of a thousand dead worlds, the Concord wakes. Its legions of living metal remember an empire that ruled the stars — and they intend to rule them again.',
    playstyle:
      'RESILIENT. Durable machines that rebuild themselves. Advance relentlessly and out-last your foe in a war of attrition.',
    colors: { primary: '#34383e', secondary: '#c9a24a', accent: '#e8dcc0', glow: '#3ee8ff' },
  },
};

// ---------------------------------------------------------------------------
// WEAPONS
// ---------------------------------------------------------------------------

const w = (wp: Weapon): Weapon => wp;

export const WEAPONS: Record<string, Weapon> = {
  // --- Ashen Legion ---------------------------------------------------------
  cinder_rifle: w({ id: 'cinder_rifle', name: 'Cinder Rifle', type: 'ranged', range: 24, attacks: '2', skill: 3, strength: 4, ap: -1, damage: '1', abilities: [] }),
  oath_blade: w({ id: 'oath_blade', name: 'Oath Blade', type: 'melee', range: 0, attacks: '3', skill: 3, strength: 4, ap: 0, damage: '1', abilities: [] }),
  brand_pistol: w({ id: 'brand_pistol', name: 'Brand Pistol', type: 'ranged', range: 12, attacks: '1', skill: 3, strength: 5, ap: -1, damage: '1', abilities: [{ kind: 'pistol' }] }),
  searing_glaive: w({ id: 'searing_glaive', name: 'Searing Glaive', type: 'melee', range: 0, attacks: '4', skill: 3, strength: 6, ap: -2, damage: '2', abilities: [{ kind: 'lance' }] }),
  pyre_lance: w({ id: 'pyre_lance', name: 'Pyre Lance', type: 'ranged', range: 36, attacks: '1', skill: 3, strength: 10, ap: -3, damage: 'D6', abilities: [{ kind: 'heavy' }] }),
  armoured_fists: w({ id: 'armoured_fists', name: 'Armoured Fists', type: 'melee', range: 0, attacks: '2', skill: 4, strength: 4, ap: 0, damage: '1', abilities: [] }),
  relic_carbine: w({ id: 'relic_carbine', name: 'Relic Carbine', type: 'ranged', range: 24, attacks: '3', skill: 2, strength: 5, ap: -1, damage: '2', abilities: [] }),
  castellan_blade: w({ id: 'castellan_blade', name: 'Castellan Blade', type: 'melee', range: 0, attacks: '5', skill: 2, strength: 6, ap: -2, damage: '2', abilities: [{ kind: 'killshot' }] }),
  inferno_projector: w({ id: 'inferno_projector', name: 'Inferno Projector', type: 'ranged', range: 12, attacks: 'D6', skill: 0, strength: 5, ap: -1, damage: '1', abilities: [{ kind: 'spray' }, { kind: 'ignoresCover' }] }),
  twin_autocannon: w({ id: 'twin_autocannon', name: 'Twin Autocannon', type: 'ranged', range: 36, attacks: '4', skill: 3, strength: 8, ap: -1, damage: '2', abilities: [{ kind: 'twin' }] }),
  siege_fist: w({ id: 'siege_fist', name: 'Siege Fist', type: 'melee', range: 0, attacks: '4', skill: 3, strength: 12, ap: -2, damage: '3', abilities: [] }),

  // --- Verdant Maw ----------------------------------------------------------
  spine_flinger: w({ id: 'spine_flinger', name: 'Spine Flinger', type: 'ranged', range: 18, attacks: '1', skill: 4, strength: 5, ap: 0, damage: '1', abilities: [{ kind: 'assault' }] }),
  chitin_claws: w({ id: 'chitin_claws', name: 'Chitin Claws', type: 'melee', range: 0, attacks: '2', skill: 4, strength: 3, ap: 0, damage: '1', abilities: [] }),
  scything_talons: w({ id: 'scything_talons', name: 'Scything Talons', type: 'melee', range: 0, attacks: '5', skill: 3, strength: 5, ap: -2, damage: '1', abilities: [{ kind: 'chainHits', value: 1 }] }),
  venom_cannon: w({ id: 'venom_cannon', name: 'Venom Cannon', type: 'ranged', range: 30, attacks: '2', skill: 4, strength: 8, ap: -2, damage: '2', abilities: [{ kind: 'bane', keyword: 'VEHICLE', value: 4 }, { kind: 'rupture' }] }),
  spitter_claws: w({ id: 'spitter_claws', name: 'Hooked Claws', type: 'melee', range: 0, attacks: '2', skill: 4, strength: 4, ap: 0, damage: '1', abilities: [] }),
  neural_shriek: w({ id: 'neural_shriek', name: 'Neural Shriek', type: 'ranged', range: 18, attacks: '3', skill: 3, strength: 6, ap: -2, damage: '2', abilities: [{ kind: 'rupture' }] }),
  bone_scythes: w({ id: 'bone_scythes', name: 'Bone Scythes', type: 'melee', range: 0, attacks: '6', skill: 2, strength: 7, ap: -2, damage: '2', abilities: [] }),
  bile_mortar: w({ id: 'bile_mortar', name: 'Bile Mortar', type: 'ranged', range: 36, attacks: 'D6+1', skill: 4, strength: 8, ap: -2, damage: '2', abilities: [{ kind: 'blast' }, { kind: 'indirect' }] }),
  crushing_maw: w({ id: 'crushing_maw', name: 'Crushing Maw', type: 'melee', range: 0, attacks: '4', skill: 4, strength: 9, ap: -2, damage: '3', abilities: [] }),

  // --- Gilded Concord -------------------------------------------------------
  arc_caster: w({ id: 'arc_caster', name: 'Arc Caster', type: 'ranged', range: 24, attacks: '1', skill: 3, strength: 5, ap: -1, damage: '1', abilities: [{ kind: 'rapidFire', value: 1 }, { kind: 'killshot' }] }),
  bayonet_blade: w({ id: 'bayonet_blade', name: 'Bayonet Blade', type: 'melee', range: 0, attacks: '1', skill: 4, strength: 4, ap: 0, damage: '1', abilities: [] }),
  phase_lance_gun: w({ id: 'phase_lance_gun', name: 'Phase Carbine', type: 'ranged', range: 18, attacks: '2', skill: 3, strength: 6, ap: -1, damage: '1', abilities: [{ kind: 'assault' }] }),
  lance_strike: w({ id: 'lance_strike', name: 'Gilded Lance', type: 'melee', range: 0, attacks: '3', skill: 3, strength: 7, ap: -2, damage: '2', abilities: [{ kind: 'lance' }] }),
  rift_carbine: w({ id: 'rift_carbine', name: 'Rift Carbine', type: 'ranged', range: 18, attacks: '2', skill: 3, strength: 5, ap: 0, damage: '1', abilities: [{ kind: 'assault' }, { kind: 'chainHits', value: 1 }] }),
  wing_blades: w({ id: 'wing_blades', name: 'Wing Blades', type: 'melee', range: 0, attacks: '3', skill: 3, strength: 5, ap: -1, damage: '1', abilities: [] }),
  staff_of_ruin: w({ id: 'staff_of_ruin', name: 'Staff of Ruin (beam)', type: 'ranged', range: 18, attacks: '2', skill: 2, strength: 7, ap: -2, damage: '2', abilities: [{ kind: 'ignoresCover' }] }),
  ruin_staff_melee: w({ id: 'ruin_staff_melee', name: 'Staff of Ruin (strike)', type: 'melee', range: 0, attacks: '3', skill: 2, strength: 6, ap: -2, damage: '2', abilities: [] }),
  solar_beam: w({ id: 'solar_beam', name: 'Solar Beam', type: 'ranged', range: 36, attacks: '2', skill: 3, strength: 12, ap: -3, damage: 'D6', abilities: [{ kind: 'searing', value: 2 }] }),
  particle_array: w({ id: 'particle_array', name: 'Particle Arrays', type: 'ranged', range: 24, attacks: '6', skill: 4, strength: 5, ap: -1, damage: '1', abilities: [] }),
  colossus_tread: w({ id: 'colossus_tread', name: 'Crushing Bulk', type: 'melee', range: 0, attacks: '4', skill: 4, strength: 8, ap: -1, damage: '2', abilities: [] }),
};

// ---------------------------------------------------------------------------
// DATASHEETS
// ---------------------------------------------------------------------------

const ds = (d: Datasheet): Datasheet => d;

export const DATASHEETS: Record<string, Datasheet> = {
  // ===================== ASHEN LEGION =====================
  oathsworn: ds({
    id: 'oathsworn', faction: 'ashen', name: 'Oathsworn Wardens', role: 'Battleline', points: 85, models: 5,
    stats: { M: 6, T: 4, Sv: 3, W: 2, Ld: 6, OC: 2 },
    keywords: ['INFANTRY', 'BATTLELINE', 'GRENADES'],
    weapons: ['cinder_rifle', 'oath_blade'],
    abilities: [
      { id: 'steadyRanks', name: 'Steady Ranks', text: 'If this unit Remained Stationary this turn, its ranged attacks get +1 to Hit.' },
    ],
    baseRadius: 0.63, modelKind: 'warden', maxPerArmy: 3,
    lore: 'Oathsworn stand where others flee. Each carries a cinder rifle blessed in the furnaces of their chapter-forge.',
    tip: 'Your workhorse. Park them on an objective, stay still for +1 to Hit, and let their 3+ save do the rest.',
  }),
  ember_knights: ds({
    id: 'ember_knights', faction: 'ashen', name: 'Ember Knights', role: 'Elite', points: 120, models: 3,
    stats: { M: 6, T: 5, Sv: 2, W: 3, Ld: 6, OC: 1, inv: 4 },
    keywords: ['INFANTRY', 'GRENADES'],
    weapons: ['brand_pistol', 'searing_glaive'],
    abilities: [
      { id: 'emberWard', name: 'Ember Ward', text: 'Models in this unit have a 4+ invulnerable save — it can never be worsened by AP.' },
    ],
    baseRadius: 0.8, modelKind: 'knight', maxPerArmy: 2,
    lore: 'Champions in burning plate whose glaives are quenched in the blood of heretics.',
    tip: 'Shock troops. Charge in — their Searing Glaives get +1 to Wound (LANCE) on the turn they charge.',
  }),
  pyre_gunners: ds({
    id: 'pyre_gunners', faction: 'ashen', name: 'Pyre Gunners', role: 'Heavy Support', points: 110, models: 3,
    stats: { M: 5, T: 4, Sv: 3, W: 2, Ld: 6, OC: 1 },
    keywords: ['INFANTRY'],
    weapons: ['pyre_lance', 'armoured_fists'],
    abilities: [
      { id: 'targetLock', name: 'Target Lock', text: 'Re-roll Hit rolls of 1 when shooting at MONSTER or VEHICLE units.' },
    ],
    baseRadius: 0.63, modelKind: 'gunner', maxPerArmy: 2,
    lore: 'The pyre lance fires a beam hot enough to melt a battle-tank into slag.',
    tip: 'Monster hunters. Keep them still (HEAVY: +1 to Hit) and point them at big targets — each hit deals D6 damage.',
  }),
  ash_castellan: ds({
    id: 'ash_castellan', faction: 'ashen', name: 'Ash Castellan', role: 'Character', points: 80, models: 1,
    stats: { M: 6, T: 4, Sv: 2, W: 5, Ld: 5, OC: 1, inv: 4 },
    keywords: ['INFANTRY', 'CHARACTER', 'GRENADES'],
    weapons: ['relic_carbine', 'castellan_blade'],
    abilities: [
      { id: 'rallyBanner', name: 'Rally Banner (Aura 6")', text: 'Friendly ASHEN LEGION units within 6" re-roll Hit rolls of 1 and add 1 to Battle-shock tests.' },
      { id: 'stalker', name: 'Shielded by the Ranks', text: 'While within 3" of another friendly unit, this unit can only be shot by enemy units within 12".' },
    ],
    baseRadius: 0.8, modelKind: 'castellan', maxPerArmy: 1,
    lore: 'Keeper of the chapter-fortress, bearer of the Ember Banner. Where the banner stands, the Legion does not break.',
    tip: 'A force multiplier. Keep friendly units inside the 6" aura and stay near them so the enemy cannot easily shoot you.',
  }),
  pyrewalker: ds({
    id: 'pyrewalker', faction: 'ashen', name: 'Pyrewalker', role: 'Vehicle', points: 160, models: 1,
    stats: { M: 7, T: 9, Sv: 2, W: 10, Ld: 6, OC: 3 },
    keywords: ['VEHICLE', 'WALKER'],
    weapons: ['inferno_projector', 'twin_autocannon', 'siege_fist'],
    abilities: [
      { id: 'damagedProfile', name: 'Damaged (1–3 wounds left)', text: 'While this model has 1–3 wounds remaining, subtract 1 from its Hit rolls.' },
    ],
    baseRadius: 1.6, modelKind: 'walker', maxPerArmy: 1,
    lore: 'An armoured war-engine piloted by a legionary too wounded to fight on foot — but far from finished.',
    tip: 'A tough anchor. Its Inferno Projector automatically hits (SPRAY) — perfect for burning swarms that rush you.',
  }),

  // ===================== VERDANT MAW =====================
  skitterlings: ds({
    id: 'skitterlings', faction: 'maw', name: 'Skitterlings', role: 'Battleline', points: 60, models: 10,
    stats: { M: 8, T: 3, Sv: 5, W: 1, Ld: 8, OC: 2 },
    keywords: ['INFANTRY', 'BATTLELINE', 'SWARM'],
    weapons: ['spine_flinger', 'chitin_claws'],
    abilities: [
      { id: 'skitter', name: 'Skitter', text: 'This unit can declare a charge in a turn in which it Advanced.' },
    ],
    baseRadius: 0.5, modelKind: 'skitter', maxPerArmy: 3,
    lore: 'The first wave. The Maw spends them like water — and there is always more water.',
    tip: 'Cheap bodies with high Objective Control (10 models × OC2 = 20!). Flood objectives and tie up enemy units.',
  }),
  rendclaws: ds({
    id: 'rendclaws', faction: 'maw', name: 'Rendclaws', role: 'Elite', points: 105, models: 3,
    stats: { M: 9, T: 5, Sv: 4, W: 3, Ld: 7, OC: 1, inv: 5 },
    keywords: ['INFANTRY'],
    weapons: ['scything_talons'],
    abilities: [
      { id: 'ferocious', name: 'Ferocious', text: 'Add 1 to Charge rolls made for this unit.' },
    ],
    baseRadius: 0.8, modelKind: 'rendclaw', maxPerArmy: 2,
    lore: 'Lithe killers that move faster than the eye can follow. Their talons shear through plate like paper.',
    tip: 'Pure melee. Their talons have CHAIN HITS 1 — every 6 to Hit scores an extra hit. Charge the juiciest target.',
  }),
  venomspitters: ds({
    id: 'venomspitters', faction: 'maw', name: 'Venomspitters', role: 'Heavy Support', points: 90, models: 3,
    stats: { M: 6, T: 5, Sv: 4, W: 3, Ld: 7, OC: 1 },
    keywords: ['INFANTRY'],
    weapons: ['venom_cannon', 'spitter_claws'],
    abilities: [
      { id: 'acidBlood', name: 'Acid Blood', text: 'Each time a model in this unit is destroyed by a melee attack, roll a D6: on a 4+ the attacking unit suffers 1 mortal wound.' },
    ],
    baseRadius: 0.8, modelKind: 'spitter', maxPerArmy: 2,
    lore: 'Living artillery that spits gobbets of corrosive bile — and bleeds acid when cut.',
    tip: 'Anti-armour. BANE (VEHICLE 4+) means a 4+ to Wound is a Critical Wound against vehicles, and RUPTURE skips their save!',
  }),
  brood_matriarch: ds({
    id: 'brood_matriarch', faction: 'maw', name: 'Brood Matriarch', role: 'Character', points: 120, models: 1,
    stats: { M: 8, T: 7, Sv: 3, W: 9, Ld: 6, OC: 3, inv: 5 },
    keywords: ['MONSTER', 'CHARACTER'],
    weapons: ['neural_shriek', 'bone_scythes'],
    abilities: [
      { id: 'broodLink', name: 'Brood Link (Aura 9")', text: 'Friendly VERDANT MAW units within 9" add 1 to their melee Hit rolls.' },
    ],
    baseRadius: 1.2, modelKind: 'matriarch', maxPerArmy: 1,
    lore: 'The will of the swarm made flesh. Where she walks, lesser beasts fight with terrible purpose.',
    tip: 'Lead from the front: the swarm hits harder in melee near her, and her Bone Scythes hit on 2+.',
  }),
  bilegut: ds({
    id: 'bilegut', faction: 'maw', name: 'Bilegut', role: 'Monster', points: 150, models: 1,
    stats: { M: 6, T: 10, Sv: 3, W: 14, Ld: 7, OC: 4, fnp: 6 },
    keywords: ['MONSTER'],
    weapons: ['bile_mortar', 'crushing_maw'],
    abilities: [
      { id: 'regenerate', name: 'Regenerating Mass', text: 'At the start of your Command phase, this model regains up to D3 lost wounds. It also has Feel No Pain 6+.' },
    ],
    baseRadius: 1.8, modelKind: 'bilegut', maxPerArmy: 1,
    lore: 'A walking siege-engine of swollen flesh, lobbing bile over walls to melt whatever hides behind them.',
    tip: 'The Bile Mortar has INDIRECT FIRE — it can hit targets it cannot see (at -1 to Hit). Hide it and bombard.',
  }),

  // ===================== GILDED CONCORD =====================
  automatons: ds({
    id: 'automatons', faction: 'gilded', name: 'Concord Automatons', role: 'Battleline', points: 100, models: 10,
    stats: { M: 5, T: 4, Sv: 3, W: 1, Ld: 7, OC: 2 },
    keywords: ['INFANTRY', 'BATTLELINE'],
    weapons: ['arc_caster', 'bayonet_blade'],
    abilities: [
      { id: 'reanimate', name: 'Self-Repair Protocols', text: 'At the start of your Command phase, roll a D6 for each destroyed model in this unit (if the unit is not wiped out): on a 5+ that model returns.' },
    ],
    baseRadius: 0.63, modelKind: 'automaton', maxPerArmy: 3,
    lore: 'Rank upon rank of gilded soldiers, rising again and again from wounds that should have ended them.',
    tip: 'Slow but relentless. Their Arc Casters have KILLSHOT — every 6 to Hit wounds automatically. Fallen models can stand back up!',
  }),
  gilded_lancers: ds({
    id: 'gilded_lancers', faction: 'gilded', name: 'Gilded Lancers', role: 'Fast Attack', points: 110, models: 3,
    stats: { M: 10, T: 5, Sv: 3, W: 3, Ld: 7, OC: 1 },
    keywords: ['MOUNTED', 'FLY'],
    weapons: ['phase_lance_gun', 'lance_strike'],
    abilities: [
      { id: 'ferocious', name: 'Grav-Thrust', text: 'Add 1 to Charge rolls made for this unit.' },
    ],
    baseRadius: 0.95, modelKind: 'lancer', maxPerArmy: 2,
    lore: 'Knights of the golden age riding anti-grav sleds, lances humming with phased energy.',
    tip: 'Fast hammer. Shoot with ASSAULT carbines after Advancing, then charge — their Lances get +1 to Wound on the charge.',
  }),
  phasewings: ds({
    id: 'phasewings', faction: 'gilded', name: 'Phasewings', role: 'Fast Attack', points: 85, models: 3,
    stats: { M: 12, T: 4, Sv: 4, W: 2, Ld: 7, OC: 1 },
    keywords: ['INFANTRY', 'FLY'],
    weapons: ['rift_carbine', 'wing_blades'],
    abilities: [
      { id: 'phaseShield', name: 'Phase Shift', text: 'Models in this unit have a 4+ invulnerable save against ranged attacks.' },
    ],
    baseRadius: 0.63, modelKind: 'phasewing', maxPerArmy: 2,
    lore: 'Flickering hunters that slip half out of reality whenever a bullet comes near.',
    tip: 'Very fast (M12") objective grabbers. Hard to shoot thanks to Phase Shift — but fragile in melee.',
  }),
  overseer: ds({
    id: 'overseer', faction: 'gilded', name: 'Concord Overseer', role: 'Character', points: 85, models: 1,
    stats: { M: 5, T: 5, Sv: 2, W: 5, Ld: 6, OC: 1, inv: 4 },
    keywords: ['INFANTRY', 'CHARACTER'],
    weapons: ['staff_of_ruin', 'ruin_staff_melee'],
    abilities: [
      { id: 'overseer', name: 'Command Protocols (Aura 6")', text: 'Friendly GILDED CONCORD units within 6" re-roll Wound rolls of 1.' },
      { id: 'stalker', name: 'Shielded by the Ranks', text: 'While within 3" of another friendly unit, this unit can only be shot by enemy units within 12".' },
    ],
    baseRadius: 0.8, modelKind: 'overseer', maxPerArmy: 1,
    lore: 'An ancient noble-engine, still issuing orders to an empire that fell a hundred thousand years ago.',
    tip: 'Keep your Automatons inside its 6" aura to re-roll Wound rolls of 1.',
  }),
  colossus: ds({
    id: 'colossus', faction: 'gilded', name: 'Sun Colossus', role: 'Vehicle', points: 170, models: 1,
    stats: { M: 6, T: 10, Sv: 3, W: 14, Ld: 7, OC: 4, inv: 5 },
    keywords: ['VEHICLE'],
    weapons: ['solar_beam', 'particle_array', 'colossus_tread'],
    abilities: [
      { id: 'damagedProfile', name: 'Damaged (1–4 wounds left)', text: 'While this model has 1–4 wounds remaining, subtract 1 from its Hit rolls.' },
    ],
    baseRadius: 2.0, modelKind: 'colossus', maxPerArmy: 1,
    lore: 'A floating monolith of gold and stone. Its beam is said to carry the light of a captured sun.',
    tip: 'Its Solar Beam has SEARING 2 — +2 Damage at half range (18"). Get close to big targets and melt them.',
  }),
};

export const FACTION_UNITS: Record<FactionId, string[]> = {
  ashen: ['oathsworn', 'ember_knights', 'pyre_gunners', 'ash_castellan', 'pyrewalker'],
  maw: ['skitterlings', 'rendclaws', 'venomspitters', 'brood_matriarch', 'bilegut'],
  gilded: ['automatons', 'gilded_lancers', 'phasewings', 'overseer', 'colossus'],
};

export const ARMY_SIZES = [
  { id: 'skirmish', name: 'Skirmish', points: 500, rounds: 5, desc: 'Quick learning games — about 30 minutes.' },
  { id: 'clash', name: 'Clash', points: 750, rounds: 5, desc: 'A fuller battle with more tactical options.' },
] as const;

export const RECOMMENDED: Record<FactionId, Record<'skirmish' | 'clash', string[]>> = {
  ashen: {
    skirmish: ['ash_castellan', 'oathsworn', 'oathsworn', 'ember_knights', 'pyre_gunners'],
    clash: ['ash_castellan', 'oathsworn', 'oathsworn', 'oathsworn', 'ember_knights', 'pyre_gunners', 'pyrewalker'],
  },
  maw: {
    skirmish: ['brood_matriarch', 'skitterlings', 'skitterlings', 'skitterlings', 'rendclaws', 'venomspitters'],
    clash: ['brood_matriarch', 'skitterlings', 'skitterlings', 'skitterlings', 'rendclaws', 'rendclaws', 'venomspitters', 'bilegut'],
  },
  gilded: {
    skirmish: ['overseer', 'automatons', 'automatons', 'gilded_lancers', 'phasewings'],
    clash: ['overseer', 'automatons', 'automatons', 'automatons', 'gilded_lancers', 'phasewings', 'colossus'],
  },
};

export function rosterPoints(roster: string[]): number {
  return roster.reduce((sum, id) => sum + (DATASHEETS[id]?.points ?? 0), 0);
}

export function rosterProblems(roster: string[], limit: number): string[] {
  const problems: string[] = [];
  const pts = rosterPoints(roster);
  if (roster.length === 0) problems.push('Your army needs at least one unit.');
  if (pts > limit) problems.push(`Army is ${pts - limit} pts over the ${limit} pt limit.`);
  const counts = new Map<string, number>();
  for (const id of roster) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const d = DATASHEETS[id];
    if (d && n > d.maxPerArmy) problems.push(`Max ${d.maxPerArmy}× ${d.name}.`);
  }
  return problems;
}
