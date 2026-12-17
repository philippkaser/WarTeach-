import { create } from 'zustand';
import { beginBattle, createGame } from '../game/engine';
import { findUnit, unitOCOn, validatePosition } from '../game/queries';
import type { Action, GameConfig, GameState, PlayerId } from '../game/types';
import { useStore } from '../store';

export interface TutCtx {
  g: GameState;
  selectedId: string | null;
  last: { action: Action; by: PlayerId; n: number } | null;
  playing: boolean;
}

export interface TutStep {
  id: string;
  title: string;
  body: string[];
  task?: string;
  check?: (c: TutCtx) => boolean;
  /** Shows a "start enemy turn" button; the AI's first turn waits for it. */
  holdAI?: boolean;
  highlight?: 'end' | 'advance';
  final?: boolean;
}

export const U = {
  wardens: 'p0u0-oathsworn',
  knights: 'p0u1-ember_knights',
  castellan: 'p0u2-ash_castellan',
  skitA: 'p1u0-skitterlings',
  skitB: 'p1u1-skitterlings',
  rend: 'p1u2-rendclaws',
};

const ORDER = ['command', 'movement', 'shooting', 'charge', 'fight'];
/** True once the player's turn in `round` has moved beyond `phase` — lessons never block a player who plays ahead. */
function past(c: TutCtx, round: number, phase: string) {
  const g = c.g;
  if (g.phase === 'gameover' || g.round > round) return true;
  if (g.round < round) return false;
  if (g.active !== 0) return true;
  return ORDER.indexOf(g.phase) > ORDER.indexOf(phase);
}

export const STEPS: TutStep[] = [
  {
    id: 'welcome',
    title: 'Welcome, Recruit',
    body: [
      'This is a tabletop wargame: two armies of miniatures fight over objectives on a battlefield, and dice decide every attack.',
      'You command the Ashen Legion (blue rings). The Verdant Maw swarm (red rings) is controlled by the AI.',
      'Camera: drag to rotate, right-drag to pan, scroll to zoom. Press Esc for the menu.',
    ],
    check: (c) => past(c, 1, 'command'),
  },
  {
    id: 'select',
    title: 'Your first unit',
    body: ['Every group of miniatures is a UNIT. Units move and fight together.', 'Click the five armoured soldiers on the left — your Oathsworn Wardens.'],
    task: 'Select the Oathsworn Wardens.',
    check: (c) => c.selectedId === U.wardens || past(c, 1, 'command'),
  },
  {
    id: 'datasheet',
    title: 'Reading a datasheet',
    body: [
      'The panel on the right is the unit\'s DATASHEET. The top row is its characteristics: Move 6", Toughness 4, Save 3+, 2 Wounds per model, Leadership 6+ and Objective Control 2.',
      'Below are its weapons: Range, Attacks, Ballistic Skill (to-hit roll), Strength, Armour Penetration and Damage.',
      'Hover any stat or keyword to see what it means — this works everywhere in the game.',
    ],
    check: (c) => past(c, 1, 'command'),
  },
  {
    id: 'command',
    title: 'The Command phase',
    body: [
      'Each turn has five phases (see the top bar): Command → Movement → Shooting → Charge → Fight.',
      'In the Command phase both players gain 1 Command Point (CP) to spend on Stratagems. Damaged units may have to pass a Battle-shock test, and from round 2 you score objectives.',
      'Nothing to test yet — end the phase.',
    ],
    task: 'Click "End Command phase".',
    check: (c) => c.g.phase !== 'command',
    highlight: 'end',
  },
  {
    id: 'move',
    title: 'Movement: take an objective',
    body: [
      'Select the Oathsworn. The green circle shows where the unit\'s centre can move this phase (up to its Move of 6").',
      'Objective Ⅱ is the glowing marker to the left. You control it when your models within 3" (the dashed ring) have more total OC than the enemy\'s.',
      'Move into the ruins next to it — standing in ruins gives your unit cover.',
    ],
    task: 'Move the Oathsworn so they are within 3" of objective Ⅱ.',
    check: (c) => {
      const u = findUnit(c.g, U.wardens);
      return (!!u && u.moveDone && unitOCOn(c.g, u, 'obj-w') > 0) || past(c, 1, 'movement');
    },
  },
  {
    id: 'advance',
    title: 'Advance!',
    body: [
      'Need more speed? ADVANCE: roll a D6 and add it to Move. The catch — an Advancing unit cannot charge this turn, and can only fire ASSAULT weapons.',
      'Select the Ember Knights (the big glaive-wielders) and press "Advance", then click where to go. Head for the centre objective Ⅰ.',
    ],
    task: 'Advance with the Ember Knights and move them.',
    check: (c) => {
      const u = findUnit(c.g, U.knights);
      return (!!u && u.moveDone) || past(c, 1, 'movement');
    },
    highlight: 'advance',
  },
  {
    id: 'aura',
    title: 'Auras and characters',
    body: [
      'The Ash Castellan is a CHARACTER. Select it: the golden dashed circle is its Rally Banner AURA — friendly units inside re-roll Hit rolls of 1.',
      'Move the Castellan so the Oathsworn are inside its aura (or close by). Characters near other units are also harder to shoot.',
      'Then end the Movement phase.',
    ],
    task: 'Move the Castellan, then end the Movement phase.',
    check: (c) => past(c, 1, 'movement'),
    highlight: 'end',
  },
  {
    id: 'shoot',
    title: 'Shooting',
    body: [
      'Select the Oathsworn and HOVER an enemy unit. A green line means a clear shot; yellow means the target is in cover (+1 to its save); red means you cannot see it.',
      'The ATTACK PREVIEW in the right panel shows the dice you need and the expected damage. Click the enemy to open fire!',
    ],
    task: 'Shoot at an enemy unit.',
    check: (c) => (c.last?.action.type === 'shoot' && c.last.by === 0) || past(c, 1, 'shooting'),
  },
  {
    id: 'dice',
    title: 'Reading the dice',
    body: [
      '① HIT: each attack hits on the Ballistic Skill (3+) or better. A natural 6 is a Critical Hit.',
      '② WOUND: compare Strength with the target\'s Toughness. S4 vs T3 means Strength is higher → 3+.',
      '③ SAVE: the target rolls its armour save, made worse by AP. A 5+ save against AP-1 becomes 6+.',
      '④ DAMAGE: each failed save deals the weapon\'s Damage to one model.',
    ],
    check: (c) => past(c, 1, 'shooting'),
  },
  {
    id: 'los',
    title: 'Line of sight',
    body: [
      'Select the Ember Knights or Castellan and hover the enemies. Ruins block sight through their footprint (the dashed outline), and rocks block it completely.',
      'Fire with any unit that has a clear shot — the Castellan\'s Relic Carbine is deadly. When you are done, end the Shooting phase.',
    ],
    task: 'End the Shooting phase.',
    check: (c) => past(c, 1, 'shooting'),
    highlight: 'end',
  },
  {
    id: 'charge',
    title: 'Charge phase',
    body: [
      'A unit within 12" of an enemy can declare a CHARGE: roll 2D6 — if the result covers the gap to within 1", it slams into combat and fights first.',
      'Your units are probably too far away this turn. End the Charge phase.',
    ],
    task: 'End the Charge phase.',
    check: (c) => past(c, 1, 'charge'),
    highlight: 'end',
  },
  {
    id: 'fight',
    title: 'Fight phase',
    body: ['Units within 1" of each other (Engagement Range) fight here with melee weapons. No one is in combat yet — end your turn.'],
    task: 'End your turn.',
    check: (c) => past(c, 1, 'fight'),
    highlight: 'end',
  },
  {
    id: 'enemy',
    title: 'The enemy turn',
    body: [
      'Now the Maw takes its turn — it goes through the same five phases. Watch the dice tray: when they shoot you, YOU roll the saves.',
      'Skitterlings are fast and numerous. Expect them to charge!',
    ],
    task: 'Watch the enemy turn.',
    holdAI: true,
    check: (c) => c.g.active === 0 && c.g.round >= 2,
  },
  {
    id: 'score',
    title: 'Round 2: scoring',
    body: [
      'You gained another CP. From this round on, ending your Command phase scores 5 VP for each objective you control (max 15).',
      'If a unit has lost more than half its models, it must test its nerve first: roll 2D6 and beat its Leadership, or it becomes Battle-shocked (OC 0).',
    ],
    task: 'End the Command phase to score.',
    check: (c) => c.g.phase !== 'command' || c.g.round > 2,
    highlight: 'end',
  },
  {
    id: 'charge2',
    title: 'Into the fray',
    body: [
      'Time for the Ember Knights to earn their name. Move them within 12" of an enemy (but not within 1"), skip shooting, then CHARGE in the Charge phase.',
      'Their Searing Glaives have LANCE: +1 to Wound on the turn they charge. Hover a target in the Charge phase to see the odds.',
    ],
    task: 'Make a successful charge with any unit.',
    check: (c) => c.g.units.some((u) => u.owner === 0 && u.charged) || past(c, 2, 'charge'),
  },
  {
    id: 'fight2',
    title: 'Fight!',
    body: [
      'Units that charged FIGHT FIRST. Select your unit, then click the enemy you are engaged with.',
      'Melee uses Weapon Skill (WS) instead of BS, but otherwise follows the same Hit → Wound → Save → Damage sequence.',
    ],
    task: 'Fight with one of your units.',
    check: (c) => (c.last?.action.type === 'fight' && c.last.by === 0) || past(c, 2, 'fight'),
  },
  {
    id: 'strats',
    title: 'Command Points & Stratagems',
    body: [
      'CP buy powerful tricks called STRATAGEMS, each usable once per phase:',
      '• Tactical Re-roll (1 CP) — re-roll a failed charge or an Advance roll.  • Frag Volley (1 CP) — grenades: six dice, 4+ = mortal wound.  • Hold Fast! (1 CP) — ignore a failed Battle-shock test.  • Counter-strike (2 CP) — fight out of turn in the Fight phase.',
      'Look for the buttons with a CP cost in the action bar.',
    ],
    check: (c) => past(c, 3, 'command'),
  },
  {
    id: 'done',
    title: 'You are ready',
    body: [
      'That\'s the whole core of the game! Finish this battle against the swarm — the regular coach will keep giving you hints for every phase.',
      'Win by holding objectives for VP after 5 rounds, or by wiping out the enemy. The Rules Codex explains every rule in more detail.',
    ],
    final: true,
  },
];

interface TutState {
  step: number;
  ack: boolean; // the recruit released the enemy's first turn
  done: boolean; // tutorial finished → normal coach
  setStep: (n: number) => void;
  next: () => void;
  finish: () => void;
  acknowledge: () => void;
}

export const useTutorial = create<TutState>((set, get) => ({
  step: 0,
  ack: false,
  done: false,
  setStep: (n) => set({ step: n }),
  next: () => {
    const n = get().step + 1;
    if (n >= STEPS.length) get().finish();
    else get().setStep(n);
  },
  finish: () => set({ done: true }),
  acknowledge: () => set({ ack: true }),
}));

/** First lesson after `from` whose goal is not met yet (lessons the player already played past are skipped). */
export function firstOpenStep(from: number, c: TutCtx): number {
  for (let i = from; i < STEPS.length; i++) {
    const s = STEPS[i];
    if (s.final || !s.check || !s.check(c)) return i;
  }
  return STEPS.length - 1;
}

export function tutorialConfig(): GameConfig {
  return {
    seed: 7777,
    mapId: 'proving',
    maxRounds: 5,
    scenario: 'tutorial',
    players: [
      { name: 'Recruit', faction: 'ashen', roster: ['oathsworn', 'ember_knights', 'ash_castellan'], ai: false },
      { name: 'The Swarm', faction: 'maw', roster: ['skitterlings', 'skitterlings', 'rendclaws'], ai: true },
    ],
  };
}

export function tutorialState(): GameState {
  const config = tutorialConfig();
  const s = createGame(config);
  const pos: Record<string, [number, number]> = {
    [U.wardens]: [12.5, 5.6],
    [U.knights]: [27, 5.8],
    [U.castellan]: [19.5, 4.2],
    [U.skitA]: [13, 25.2],
    [U.skitB]: [27, 26],
    [U.rend]: [36, 25.5],
  };
  for (const u of s.units) {
    const p = pos[u.id];
    if (p) {
      u.x = p[0];
      u.y = p[1];
    }
  }
  beginBattle(s, 0);
  // sanity: every placement must be legal
  for (const u of s.units) {
    const chk = validatePosition(s, u, u.x, u.y);
    if (!chk.ok) console.warn('tutorial placement', u.id, chk.reason);
  }
  return s;
}

export function startTutorial() {
  useTutorial.setState({ step: 0, ack: false, done: false });
  const s = tutorialState();
  useStore.getState().updateSettings({ coach: true });
  useStore.getState().startGame(s.config, 'tutorial', [0], s);
}

export const restartTutorial = startTutorial;
