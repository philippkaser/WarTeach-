import { create } from 'zustand';
import { meleeWeapons, rangedWeapons, expectedDamage } from './game/combat';
import { applyAction, createGame } from './game/engine';
import {
  actorFor,
  canFight,
  engagedEnemies,
  expectedActor,
  findUnit,
  getDs,
  isEngaged,
  onBoard,
  shotInfo,
  unitCanShoot,
} from './game/queries';
import type { Action, GameConfig, GameState, PlayerId, Resolution } from './game/types';

export type Screen = 'menu' | 'setup' | 'game' | 'codex' | 'datasheets' | 'online';
export type Mode = 'hotseat' | 'ai' | 'online' | 'tutorial';

export interface Toast {
  id: number;
  text: string;
  kind: 'error' | 'info' | 'success';
}

export interface Settings {
  coach: boolean;
  diceSpeed: number; // 0.5 .. 2
  autoCamera: boolean;
  quality: 'high' | 'low';
}

const SETTINGS_KEY = 'warteach.settings.v1';
function loadSettings(): Settings {
  const def: Settings = { coach: true, diceSpeed: 1, autoCamera: true, quality: 'high' };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...def, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return def;
}

export interface NetHooks {
  send: (action: Action) => void;
  leave?: () => void;
}

interface Store {
  screen: Screen;
  mode: Mode;
  game: GameState | null;
  seats: PlayerId[];
  net: NetHooks | null;
  selectedId: string | null;
  hoverUnitId: string | null;
  hoverPoint: { x: number; y: number } | null;
  weaponSel: string[];
  meleeWeapon: string | null;
  targeting: null | 'grenade' | 'counter';
  deployId: string | null;
  toasts: Toast[];
  playing: Resolution | null;
  heldWounds: Record<string, number[]> | null;
  lastAction: { action: Action; by: PlayerId; n: number } | null;
  handoff: PlayerId | null; // hot-seat "pass the device" screen
  settings: Settings;
  setupPreset: Partial<{ mode: Mode }>;
  cameraFocus: number;
  lastStart: { config: GameConfig; mode: Mode; seats: PlayerId[] } | null;

  resetCamera: () => void;
  setScreen: (s: Screen) => void;
  setSetupPreset: (p: Partial<{ mode: Mode }>) => void;
  startGame: (config: GameConfig, mode: Mode, seats: PlayerId[], prepared?: GameState) => void;
  setGame: (g: GameState) => void;
  setNet: (n: NetHooks | null) => void;
  dispatch: (action: Action, asPlayer?: PlayerId) => boolean;
  applyRemote: (by: PlayerId, action: Action) => string | undefined;
  select: (id: string | null) => void;
  setHover: (id: string | null) => void;
  setHoverPoint: (p: { x: number; y: number } | null) => void;
  toggleWeapon: (id: string) => void;
  setMeleeWeapon: (id: string) => void;
  setTargeting: (t: null | 'grenade' | 'counter') => void;
  setDeployId: (id: string | null) => void;
  clickUnit: (id: string) => void;
  clickBoard: (x: number, y: number) => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  finishPlaying: () => void;
  revealNow: () => void;
  dismissHandoff: () => void;
  updateSettings: (p: Partial<Settings>) => void;
  leaveGame: () => void;
}

let toastId = 1;
let revealTimer: ReturnType<typeof setTimeout> | null = null;

export function resolutionDuration(r: Resolution, speed: number): number {
  let ms = 900;
  const steps = r.weapons.length ? r.weapons.flatMap((w) => w.steps) : r.steps;
  for (const s of steps) ms += 750 + Math.min(20, s.dice.length) * 35;
  return ms / Math.max(0.25, speed);
}

/** Default weapons to fire: everything usable against the target. */
export function defaultWeapons(g: GameState, unitId: string, targetId?: string): string[] {
  const u = findUnit(g, unitId);
  if (!u) return [];
  const t = targetId ? findUnit(g, targetId) : undefined;
  return rangedWeapons(u)
    .filter((w) => !u.firedWeapons.includes(w.id))
    .filter((w) => (t ? shotInfo(g, u, t, w).ok : true))
    .map((w) => w.id);
}

export const useStore = create<Store>((set, get) => {
  const commit = (prev: GameState, next: GameState, action: Action, by: PlayerId) => {
    const st = get();
    const patch: Partial<Store> = { game: next, lastAction: { action, by, n: (st.lastAction?.n ?? 0) + 1 } };
    if (next.resolution && next.resolution.seq !== prev.resolution?.seq) {
      patch.playing = next.resolution;
      const held: Record<string, number[]> = {};
      for (const u of prev.units) held[u.id] = u.wounds;
      patch.heldWounds = held;
      if (revealTimer) clearTimeout(revealTimer);
      const dur = resolutionDuration(next.resolution, st.settings.diceSpeed);
      revealTimer = setTimeout(() => set({ heldWounds: null }), Math.max(300, dur - 400));
    }
    if (next.phase !== prev.phase || next.active !== prev.active) {
      patch.selectedId = null;
      patch.weaponSel = [];
      patch.targeting = null;
      patch.meleeWeapon = null;
    }
    if (next.phase === 'deploy') {
      const cur = st.deployId ? findUnit(next, st.deployId) : undefined;
      if (!cur || cur.deployed) {
        const nextUnit = next.units.find((u) => u.owner === next.deployNext && !u.deployed);
        patch.deployId = nextUnit && st.seats.includes(next.deployNext) ? nextUnit.id : null;
      }
    }
    // Hot-seat: ask the next player to take the device when the turn changes.
    if (st.mode === 'hotseat' && next.phase !== 'gameover') {
      const prevActor = prev.phase === 'deploy' ? prev.deployNext : prev.active;
      const nextActor = next.phase === 'deploy' ? next.deployNext : next.active;
      if (prevActor !== nextActor && (next.phase !== 'deploy' || prev.phase !== 'deploy')) patch.handoff = nextActor;
      if (prev.phase === 'deploy' && next.phase !== 'deploy') patch.handoff = next.active;
    }
    set(patch);
  };

  return {
    screen: 'menu',
    mode: 'hotseat',
    game: null,
    seats: [0, 1],
    net: null,
    selectedId: null,
    hoverUnitId: null,
    hoverPoint: null,
    weaponSel: [],
    meleeWeapon: null,
    targeting: null,
    deployId: null,
    toasts: [],
    playing: null,
    heldWounds: null,
    lastAction: null,
    handoff: null,
    settings: loadSettings(),
    setupPreset: {},
    cameraFocus: 0,
    lastStart: null,

    resetCamera: () => set((st) => ({ cameraFocus: st.cameraFocus + 1 })),
    setScreen: (screen) => set({ screen }),
    setSetupPreset: (setupPreset) => set({ setupPreset }),

    startGame: (config, mode, seats, prepared) => {
      const game = prepared ?? createGame(config);
      const first = game.units.find((u) => u.owner === game.deployNext && !u.deployed);
      set({
        game,
        mode,
        seats,
        screen: 'game',
        selectedId: null,
        hoverUnitId: null,
        hoverPoint: null,
        weaponSel: [],
        targeting: null,
        playing: null,
        heldWounds: null,
        lastAction: null,
        handoff: null,
        deployId: first && seats.includes(game.deployNext) ? first.id : null,
        lastStart: { config, mode, seats },
      });
    },

    setGame: (game) => set({ game }),
    setNet: (net) => set({ net }),

    dispatch: (action, asPlayer) => {
      const st = get();
      const g = st.game;
      if (!g) return false;
      let by: PlayerId | null = actorFor(g, action);
      if (asPlayer !== undefined) by = asPlayer;
      if (by === null) return false;
      if (asPlayer === undefined && !st.seats.includes(by)) {
        st.toast(st.mode === 'online' ? 'Waiting for your opponent…' : 'It is not your turn.', 'info');
        return false;
      }
      if (st.mode === 'online' && st.net) {
        // Validate locally first for instant feedback, then let the server order it.
        const r = applyAction(g, { by, action });
        if (r.error) {
          st.toast(r.error, 'error');
          return false;
        }
        st.net.send(action);
        return true;
      }
      const r = applyAction(g, { by, action });
      if (r.error) {
        st.toast(r.error, 'error');
        return false;
      }
      commit(g, r.state, action, by);
      return true;
    },

    applyRemote: (by, action) => {
      const g = get().game;
      if (!g) return 'no game';
      const r = applyAction(g, { by, action });
      if (r.error) return r.error;
      commit(g, r.state, action, by);
      return undefined;
    },

    select: (id) => {
      const g = get().game;
      if (!g || !id) {
        set({ selectedId: null, weaponSel: [], targeting: null, meleeWeapon: null });
        return;
      }
      const u = findUnit(g, id);
      const weaponSel = u && g.phase === 'shooting' && u.owner === g.active ? defaultWeapons(g, id) : [];
      const melee = u ? meleeWeapons(u)[0]?.id ?? null : null;
      set({ selectedId: id, weaponSel, targeting: null, meleeWeapon: melee });
    },
    setHover: (hoverUnitId) => set({ hoverUnitId }),
    setHoverPoint: (hoverPoint) => set({ hoverPoint }),
    toggleWeapon: (id) =>
      set((st) => ({ weaponSel: st.weaponSel.includes(id) ? st.weaponSel.filter((w) => w !== id) : [...st.weaponSel, id] })),
    setMeleeWeapon: (meleeWeapon) => set({ meleeWeapon }),
    setTargeting: (targeting) => set({ targeting }),
    setDeployId: (deployId) => set({ deployId }),

    clickUnit: (id) => {
      const st = get();
      const g = st.game;
      if (!g || st.playing) return;
      const u = findUnit(g, id);
      if (!u) return;
      const actor = expectedActor(g);
      const mine = actor !== null && u.owner === actor && st.seats.includes(actor);
      const sel = st.selectedId ? findUnit(g, st.selectedId) : undefined;
      const counterMode = st.targeting === 'counter' && !!sel && st.seats.includes(sel.owner);
      const selMine = (sel && actor !== null && sel.owner === actor && st.seats.includes(actor)) || counterMode;

      if (g.phase === 'deploy') {
        if (mine && !u.deployed) set({ deployId: u.id });
        st.select(id);
        return;
      }
      if (!sel || !selMine || u.owner === sel.owner) {
        st.select(id);
        return;
      }
      // An enemy was clicked while one of our units is selected.
      if (st.targeting === 'grenade') {
        st.dispatch({ type: 'grenade', unitId: sel.id, targetId: u.id });
        set({ targeting: null });
        return;
      }
      if (g.phase === 'shooting') {
        const why = unitCanShoot(g, sel);
        if (why) {
          st.toast(why, 'info');
          st.select(id);
          return;
        }
        let weapons = st.weaponSel.filter((w) => !sel.firedWeapons.includes(w));
        const usable = weapons.filter((w) => shotInfo(g, sel, u, rangedWeapons(sel).find((x) => x.id === w)!).ok);
        if (usable.length === 0) {
          const all = defaultWeapons(g, sel.id, u.id);
          if (all.length === 0) {
            const first = rangedWeapons(sel).find((w) => !sel.firedWeapons.includes(w.id));
            st.toast(first ? shotInfo(g, sel, u, first).reason ?? 'Cannot shoot that target' : 'No weapons left to fire', 'error');
            return;
          }
          weapons = all;
        } else weapons = usable;
        if (st.dispatch({ type: 'shoot', unitId: sel.id, targetId: u.id, weaponIds: weapons })) {
          const after = get().game!;
          set({ weaponSel: defaultWeapons(after, sel.id) });
        }
        return;
      }
      if (g.phase === 'charge') {
        st.dispatch({ type: 'charge', unitId: sel.id, targetId: u.id });
        return;
      }
      if (g.phase === 'fight') {
        if (!canFight(g, sel)) {
          st.toast(sel.fought ? 'This unit has already fought.' : 'This unit is not in Engagement Range.', 'info');
          return;
        }
        if (!engagedEnemies(g, sel).some((e) => e.id === u.id)) {
          st.toast('Pick an enemy unit in Engagement Range (within 1").', 'error');
          return;
        }
        const ws = meleeWeapons(sel);
        let weaponId = st.meleeWeapon && ws.some((w) => w.id === st.meleeWeapon) ? st.meleeWeapon : null;
        if (!weaponId) {
          weaponId = ws
            .map((w) => ({ w, e: expectedDamage(g, { attacker: sel, target: u, weapon: w, attackers: sel.wounds.length, halfRange: 0, cover: false, visible: true }).damage }))
            .sort((a, b) => b.e - a.e)[0]?.w.id ?? null;
        }
        if (!weaponId) return;
        const counter = g.fight?.picker !== sel.owner;
        if (st.dispatch({ type: 'fight', unitId: sel.id, targetId: u.id, weaponId, counter })) set({ targeting: null });
        return;
      }
      st.select(id);
    },

    clickBoard: (x, y) => {
      const st = get();
      const g = st.game;
      if (!g || st.playing) return;
      const actor = expectedActor(g);
      if (actor === null || !st.seats.includes(actor)) return;
      if (g.phase === 'deploy') {
        if (st.deployId) st.dispatch({ type: 'deploy', unitId: st.deployId, x, y });
        return;
      }
      const sel = st.selectedId ? findUnit(g, st.selectedId) : undefined;
      if (g.phase === 'movement' && sel && sel.owner === actor && onBoard(sel) && !sel.moveDone) {
        const mode = sel.moved === 'advance' ? 'advance' : isEngaged(g, sel) ? 'fallback' : 'normal';
        st.dispatch({ type: 'move', unitId: sel.id, x, y, mode });
        return;
      }
      if (st.targeting) {
        set({ targeting: null });
        return;
      }
      st.select(null);
    },

    toast: (text, kind = 'info') => {
      const id = toastId++;
      set((st) => ({ toasts: [...st.toasts.slice(-3), { id, text, kind }] }));
      setTimeout(() => get().dismissToast(id), kind === 'error' ? 4200 : 3000);
    },
    dismissToast: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),
    finishPlaying: () => {
      if (revealTimer) clearTimeout(revealTimer);
      set({ playing: null, heldWounds: null });
    },
    revealNow: () => {
      if (revealTimer) clearTimeout(revealTimer);
      set({ heldWounds: null });
    },
    dismissHandoff: () => set({ handoff: null }),
    updateSettings: (p) => {
      const settings = { ...get().settings, ...p };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      } catch {
        /* ignore */
      }
      set({ settings });
    },
    leaveGame: () => {
      get().net?.leave?.();
      set({ game: null, screen: 'menu', playing: null, heldWounds: null, selectedId: null, handoff: null, net: null, lastAction: null });
    },
  };
});

export const unitName = (g: GameState, id: string | null | undefined) => {
  const u = findUnit(g, id);
  return u ? getDs(u).name : '';
};
