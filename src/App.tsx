import { useStore } from './store';
import { restartTutorial } from './tutorial/tutorial';
import { Codex } from './ui/Codex';
import { Datasheets } from './ui/Datasheets';
import { GameScreen } from './ui/GameScreen';
import { MainMenu } from './ui/MainMenu';
import { OnlineLobby } from './ui/OnlineLobby';
import { Setup } from './ui/Setup';
import { TooltipLayer } from './ui/Tooltip';

export function App() {
  const screen = useStore((s) => s.screen);
  const rematch = () => {
    const st = useStore.getState();
    if (st.mode === 'tutorial') return restartTutorial();
    if (st.mode === 'online') return st.leaveGame();
    const last = st.lastStart;
    if (!last) return st.leaveGame();
    st.startGame({ ...last.config, seed: (Math.random() * 2 ** 31) >>> 0 }, last.mode, last.seats);
  };
  return (
    <>
      {screen === 'menu' && <MainMenu />}
      {screen === 'setup' && <Setup />}
      {screen === 'game' && <GameScreen onRematch={rematch} />}
      {screen === 'codex' && <Codex />}
      {screen === 'datasheets' && <Datasheets />}
      {screen === 'online' && <OnlineLobby />}
      <TooltipLayer />
    </>
  );
}
