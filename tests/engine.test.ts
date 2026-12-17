import { describe, expect, test } from 'bun:test';
import { aiNextAction } from '../src/game/ai';
import { expectedDamage, woundNeed } from '../src/game/combat';
import { FACTION_UNITS, RECOMMENDED, WEAPONS } from '../src/game/data/factions';
import { applyAction, createGame } from '../src/game/engine';
import { expectedActor, unitR } from '../src/game/queries';
import type { FactionId, GameConfig, GameState, PlayerId } from '../src/game/types';

function config(seed: number, f0: FactionId, f1: FactionId, mapId = 'ashfall', size: 'skirmish' | 'clash' = 'skirmish'): GameConfig {
  return {
    seed,
    mapId,
    maxRounds: 5,
    players: [
      { name: 'Alpha', faction: f0, roster: RECOMMENDED[f0][size], ai: true },
      { name: 'Beta', faction: f1, roster: RECOMMENDED[f1][size], ai: true },
    ],
  };
}

function playOut(s: GameState, maxActions = 3000): { state: GameState; actions: number; errors: string[] } {
  const errors: string[] = [];
  let n = 0;
  while (s.phase !== 'gameover' && n < maxActions) {
    const p = expectedActor(s) as PlayerId;
    const a = aiNextAction(s, p);
    if (!a) {
      errors.push(`AI returned no action in ${s.phase}`);
      break;
    }
    const r = applyAction(s, { by: p, action: a });
    if (r.error) {
      errors.push(`${s.phase}/${a.type}: ${r.error}`);
      break;
    }
    s = r.state;
    n++;
  }
  return { state: s, actions: n, errors };
}

describe('rules', () => {
  test('wound table', () => {
    expect(woundNeed(8, 4)).toBe(2);
    expect(woundNeed(5, 4)).toBe(3);
    expect(woundNeed(4, 4)).toBe(4);
    expect(woundNeed(3, 4)).toBe(5);
    expect(woundNeed(2, 4)).toBe(6);
    expect(woundNeed(4, 9)).toBe(6);
    expect(woundNeed(5, 9)).toBe(5);
  });

  test('all datasheet weapons exist', () => {
    for (const f of Object.keys(FACTION_UNITS) as FactionId[]) {
      for (const id of FACTION_UNITS[f]) {
        const s = createGame(config(1, f, f));
        const u = s.units.find((x) => x.ds === id);
        if (u) expect(unitR(u)).toBeGreaterThan(0);
      }
    }
    expect(Object.keys(WEAPONS).length).toBeGreaterThan(20);
  });

  test('expected damage is sane', () => {
    const c = config(7, 'ashen', 'maw');
    c.players[0].roster = ['oathsworn'];
    c.players[1].roster = ['skitterlings'];
    let s = createGame(c);
    s = applyAction(s, { by: 0, action: { type: 'autoDeploy', player: 0 } }).state;
    s = applyAction(s, { by: 1, action: { type: 'autoDeploy', player: 1 } }).state;
    const a = { ...s.units.find((u) => u.ds === 'oathsworn')!, moved: 'normal' as const };
    const t = s.units.find((u) => u.ds === 'skitterlings')!;
    const e = expectedDamage(s, { attacker: a, target: t, weapon: WEAPONS.cinder_rifle, attackers: 5, halfRange: 5, cover: false, visible: true });
    // 10 attacks, hit 3+ (2/3), wound 3+ (2/3), save 5+ vs AP-1 -> 6+ (5/6 fail)
    expect(e.attacks).toBe(10);
    expect(e.damage).toBeCloseTo(10 * (2 / 3) * (2 / 3) * (5 / 6), 1);
  });

  test('deployment, roll-off and first command phase', () => {
    let s = createGame(config(42, 'gilded', 'ashen'));
    expect(s.phase).toBe('deploy');
    s = applyAction(s, { by: 0, action: { type: 'autoDeploy', player: 0 } }).state;
    expect(s.deployNext).toBe(1);
    const bad = applyAction(s, { by: 0, action: { type: 'autoDeploy', player: 0 } });
    expect(bad.error).toBeTruthy();
    s = applyAction(s, { by: 1, action: { type: 'autoDeploy', player: 1 } }).state;
    expect(s.phase).toBe('command');
    expect(s.round).toBe(1);
    expect(s.players[0].cp).toBe(1);
    expect(s.players[1].cp).toBe(1);
    expect(s.resolution?.kind).toBe('rolloff');
  });
});

describe('AI vs AI simulations', () => {
  const factions: FactionId[] = ['ashen', 'maw', 'gilded'];
  const wins: Record<string, number> = {};
  for (const f0 of factions) {
    for (const f1 of factions) {
      test(`${f0} vs ${f1}`, () => {
        for (let seed = 1; seed <= 8; seed++) {
          const map = seed % 2 ? 'ashfall' : 'spires';
          const size = seed % 3 === 0 ? 'clash' : 'skirmish';
          const { state, errors, actions } = playOut(createGame(config(seed * 7919 + f0.length * 31 + f1.length, f0, f1, map, size)));
          expect(errors).toEqual([]);
          expect(state.phase).toBe('gameover');
          expect(actions).toBeGreaterThan(10);
          const key = state.winner === 'draw' ? 'draw' : state.winner === 0 ? f0 : f1;
          wins[key] = (wins[key] ?? 0) + 1;
          for (const u of state.units) for (const w of u.wounds) expect(w).toBeGreaterThan(0);
        }
      });
    }
  }
  test('summary', () => {
    console.log('win tally', wins);
  });

  test('determinism: same seed, same result', () => {
    const a = playOut(createGame(config(1234, 'maw', 'ashen')));
    const b = playOut(createGame(config(1234, 'maw', 'ashen')));
    expect(a.state.players).toEqual(b.state.players);
    expect(a.state.rng).toBe(b.state.rng);
    expect(a.actions).toBe(b.actions);
  });
});

describe('tutorial scenario', () => {
  test('scripted placements are legal and the battle starts in round 1', async () => {
    const { tutorialState, STEPS } = await import('../src/tutorial/tutorial');
    const { validatePosition } = await import('../src/game/queries');
    const s = tutorialState();
    expect(s.phase).toBe('command');
    expect(s.round).toBe(1);
    expect(s.active).toBe(0);
    for (const u of s.units) {
      expect(u.deployed).toBe(true);
      expect(validatePosition(s, u, u.x, u.y).ok).toBe(true);
    }
    expect(STEPS.length).toBeGreaterThan(10);
  });
});
