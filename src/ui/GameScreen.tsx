import { useEffect, useState } from 'react';
import { aiNextAction } from '../game/ai';
import { expectedActor } from '../game/queries';
import type { Action } from '../game/types';
import { useStore } from '../store';
import { Battlefield } from '../three/Battlefield';
import { TutorialCoach } from '../tutorial/TutorialCoach';
import { useTutorial } from '../tutorial/tutorial';
import { DiceTray } from './DiceTray';
import { ActionBar, Coach, CounterStrike, GameOver, Handoff, LogPanel, PauseMenu, Toasts, TopBar, UnitPanel } from './GameHUD';

function AIDriver() {
  const game = useStore((s) => s.game);
  const playing = useStore((s) => s.playing);
  const mode = useStore((s) => s.mode);
  const aiHold = useTutorial((s) => s.aiHold);
  useEffect(() => {
    if (!game || game.phase === 'gameover' || playing || mode === 'online' || aiHold) return;
    const actor = expectedActor(game);
    if (actor === null || !game.players[actor].ai) return;
    const delay = game.phase === 'deploy' ? 400 : game.phase === 'command' ? 700 : 650;
    const t = setTimeout(() => {
      const st = useStore.getState();
      if (st.game !== game) return;
      const a = aiNextAction(game, actor);
      if (!a) return;
      if (!st.dispatch(a, actor)) {
        const fallback: Action = game.phase === 'command' ? { type: 'endCommand' } : { type: 'endPhase' };
        st.dispatch(fallback, actor);
      }
    }, delay);
    return () => clearTimeout(t);
  }, [game, playing, mode, aiHold]);
  return null;
}

function useKeyboard(onEscape: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const st = useStore.getState();
        if (st.targeting) st.setTargeting(null);
        else if (st.selectedId) st.select(null);
        else onEscape();
      }
      if (e.key === ' ' && useStore.getState().playing) {
        e.preventDefault();
        useStore.getState().finishPlaying();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onEscape]);
}

export function GameScreen({ onRematch }: { onRematch: () => void }) {
  const game = useStore((s) => s.game);
  const mode = useStore((s) => s.mode);
  const seats = useStore((s) => s.seats);
  const dispatch = useStore((s) => s.dispatch);
  const [paused, setPaused] = useState(false);
  useKeyboard(() => setPaused((p) => !p));
  if (!game) return null;
  return (
    <div className="game-screen">
      <Battlefield game={game} />
      <AIDriver />
      <div className="hud">
        <TopBar g={game} />
        <button className="icon-btn left panel" title="Menu (Esc)" onClick={() => setPaused(true)}>
          ☰
        </button>
        {mode === 'tutorial' ? <TutorialCoach /> : <Coach g={game} />}
        <UnitPanel g={game} />
        <LogPanel g={game} />
        <ActionBar g={game} />
        <CounterStrike g={game} />
        <DiceTray />
        <Toasts />
        <Handoff g={game} />
        <GameOver g={game} onRematch={onRematch} />
        {paused && (
          <PauseMenu
            onClose={() => setPaused(false)}
            canConcede={game.phase !== 'gameover' && mode !== 'tutorial'}
            onConcede={() => {
              const p = mode === 'hotseat' ? (expectedActor(game) ?? 0) : seats[0];
              dispatch({ type: 'concede', player: p }, p);
              setPaused(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
